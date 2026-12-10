/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { POSITION_GAP } = require('../../../constants');

module.exports = {
  inputs: {
    card: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { card } = inputs;

    const cardLabels = await CardLabel.qm.getByCardId(card.id);
    const labelIds = sails.helpers.utils.mapRecords(cardLabels, 'labelId');
    const labels = await Label.qm.getByIds(labelIds);

    const boardCustomFieldGroups = await CustomFieldGroup.qm.getByBoardId(card.boardId);
    const cardCustomFieldGroups = await CustomFieldGroup.qm.getByCardId(card.id);
    const customFieldGroups = [...boardCustomFieldGroups, ...cardCustomFieldGroups];

    const baseCustomFieldGroups = await BaseCustomFieldGroup.qm.getByIds(
      sails.helpers.utils
        .mapRecords(customFieldGroups, 'baseCustomFieldGroupId', true, true)
        .filter(Boolean),
    );

    const baseCustomFieldGroupById = _.keyBy(baseCustomFieldGroups, 'id');
    const customFieldGroupById = _.keyBy(customFieldGroups, 'id');

    const customFields = await CustomField.qm.getByCustomFieldGroupIds(
      sails.helpers.utils.mapRecords(customFieldGroups),
    );
    const baseCustomFields = await CustomField.qm.getByBaseCustomFieldGroupIds(
      sails.helpers.utils
        .mapRecords(customFieldGroups, 'baseCustomFieldGroupId', true, true)
        .filter(Boolean),
    );

    const customFieldById = _.keyBy([...customFields, ...baseCustomFields], 'id');
    const customFieldValues = await CustomFieldValue.qm.getByCardId(card.id);

    return {
      labels: labels.map((label) => _.pick(label, ['name', 'color'])),
      customFields: customFieldValues
        .map((customFieldValue) => {
          const customFieldGroup = customFieldGroupById[customFieldValue.customFieldGroupId];
          const customField = customFieldById[customFieldValue.customFieldId];

          if (!customFieldGroup || !customField) {
            return null;
          }

          const baseCustomFieldGroupId =
            customFieldGroup.baseCustomFieldGroupId || customField.baseCustomFieldGroupId || null;

          const baseCustomFieldGroup = baseCustomFieldGroupById[baseCustomFieldGroupId];

          const groupPosition = customFieldGroup.boardId
            ? customFieldGroup.position
            : customFieldGroup.position + POSITION_GAP * boardCustomFieldGroups.length;

          return {
            groupId: customFieldGroup.id,
            groupPosition,
            groupName:
              customFieldGroup.name || (baseCustomFieldGroup && baseCustomFieldGroup.name) || null,
            baseCustomFieldGroupId,
            fieldPosition: customField.position,
            fieldName: customField.name,
            showOnFrontOfCard: customField.showOnFrontOfCard,
            content: customFieldValue.content,
          };
        })
        .filter(Boolean),
    };
  },
};
