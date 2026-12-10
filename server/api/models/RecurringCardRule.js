/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const Card = require('./Card');
const { FREQUENCIES, STATUSES } = require('../../utils/recurring-cards/schedule');

module.exports = {
  Frequencies: FREQUENCIES,
  Statuses: STATUSES,

  attributes: {
    name: {
      type: 'string',
      required: true,
      maxLength: 1024,
    },
    description: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1048576,
      allowNull: true,
    },
    cardType: {
      type: 'string',
      isIn: Object.values(Card.Types),
      defaultsTo: Card.Types.PROJECT,
      columnName: 'card_type',
    },
    frequency: {
      type: 'string',
      isIn: Object.values(FREQUENCIES),
      required: true,
    },
    dueTime: {
      type: 'string',
      required: true,
      maxLength: 5,
      columnName: 'due_time',
    },
    timeZone: {
      type: 'string',
      required: true,
      maxLength: 64,
      defaultsTo: 'UTC',
      columnName: 'time_zone',
    },
    weekday: {
      type: 'number',
      allowNull: true,
      columnName: 'weekday',
    },
    dayOfMonth: {
      type: 'number',
      allowNull: true,
      columnName: 'day_of_month',
    },
    status: {
      type: 'string',
      isIn: Object.values(STATUSES),
      required: true,
      defaultsTo: STATUSES.ACTIVE,
    },
    nextDueAt: {
      type: 'ref',
      required: true,
      columnName: 'next_due_at',
    },
    lastOccurrenceAt: {
      type: 'ref',
      allowNull: true,
      columnName: 'last_occurrence_at',
    },
    lastCardId: {
      model: 'Card',
      allowNull: true,
      columnName: 'last_card_id',
    },
    pausedAt: {
      type: 'ref',
      allowNull: true,
      columnName: 'paused_at',
    },
    resumedAt: {
      type: 'ref',
      allowNull: true,
      columnName: 'resumed_at',
    },

    boardId: {
      model: 'Board',
      required: true,
      columnName: 'board_id',
    },
    listId: {
      model: 'List',
      required: true,
      columnName: 'list_id',
    },
    projectId: {
      model: 'Project',
      required: true,
      columnName: 'project_id',
    },
    creatorUserId: {
      model: 'User',
      allowNull: true,
      columnName: 'creator_user_id',
    },
  },

  tableName: 'recurring_card_rule',
};
