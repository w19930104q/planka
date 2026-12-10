/**
 * @swagger
 * PATCH /card-templates/{id}:
 *   summary: Update card template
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
  CARD_TEMPLATE_NOT_FOUND: {
    cardTemplateNotFound: 'Card template not found',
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
    id: {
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
    cardTemplateNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const pathToProject = await sails.helpers.cardTemplates
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.CARD_TEMPLATE_NOT_FOUND);

    let { cardTemplate } = pathToProject;
    const { board } = pathToProject;

    const boardMembership = await BoardMembership.qm.getOneByBoardIdAndUserId(
      board.id,
      currentUser.id,
    );

    if (!boardMembership) {
      throw Errors.CARD_TEMPLATE_NOT_FOUND;
    }

    if (boardMembership.role !== BoardMembership.Roles.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const values = _.pick(inputs, [
      'cardId',
      'position',
      'name',
      'type',
      'description',
      'labels',
      'customFields',
      'sourceCardId',
    ]);

    if (inputs.cardId) {
      const pathToCardProject = await sails.helpers.cards
        .getPathToProjectById(inputs.cardId)
        .intercept('pathNotFound', () => Errors.CARD_TEMPLATE_NOT_FOUND);

      if (pathToCardProject.card.boardId !== board.id) {
        throw Errors.CARD_TEMPLATE_NOT_FOUND;
      }

      const snapshot = await sails.helpers.cardTemplates.buildSnapshotFromCard.with({
        card: pathToCardProject.card,
      });

      Object.assign(values, {
        ..._.pick(pathToCardProject.card, ['type', 'description']),
        ...snapshot,
        sourceCardId: pathToCardProject.card.id,
      });
    }

    delete values.cardId;

    if (values.name) {
      values.name = values.name.trim();
    }

    cardTemplate = await sails.helpers.cardTemplates.updateOne.with({
      record: cardTemplate,
      values,
      request: this.req,
    });

    if (!cardTemplate) {
      throw Errors.CARD_TEMPLATE_NOT_FOUND;
    }

    return {
      item: cardTemplate,
    };
  },
};
