/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const BOARD_ATTRIBUTES = [
  'position',
  'name',
  'defaultView',
  'defaultCardType',
  'limitCardTypesToDefaultOne',
  'alwaysDisplayCardCreator',
  'showCardCounter',
  'displayCardAges',
  'expandTaskListsByDefault',
];

const LIST_ATTRIBUTES = ['type', 'position', 'name', 'color'];
const LABEL_ATTRIBUTES = ['position', 'name', 'color'];
const BASE_CUSTOM_FIELD_GROUP_ATTRIBUTES = ['name'];
const CUSTOM_FIELD_GROUP_ATTRIBUTES = ['position', 'name', 'baseCustomFieldGroupId'];
const CUSTOM_FIELD_ATTRIBUTES = ['position', 'name', 'showOnFrontOfCard'];

const mapId = (idById, id) => (id ? idById[id] : null);

const createEach = async (Model, values, db) => {
  if (values.length === 0) {
    return [];
  }

  // One multi-row insert per table keeps the 50 lists / 500 labels case to a
  // fixed small number of database round trips.
  return Model.createEach(values).fetch().usingConnection(db);
};

const find = async (Model, criteria, db) => Model.find(criteria).usingConnection(db);

const findByIds = async (Model, ids, fieldName, db) => {
  if (ids.length === 0) {
    return [];
  }

  return find(Model, { [fieldName]: ids }, db);
};

module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    values: {
      type: 'json',
      required: true,
    },
    actorUser: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { record: sourceProject, values, actorUser } = inputs;

    // All source reads and destination writes share one transaction. The reads
    // do not lock source rows, while writes target only the new project, so
    // users can keep editing the source while copying.
    const result = await sails.getDatastore().transaction(async (db) => {
      const sourceBoards = await find(
        Board,
        {
          projectId: sourceProject.id,
        },
        db,
      ).then((records) => _.sortBy(records, ['position', 'id']));
      const sourceBoardIds = sails.helpers.utils.mapRecords(sourceBoards);

      const [sourceLists, sourceLabels, sourceBaseCustomFieldGroups, sourceBoardCustomFieldGroups] =
        await Promise.all([
          findByIds(List, sourceBoardIds, 'boardId', db).then((records) =>
            _.sortBy(records, ['boardId', 'position', 'id']),
          ),
          findByIds(Label, sourceBoardIds, 'boardId', db).then((records) =>
            _.sortBy(records, ['boardId', 'position', 'id']),
          ),
          find(BaseCustomFieldGroup, { projectId: sourceProject.id }, db).then((records) =>
            _.sortBy(records, ['id']),
          ),
          findByIds(CustomFieldGroup, sourceBoardIds, 'boardId', db).then((records) =>
            _.sortBy(records, ['boardId', 'position', 'id']),
          ),
        ]);

      const sourceBaseCustomFields = await findByIds(
        CustomField,
        sails.helpers.utils.mapRecords(sourceBaseCustomFieldGroups),
        'baseCustomFieldGroupId',
        db,
      ).then((records) =>
        _.sortBy(records, ['baseCustomFieldGroupId', 'position', 'id']),
      );

      const sourceBoardCustomFields = await findByIds(
        CustomField,
        sails.helpers.utils.mapRecords(sourceBoardCustomFieldGroups),
        'customFieldGroupId',
        db,
      ).then((records) =>
        _.sortBy(records, ['customFieldGroupId', 'position', 'id']),
      );

      const total =
        2 +
        sourceBoards.length * 2 +
        sourceLists.length +
        sourceLabels.length +
        sourceBaseCustomFieldGroups.length +
        sourceBaseCustomFields.length +
        sourceBoardCustomFieldGroups.length +
        sourceBoardCustomFields.length;

      const ids = await sails.helpers.utils.generateIds.with({
        total,
        db,
      });
      const takeId = () => ids.shift();

      const projectId = takeId();
      const projectManagerId = takeId();

      const boardIdById = {};
      const listIdById = {};
      const labelIdById = {};
      const baseCustomFieldGroupIdById = {};
      const customFieldGroupIdById = {};

      const projectValues = {
        id: projectId,
        ..._.pick(values, ['name', 'description']),
        backgroundType: null,
        backgroundGradient: null,
        backgroundImageId: null,
        isHidden: false,
        ownerProjectManagerId: null,
      };

      const projectManagerValues = {
        id: projectManagerId,
        projectId,
        userId: actorUser.id,
      };

      if (values.type === Project.Types.PRIVATE) {
        projectValues.ownerProjectManagerId = projectManagerId;
      }

      const boardMembershipValues = sourceBoards.map((board) => ({
        id: takeId(),
        projectId,
        boardId: mapId(boardIdById, board.id),
        userId: actorUser.id,
        role: BoardMembership.Roles.EDITOR,
        canComment: null,
      }));

      const boardValues = sourceBoards.map((board) => {
        const id = takeId();
        boardIdById[board.id] = id;

        return {
          ..._.pick(board, BOARD_ATTRIBUTES),
          id,
          projectId,
        };
      });

      boardMembershipValues.forEach((boardMembership, index) => {
        boardMembership.boardId = boardValues[index].id;
      });

      const listValues = sourceLists.map((list) => {
        const id = takeId();
        listIdById[list.id] = id;

        return {
          ..._.pick(list, LIST_ATTRIBUTES),
          id,
          boardId: boardIdById[list.boardId],
        };
      });

      const labelValues = sourceLabels.map((label) => {
        const id = takeId();
        labelIdById[label.id] = id;

        return {
          ..._.pick(label, LABEL_ATTRIBUTES),
          id,
          boardId: boardIdById[label.boardId],
        };
      });

      const baseCustomFieldGroupValues = sourceBaseCustomFieldGroups.map((group) => {
        const id = takeId();
        baseCustomFieldGroupIdById[group.id] = id;

        return {
          ..._.pick(group, BASE_CUSTOM_FIELD_GROUP_ATTRIBUTES),
          id,
          projectId,
        };
      });

      const baseCustomFieldValues = sourceBaseCustomFields.map((field) => ({
        ..._.pick(field, CUSTOM_FIELD_ATTRIBUTES),
        id: takeId(),
        baseCustomFieldGroupId: baseCustomFieldGroupIdById[field.baseCustomFieldGroupId],
        customFieldGroupId: null,
      }));

      const boardCustomFieldGroupValues = sourceBoardCustomFieldGroups.map((group) => {
        const id = takeId();
        customFieldGroupIdById[group.id] = id;

        return {
          ..._.pick(group, CUSTOM_FIELD_GROUP_ATTRIBUTES),
          id,
          boardId: boardIdById[group.boardId],
          cardId: null,
          baseCustomFieldGroupId: mapId(
            baseCustomFieldGroupIdById,
            group.baseCustomFieldGroupId,
          ),
        };
      });

      const boardCustomFieldValues = sourceBoardCustomFields.map((field) => ({
        ..._.pick(field, CUSTOM_FIELD_ATTRIBUTES),
        id: takeId(),
        baseCustomFieldGroupId: null,
        customFieldGroupId: customFieldGroupIdById[field.customFieldGroupId],
      }));

      const [nextProject, nextProjectManager] = await Promise.all([
        Project.create(projectValues).fetch().usingConnection(db),
        ProjectManager.create(projectManagerValues).fetch().usingConnection(db),
      ]);

      const [nextBoards, nextBoardMemberships] = await Promise.all([
        createEach(Board, boardValues, db),
        createEach(BoardMembership, boardMembershipValues, db),
      ]);

      const [nextLists, nextLabels, nextBaseCustomFieldGroups] = await Promise.all([
        createEach(List, listValues, db),
        createEach(Label, labelValues, db),
        createEach(BaseCustomFieldGroup, baseCustomFieldGroupValues, db),
      ]);

      const [nextBaseCustomFields, nextCustomFieldGroups] = await Promise.all([
        createEach(CustomField, baseCustomFieldValues, db),
        createEach(CustomFieldGroup, boardCustomFieldGroupValues, db),
      ]);

      const nextBoardCustomFields = await createEach(CustomField, boardCustomFieldValues, db);

      return {
        project: nextProject,
        projectManager: nextProjectManager,
        boards: nextBoards,
        boardMemberships: nextBoardMemberships,
        lists: nextLists,
        labels: nextLabels,
        baseCustomFieldGroups: nextBaseCustomFieldGroups,
        customFieldGroups: nextCustomFieldGroups,
        customFields: [...nextBaseCustomFields, ...nextBoardCustomFields],
      };
    });

    const {
      project,
      projectManager,
      boards,
      boardMemberships,
      lists,
      labels,
      baseCustomFieldGroups,
      customFieldGroups,
      customFields,
    } = result;

    const scoper = sails.helpers.projects.makeScoper.with({ record: project });
    scoper.projectManagerUserIds = [projectManager.userId];

    const userIdsWithFullProjectVisibility = await scoper.getUserIdsWithFullProjectVisibility();

    userIdsWithFullProjectVisibility.forEach((userId) => {
      sails.sockets.broadcast(
        `user:${userId}`,
        'projectCreate',
        {
          item: project,
        },
        inputs.request,
      );
    });

    const webhooks = await Webhook.qm.getAll();

    sails.helpers.utils.sendWebhooks.with({
      webhooks,
      event: Webhook.Events.PROJECT_CREATE,
      buildData: () => ({
        item: project,
      }),
      user: actorUser,
    });

    return {
      project,
      projectManager,
      boards,
      boardMemberships,
      lists,
      labels,
      baseCustomFieldGroups,
      customFieldGroups,
      customFields,
    };
  },
};
