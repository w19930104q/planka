/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const STATUSES = Object.freeze({
  PENDING: 'pending',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
});

module.exports = {
  Statuses: STATUSES,

  attributes: {
    occurrenceKey: {
      type: 'string',
      required: true,
      maxLength: 64,
      columnName: 'occurrence_key',
    },
    scheduledAt: {
      type: 'ref',
      required: true,
      columnName: 'scheduled_at',
    },
    status: {
      type: 'string',
      isIn: Object.values(STATUSES),
      required: true,
      defaultsTo: STATUSES.PENDING,
    },
    attempts: {
      type: 'number',
      required: true,
      defaultsTo: 0,
    },
    lastError: {
      type: 'string',
      allowNull: true,
      columnName: 'last_error',
    },
    ruleSnapshot: {
      type: 'json',
      required: true,
      columnName: 'rule_snapshot',
    },

    ruleId: {
      model: 'RecurringCardRule',
      required: true,
      columnName: 'rule_id',
    },
    cardId: {
      model: 'Card',
      allowNull: true,
      columnName: 'card_id',
    },
  },

  tableName: 'recurring_card_generation',
};
