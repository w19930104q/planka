/**
 * @swagger
 * DELETE /card-templates/{id}:
 *   summary: Delete card template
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

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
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

    cardTemplate = await sails.helpers.cardTemplates.deleteOne.with({
      record: cardTemplate,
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
