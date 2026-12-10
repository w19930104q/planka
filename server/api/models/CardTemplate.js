/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * CardTemplate.js
 *
 * @description :: A reusable snapshot of card content within a board.
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     CardTemplate:
 *       type: object
 *       required:
 *         - id
 *         - boardId
 *         - position
 *         - name
 *         - type
 *         - description
 *         - labels
 *         - customFields
 *         - createdAt
 *         - updatedAt
 *       properties:
 *         id:
 *           type: string
 *         boardId:
 *           type: string
 *         sourceCardId:
 *           type: string
 *           nullable: true
 *         position:
 *           type: number
 *         name:
 *           type: string
 *         type:
 *           type: string
 *           enum: [project, story]
 *         description:
 *           type: string
 *           nullable: true
 *         labels:
 *           type: array
 *           items:
 *             type: object
 *         customFields:
 *           type: array
 *           items:
 *             type: object
 *         createdAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 */

const Card = require('./Card');

module.exports = {
  attributes: {
    position: {
      type: 'number',
    },
    name: {
      type: 'string',
      required: true,
      maxLength: 128,
    },
    type: {
      type: 'string',
      isIn: Object.values(Card.Types),
      required: true,
    },
    description: {
      type: 'string',
      isNotEmptyString: true,
      allowNull: true,
      maxLength: 1048576,
    },
    labels: {
      type: 'json',
      defaultsTo: [],
    },
    customFields: {
      type: 'json',
      defaultsTo: [],
    },

    boardId: {
      model: 'Board',
      required: true,
      columnName: 'board_id',
    },
    sourceCardId: {
      model: 'Card',
      columnName: 'source_card_id',
    },
  },

  tableName: 'card_template',
};
