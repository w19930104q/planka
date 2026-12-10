/**
 * @swagger
 * POST /boards/{boardId}/card-templates:
 *   summary: Create card template
 *   tags:
 *     - Card Templates
 *   responses:
 *     200:
 *       description: Card template accepted
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               item:
 *                 $ref: '#/components/schemas/CardTemplate'
 */
/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  BOARD_NOT_FOUND: {
    boardNotFound: 'Board not found',
  },
  CARD_NOT_FOUND: {
    cardNotFound: 'Card not found',
  },
};

const isLabelSnapshotArray = (value) =>
  _.isArray(value) &&
  value.every(
    (item) =>
      _.isPlainObject(item) &&
      _.isString(item.color) &&
      Label.COLORS.includes(item.color) &&
      (_.isNil(item.name) || (_.isString(item.name) && item.name.length <= 128)),
  );

const isCustomFieldSnapshotArray = (value) =>
  _.isArray(value) &&
  value.every(
    (item) =>
      _.isPlainObject(item) &&
      _.isString(item.fieldName) &&
      item.fieldName.length <= 128 &&
      _.isString(item.content) &&
      item.content.length <= 512,
  );

module.exports = {
  inputs: {
    boardId: {
      ...idInput,
      required: true,
    },
    cardId: idInput,
    position: {
      type: 'number',
      min: 0,
    },
    name: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 128,
      required: true,
    },
    type: {
      type: 'string',
      isIn: Object.values(Card.Types),
    },
    description: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1048576,
      allowNull: true,
    },
    labels: {
      type: 'json',
      custom: isLabelSnapshotArray,
    },
    customFields: {
      type: 'json',
      custom: isCustomFieldSnapshotArray,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    boardNotFound: {
      responseType: 'notFound',
    },
    cardNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { board } = await sails.helpers.boards
      .getPathToProjectById(inputs.boardId)
      .intercept('pathNotFound', () => Errors.BOARD_NOT_FOUND);

    const boardMembership = await BoardMembership.qm.getOneByBoardIdAndUserId(
      board.id,
      currentUser.id,
    );

    if (!boardMembership) {
      throw Errors.BOARD_NOT_FOUND;
    }

    if (boardMembership.role !== BoardMembership.Roles.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    let values = _.pick(inputs, [
      'position',
      'name',
      'type',
      'description',
      'labels',
      'customFields',
    ]);

    values.name = values.name.trim();

    if (inputs.cardId) {
      const pathToProject = await sails.helpers.cards
        .getPathToProjectById(inputs.cardId)
        .intercept('pathNotFound', () => Errors.CARD_NOT_FOUND);

      if (pathToProject.card.boardId !== board.id) {
        throw Errors.CARD_NOT_FOUND;
      }

      const snapshot = await sails.helpers.cardTemplates.buildSnapshotFromCard.with({
        card: pathToProject.card,
      });

      values = {
        ..._.pick(pathToProject.card, ['type', 'description']),
        sourceCardId: pathToProject.card.id,
        ...snapshot,
        ...values,
      };
    }

    values = {
      labels: [],
      customFields: [],
      ...values,
    };

    if (!values.type) {
      values.type = board.defaultCardType;
    }

    const item = await sails.helpers.cardTemplates.createOne.with({
      values: {
        ...values,
        board,
      },
      request: this.req,
    });

    return {
      item,
    };
  },
};
