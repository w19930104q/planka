/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { POSITION_GAP } = require('../../../constants');

module.exports = {
  inputs: {
    template: {
      type: 'ref',
      required: true,
    },
    card: {
      type: 'ref',
      required: true,
    },
    board: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { template, card, board } = inputs;

    const cardLabels = [];
    const labels = await Label.qm.getByBoardId(board.id);

    // Labels are intentionally matched by their immutable name/color snapshot.
    // Matching that way keeps a saved template useful when board labels were
    // recreated, while every card still gets its own row in card_label.
    const labelByKey = new Map(
      labels.map((label) => [`${label.name || ''}\u0000${label.color}`, label]),
    );

    // eslint-disable-next-line no-restricted-syntax
    for (const templateLabel of template.labels || []) {
      if (!templateLabel || !Label.COLORS.includes(templateLabel.color)) {
        continue; // eslint-disable-line no-continue
      }

      const key = `${templateLabel.name || ''}\u0000${templateLabel.color}`;
      let label = labelByKey.get(key);

      if (!label) {
        const nextPosition =
          labels.length > 0
            ? Math.max(...labels.map((item) => item.position)) + POSITION_GAP
            : POSITION_GAP;

        // eslint-disable-next-line no-await-in-loop
        label = await Label.qm.createOne({
          boardId: board.id,
          position: nextPosition,
          name: templateLabel.name || null,
          color: templateLabel.color,
        });

        sails.sockets.broadcast(
          board.id,
          'labelCreate',
          {
            item: label,
          },
          inputs.request,
        );

        labels.push(label);
        labelByKey.set(key, label);
      }

      // eslint-disable-next-line no-await-in-loop
      const existingCardLabel = await CardLabel.qm.getOneByCardIdAndLabelId(card.id, label.id);

      if (!existingCardLabel) {
        cardLabels.push(
          // eslint-disable-next-line no-await-in-loop
          await CardLabel.qm.createOne({
            cardId: card.id,
            labelId: label.id,
          }),
        );

        sails.sockets.broadcast(
          board.id,
          'cardLabelCreate',
          {
            item: {
              cardId: card.id,
              labelId: label.id,
            },
          },
          inputs.request,
        );
      }
    }

    const boardGroups = await CustomFieldGroup.qm.getByBoardId(board.id);
    const cardGroups = await CustomFieldGroup.qm.getByCardId(card.id);

    const baseGroupIds = sails.helpers.utils
      .mapRecords([...boardGroups, ...cardGroups], 'baseCustomFieldGroupId', true, true)
      .filter(Boolean);
    const boardFields = await CustomField.qm.getByCustomFieldGroupIds(
      sails.helpers.utils.mapRecords(boardGroups),
    );
    const baseFields = await CustomField.qm.getByBaseCustomFieldGroupIds(baseGroupIds);

    const boardFieldByGroupAndName = new Map(
      boardFields.map((field) => [`${field.customFieldGroupId}\u0000${field.name}`, field]),
    );
    const baseFieldByGroupAndName = new Map(
      baseFields.map((field) => [`${field.baseCustomFieldGroupId}\u0000${field.name}`, field]),
    );

    const cardGroupByKey = new Map();
    const cardFieldByGroupAndName = new Map();
    const customFieldGroups = [];
    const customFields = [];
    const customFieldValues = [];

    let nextCardGroupPosition =
      cardGroups.length > 0
        ? Math.max(...cardGroups.map((group) => group.position)) + POSITION_GAP
        : POSITION_GAP * (boardGroups.length + 1);

    // eslint-disable-next-line no-restricted-syntax
    for (const templateField of template.customFields || []) {
      if (!templateField || !templateField.fieldName || !templateField.content) {
        continue; // eslint-disable-line no-continue
      }

      const groupKey = templateField.baseCustomFieldGroupId
        ? `base:${templateField.baseCustomFieldGroupId}`
        : `card:${templateField.groupName || ''}`;

      let group = boardGroups.find((item) => {
        if (templateField.baseCustomFieldGroupId) {
          return item.baseCustomFieldGroupId === templateField.baseCustomFieldGroupId;
        }

        return (
          item.id === templateField.groupId ||
          (!item.baseCustomFieldGroupId &&
            item.name === templateField.groupName &&
            item.position === templateField.groupPosition)
        );
      });

      if (!group) {
        group =
          cardGroups.find((item) =>
            templateField.baseCustomFieldGroupId
              ? item.baseCustomFieldGroupId === templateField.baseCustomFieldGroupId
              : item.id === templateField.groupId ||
                (!item.baseCustomFieldGroupId && item.name === templateField.groupName),
          ) || cardGroupByKey.get(groupKey);
      }

      if (!group) {
        // eslint-disable-next-line no-await-in-loop
        group = await CustomFieldGroup.qm.createOne({
          id: `${card.id}-group-${cardGroups.length + 1}`,
          cardId: card.id,
          baseCustomFieldGroupId: templateField.baseCustomFieldGroupId || null,
          name: templateField.baseCustomFieldGroupId ? null : templateField.groupName,
          position: nextCardGroupPosition,
        });

        sails.sockets.broadcast(
          board.id,
          'customFieldGroupCreate',
          {
            item: group,
          },
          inputs.request,
        );

        nextCardGroupPosition += POSITION_GAP;
        cardGroups.push(group);
        cardGroupByKey.set(groupKey, group);
        customFieldGroups.push(group);
      }

      let field;
      if (templateField.baseCustomFieldGroupId) {
        field = baseFieldByGroupAndName.get(
          `${templateField.baseCustomFieldGroupId}\u0000${templateField.fieldName}`,
        );
      } else if (group.boardId) {
        field = boardFieldByGroupAndName.get(`${group.id}\u0000${templateField.fieldName}`);
      } else {
        const fieldKey = `${group.id}\u0000${templateField.fieldName}`;
        field = cardFieldByGroupAndName.get(fieldKey);

        if (!field) {
          // eslint-disable-next-line no-await-in-loop
          field = await CustomField.qm.createOne({
            id: `${group.id}-field-${cardFieldByGroupAndName.size + 1}`,
            customFieldGroupId: group.id,
            name: templateField.fieldName,
            position: templateField.fieldPosition,
            showOnFrontOfCard: templateField.showOnFrontOfCard,
          });

          sails.sockets.broadcast(
            board.id,
            'customFieldCreate',
            {
              item: field,
            },
            inputs.request,
          );

          cardFieldByGroupAndName.set(fieldKey, field);
          customFields.push(field);
        }
      }

      if (field) {
        // eslint-disable-next-line no-await-in-loop
        const createdValue = await CustomFieldValue.qm.create([
          {
            cardId: card.id,
            customFieldGroupId: group.id,
            customFieldId: field.id,
            content: templateField.content,
          },
        ]);

        if (createdValue.length === 0) {
          continue; // eslint-disable-line no-continue
        }

        customFieldValues.push(...createdValue);

        sails.sockets.broadcast(
          board.id,
          'customFieldValueUpdate',
          {
            item: createdValue[0],
          },
          inputs.request,
        );
      }
    }

    return {
      cardLabels,
      customFieldGroups,
      customFields,
      customFieldValues,
    };
  },
};
