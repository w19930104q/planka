/*
 * Requires a PostgreSQL datastore because project copying runs inside a
 * native transaction and uses the next_id() SQL function.
 */

const { expect } = require('chai');

describe('projects/copyOne', () => {
  const suffix = Date.now().toString(36);
  let counter = 0;
  const createdProjectIds = [];
  let actorUser;

  const uniqueName = (prefix) => {
    counter += 1;
    return `${prefix} ${suffix} ${counter}`;
  };

  before(async () => {
    actorUser = await User.qm.createOne({
      email: `project-copy-${suffix}@test.test`,
      password: 'password',
      role: User.Roles.ADMIN,
      name: 'Project Copy Test',
    });
  });

  after(async () => {
    const boardsForCleanup = await Board.find({ projectId: createdProjectIds });
    const boardIdsForCleanup = sails.helpers.utils.mapRecords(boardsForCleanup);
    const listsForCleanup = await List.find({ boardId: boardIdsForCleanup });
    const cardIdsForCleanup = sails.helpers.utils.mapRecords(
      await Card.find({ listId: sails.helpers.utils.mapRecords(listsForCleanup) }),
    );
    const baseGroups = await BaseCustomFieldGroup.find({ projectId: createdProjectIds });
    const boardGroups = await CustomFieldGroup.find({
      boardId: boardIdsForCleanup,
    });
    const cardGroups = await CustomFieldGroup.find({
      cardId: cardIdsForCleanup,
    });
    const groups = [...boardGroups, ...cardGroups];
    const projectManagerIds = await sails.helpers.utils.mapRecords(
      await ProjectManager.find({ projectId: createdProjectIds }),
    );
    const boardIds = boardIdsForCleanup;

    if (createdProjectIds.length === 0) {
      await User.destroyOne(actorUser.id);
      return;
    }

    await Comment.destroy({ cardId: cardIdsForCleanup });
    await Action.destroy({ cardId: cardIdsForCleanup });
    await Card.destroy({ id: cardIdsForCleanup });
    await CustomField.destroy({
      or: [
        { baseCustomFieldGroupId: sails.helpers.utils.mapRecords(baseGroups) },
        { customFieldGroupId: sails.helpers.utils.mapRecords(groups) },
      ],
    });
    await CustomFieldGroup.destroy({ id: sails.helpers.utils.mapRecords(groups) });
    await BaseCustomFieldGroup.destroy({ projectId: createdProjectIds });
    await Label.destroy({ boardId: boardIds });
    await List.destroy({ boardId: boardIds });
    await BoardMembership.destroy({ boardId: boardIds });
    await Board.destroy({ projectId: createdProjectIds });
    await ProjectManager.destroy({ id: projectManagerIds });
    await Project.destroy({ id: createdProjectIds });
    await User.destroyOne(actorUser.id);
  });

  it('copies project structure one-to-one without card data', async () => {
    const sourceProject = await Project.create({
      name: uniqueName('Source Project'),
      description: 'Source description',
      isHidden: false,
    }).fetch();
    createdProjectIds.push(sourceProject.id);

    const sourceBoard = await Board.create({
      projectId: sourceProject.id,
      position: 1024,
      name: uniqueName('Source Board'),
      defaultView: Board.Views.GRID,
      defaultCardType: Card.Types.STORY,
      limitCardTypesToDefaultOne: true,
      alwaysDisplayCardCreator: true,
      showCardCounter: true,
      displayCardAges: true,
      expandTaskListsByDefault: true,
    }).fetch();

    const sourceList = await List.create({
      boardId: sourceBoard.id,
      type: List.Types.ACTIVE,
      position: 2048,
      name: uniqueName('Source List'),
      color: List.COLORS[0],
    }).fetch();

    const sourceLabel = await Label.create({
      boardId: sourceBoard.id,
      position: 4096,
      name: uniqueName('Source Label'),
      color: Label.COLORS[0],
    }).fetch();

    const sourceBaseGroup = await BaseCustomFieldGroup.create({
      projectId: sourceProject.id,
      name: uniqueName('Source Base Group'),
    }).fetch();

    const sourceBaseField = await CustomField.create({
      baseCustomFieldGroupId: sourceBaseGroup.id,
      position: 8192,
      name: uniqueName('Source Base Field'),
      showOnFrontOfCard: true,
    }).fetch();

    const sourceTemplate = await CustomFieldGroup.create({
      boardId: sourceBoard.id,
      baseCustomFieldGroupId: sourceBaseGroup.id,
      position: 16384,
      name: uniqueName('Source Template'),
    }).fetch();

    const sourceTemplateField = await CustomField.create({
      customFieldGroupId: sourceTemplate.id,
      position: 32768,
      name: uniqueName('Source Template Field'),
      showOnFrontOfCard: true,
    }).fetch();

    const sourceCard = await Card.create({
      boardId: sourceBoard.id,
      listId: sourceList.id,
      type: Card.Types.PROJECT,
      position: 65536,
      name: uniqueName('Source Card'),
    }).fetch();

    await Comment.create({
      cardId: sourceCard.id,
      userId: actorUser.id,
      text: 'Source comment',
    });

    await Action.create({
      boardId: sourceBoard.id,
      cardId: sourceCard.id,
      userId: actorUser.id,
      type: Action.Types.CREATE_CARD,
      data: {},
    });

    const sourceCardFieldGroup = await CustomFieldGroup.create({
      cardId: sourceCard.id,
      position: 49152,
      name: uniqueName('Source Card Field Group'),
    }).fetch();

    await CustomField.create({
      customFieldGroupId: sourceCardFieldGroup.id,
      position: 65536,
      name: uniqueName('Source Card Field'),
    });

    const result = await sails.helpers.projects.copyOne.with({
      record: sourceProject,
      values: {
        type: Project.Types.SHARED,
        name: uniqueName('Copied Project'),
        description: 'Copied description',
      },
      actorUser,
    });
    createdProjectIds.push(result.project.id);

    expect(result.boards).to.have.lengthOf(1);
    expect(result.lists).to.have.lengthOf(1);
    expect(result.labels).to.have.lengthOf(1);
    expect(result.baseCustomFieldGroups).to.have.lengthOf(1);
    expect(result.customFieldGroups).to.have.lengthOf(1);
    expect(result.customFields).to.have.lengthOf(2);
    expect(result.customFieldGroups.every((group) => group.cardId === null)).to.equal(true);
    expect(result.boardMemberships).to.have.lengthOf(1);
    expect(result.boardMemberships[0]).to.include({
      projectId: result.project.id,
      boardId: result.boards[0].id,
      userId: actorUser.id,
      role: BoardMembership.Roles.EDITOR,
    });

    const copiedBoard = result.boards[0];
    expect(copiedBoard.projectId).to.equal(result.project.id);
    expect(copiedBoard).to.include(
      _.pick(sourceBoard, [
        'position',
        'name',
        'defaultView',
        'defaultCardType',
        'limitCardTypesToDefaultOne',
        'alwaysDisplayCardCreator',
        'showCardCounter',
        'displayCardAges',
        'expandTaskListsByDefault',
      ]),
    );

    expect(result.lists[0]).to.include({
      ..._.pick(sourceList, ['type', 'position', 'name', 'color']),
      boardId: copiedBoard.id,
    });
    expect(result.lists[0].id).to.not.equal(sourceList.id);
    expect(_.keyBy(result.lists, 'boardId')[copiedBoard.id]).to.exist;
    expect(result.labels[0]).to.include({
      ..._.pick(sourceLabel, ['position', 'name', 'color']),
      boardId: copiedBoard.id,
    });
    expect(result.labels[0].id).to.not.equal(sourceLabel.id);
    expect(_.map(result.lists, 'position')).to.deep.equal([sourceList.position]);
    expect(_.map(result.labels, 'position')).to.deep.equal([sourceLabel.position]);
    expect(_.keyBy(result.labels, 'boardId')[copiedBoard.id]).to.exist;

    expect(result.baseCustomFieldGroups[0]).to.include({
      ..._.pick(sourceBaseGroup, ['name']),
      projectId: result.project.id,
    });
    expect(result.baseCustomFieldGroups[0].id).to.not.equal(sourceBaseGroup.id);
    expect(result.customFieldGroups[0]).to.include({
      ..._.pick(sourceTemplate, ['position', 'name']),
      boardId: copiedBoard.id,
      baseCustomFieldGroupId: result.baseCustomFieldGroups[0].id,
    });
    expect(result.customFieldGroups[0].id).to.not.equal(sourceTemplate.id);
    const copiedBaseField = result.customFields.find(
      (field) => field.baseCustomFieldGroupId === result.baseCustomFieldGroups[0].id,
    );
    const copiedTemplateField = result.customFields.find(
      (field) => field.customFieldGroupId === result.customFieldGroups[0].id,
    );

    expect(copiedBaseField).to.include(
      _.pick(sourceBaseField, ['position', 'name', 'showOnFrontOfCard']),
    );
    expect(copiedBaseField.id).to.not.equal(sourceBaseField.id);
    expect(copiedTemplateField).to.include(
      _.pick(sourceTemplateField, ['position', 'name', 'showOnFrontOfCard']),
    );
    expect(copiedTemplateField.id).to.not.equal(sourceTemplateField.id);

    const copiedCards = await Card.find({ boardId: copiedBoard.id });
    expect(copiedCards).to.have.lengthOf(0);
    expect(await Action.find({ boardId: copiedBoard.id })).to.have.lengthOf(0);

    const sourceCards = await Card.find({ boardId: sourceBoard.id });
    expect(sourceCards).to.have.lengthOf(1);
    expect(
      await Comment.find({ cardId: sails.helpers.utils.mapRecords(sourceCards) }),
    ).to.have.lengthOf(1);
    expect(await Action.find({ boardId: sourceBoard.id })).to.have.lengthOf(1);
  });

  it('copies 50 lists and 500 labels within three seconds', async function performanceTest() {
    this.timeout(10000);

    const sourceProject = await Project.create({
      name: uniqueName('Performance Source Project'),
      isHidden: false,
    }).fetch();
    createdProjectIds.push(sourceProject.id);

    const sourceBoard = await Board.create({
      projectId: sourceProject.id,
      position: 1024,
      name: uniqueName('Performance Source Board'),
    }).fetch();

    await List.createEach(
      Array.from({ length: 50 }, (_, index) => ({
        boardId: sourceBoard.id,
        type: List.Types.ACTIVE,
        position: (index + 1) * 1024,
        name: uniqueName(`Performance List ${index + 1}`),
      })),
    );

    await Label.createEach(
      Array.from({ length: 500 }, (_, index) => ({
        boardId: sourceBoard.id,
        position: (index + 1) * 1024,
        name: uniqueName(`Performance Label ${index + 1}`),
        color: Label.COLORS[index % Label.COLORS.length],
      })),
    );

    const startedAt = Date.now();
    const result = await sails.helpers.projects.copyOne.with({
      record: sourceProject,
      values: {
        type: Project.Types.SHARED,
        name: uniqueName('Performance Copied Project'),
      },
      actorUser,
    });
    const elapsedMilliseconds = Date.now() - startedAt;
    createdProjectIds.push(result.project.id);

    expect(result.lists).to.have.lengthOf(50);
    expect(result.labels).to.have.lengthOf(500);
    expect(elapsedMilliseconds).to.be.below(3000);
  });

  it('copies an empty project without card data or extra structure', async () => {
    const sourceProject = await Project.create({
      name: uniqueName('Empty Source Project'),
      isHidden: false,
    }).fetch();
    createdProjectIds.push(sourceProject.id);

    const result = await sails.helpers.projects.copyOne.with({
      record: sourceProject,
      values: {
        type: Project.Types.PRIVATE,
        name: uniqueName('Empty Copied Project'),
      },
      actorUser,
    });
    createdProjectIds.push(result.project.id);

    expect(result.boards).to.have.lengthOf(0);
    expect(result.lists).to.have.lengthOf(0);
    expect(result.labels).to.have.lengthOf(0);
    expect(result.baseCustomFieldGroups).to.have.lengthOf(0);
    expect(result.customFieldGroups).to.have.lengthOf(0);
    expect(result.customFields).to.have.lengthOf(0);
    expect(result.project.ownerProjectManagerId).to.equal(result.projectManager.id);
  });
});
