/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { getOccurrenceKey, getFollowingOccurrence } = require('./schedule');

const RULE_COLUMNS = `
  id, board_id, list_id, project_id, creator_user_id, name, description, card_type,
  frequency, due_time, time_zone, weekday, day_of_month, status, next_due_at,
  last_occurrence_at, last_card_id, paused_at, resumed_at, created_at, updated_at
`;

const GENERATION_COLUMNS = `
  id, rule_id, occurrence_key, scheduled_at, status, card_id, attempts,
  last_error, rule_snapshot, created_at, updated_at
`;

const toIso = (value) =>
  value === null || value === undefined ? null : new Date(value).toISOString();

const mapRuleRow = (row) => {
  if (!row) {
    return null;
  }

  return {
    id: String(row.id),
    boardId: String(row.board_id),
    listId: String(row.list_id),
    projectId: String(row.project_id),
    creatorUserId: row.creator_user_id === null ? null : String(row.creator_user_id),
    name: row.name,
    description: row.description,
    cardType: row.card_type,
    frequency: row.frequency,
    dueTime: row.due_time,
    timeZone: row.time_zone,
    weekday: row.weekday === null ? null : Number(row.weekday),
    dayOfMonth: row.day_of_month === null ? null : Number(row.day_of_month),
    status: row.status,
    nextDueAt: toIso(row.next_due_at),
    lastOccurrenceAt: toIso(row.last_occurrence_at),
    lastCardId: row.last_card_id === null ? null : String(row.last_card_id),
    pausedAt: toIso(row.paused_at),
    resumedAt: toIso(row.resumed_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
};

const mapGenerationRow = (row) => {
  if (!row) {
    return null;
  }

  let ruleSnapshot = row.rule_snapshot;
  if (typeof ruleSnapshot === 'string') {
    try {
      ruleSnapshot = JSON.parse(ruleSnapshot);
    } catch {
      ruleSnapshot = null;
    }
  }

  return {
    id: String(row.id),
    ruleId: String(row.rule_id),
    occurrenceKey: row.occurrence_key,
    scheduledAt: toIso(row.scheduled_at),
    status: row.status,
    cardId: row.card_id === null ? null : String(row.card_id),
    attempts: Number(row.attempts || 0),
    lastError: row.last_error,
    ruleSnapshot,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
};

const createPlankaRecurringCardRepository = () => ({
  async listDueRuleBatch({ now, limit }) {
    const result = await sails.sendNativeQuery(
      `
        SELECT ${RULE_COLUMNS}
        FROM recurring_card_rule
        WHERE status = 'active'
          AND next_due_at <= $1
        ORDER BY next_due_at ASC, id ASC
        LIMIT $2
      `,
      [now, limit],
    );

    return result.rows.map(mapRuleRow);
  },

  claimDueOccurrence({ rule, now }) {
    return sails.getDatastore().transaction(async (db) => {
      const lockedRuleResult = await sails
        .sendNativeQuery(
          `SELECT ${RULE_COLUMNS} FROM recurring_card_rule WHERE id = $1 FOR UPDATE`,
          [rule.id],
        )
        .usingConnection(db);

      const currentRule = mapRuleRow(lockedRuleResult.rows[0]);

      if (!currentRule) {
        return { status: 'missing' };
      }

      if (currentRule.status !== 'active') {
        return { status: 'paused', rule: currentRule };
      }

      const nowTime = new Date(now).getTime();
      const occurrenceAt = new Date(currentRule.nextDueAt);

      if (occurrenceAt.getTime() > nowTime) {
        return { status: 'not-due', rule: currentRule };
      }

      const occurrenceKey = getOccurrenceKey(occurrenceAt);
      const nextOccurrenceAt = getFollowingOccurrence(currentRule, occurrenceAt);
      const snapshot = { ...currentRule };

      const insertGenerationResult = await sails
        .sendNativeQuery(
          `
            INSERT INTO recurring_card_generation
              (id, rule_id, occurrence_key, scheduled_at, status, rule_snapshot, attempts,
               created_at, updated_at)
            VALUES
              (next_id(), $1, $2, $3, 'pending', $4::jsonb, 1, now(), now())
            ON CONFLICT (rule_id, occurrence_key) DO NOTHING
            RETURNING id
          `,
          [currentRule.id, occurrenceKey, occurrenceAt.toISOString(), JSON.stringify(snapshot)],
        )
        .usingConnection(db);

      let generationId;

      if (insertGenerationResult.rows[0]) {
        generationId = String(insertGenerationResult.rows[0].id);
      } else {
        const existingGenerationResult = await sails
          .sendNativeQuery(
            `
              SELECT id
              FROM recurring_card_generation
              WHERE rule_id = $1 AND occurrence_key = $2
              FOR UPDATE
            `,
            [currentRule.id, occurrenceKey],
          )
          .usingConnection(db);

        if (!existingGenerationResult.rows[0]) {
          throw new Error('Recurring card generation conflict did not create a row');
        }

        generationId = String(existingGenerationResult.rows[0].id);
      }

      const updateRuleResult = await sails
        .sendNativeQuery(
          `
            UPDATE recurring_card_rule
            SET next_due_at = $2,
                last_occurrence_at = $3,
                updated_at = now()
            WHERE id = $1
              AND status = 'active'
              AND next_due_at = $4
            RETURNING ${RULE_COLUMNS}
          `,
          [
            currentRule.id,
            nextOccurrenceAt.toISOString(),
            occurrenceAt.toISOString(),
            currentRule.nextDueAt,
          ],
        )
        .usingConnection(db);

      if (updateRuleResult.rows.length !== 1) {
        throw new Error('Recurring card rule could not be claimed atomically');
      }

      const generationResult = await sails
        .sendNativeQuery(
          `SELECT ${GENERATION_COLUMNS} FROM recurring_card_generation WHERE id = $1`,
          [generationId],
        )
        .usingConnection(db);

      return {
        status: 'claimed',
        rule: mapRuleRow(updateRuleResult.rows[0]),
        occurrence: {
          key: occurrenceKey,
          scheduledAt: occurrenceAt.toISOString(),
        },
        generation: mapGenerationRow(generationResult.rows[0]),
      };
    });
  },

  async listPendingGenerations({ limit }) {
    const result = await sails.sendNativeQuery(
      `
        SELECT ${GENERATION_COLUMNS}
        FROM recurring_card_generation
        WHERE status = 'pending'
        ORDER BY scheduled_at ASC, id ASC
        LIMIT $1
      `,
      [limit],
    );

    return result.rows.map(mapGenerationRow);
  },

  async markGenerationSucceeded({ generationId, cardId }) {
    await sails.sendNativeQuery(
      `
        UPDATE recurring_card_generation
        SET status = 'succeeded',
            card_id = $2,
            last_error = NULL,
            updated_at = now()
        WHERE id = $1
      `,
      [generationId, cardId],
    );
  },

  async markGenerationFailed({ generationId, error }) {
    const message = error && error.message ? error.message : String(error);

    await sails.sendNativeQuery(
      `
        UPDATE recurring_card_generation
        SET attempts = attempts + 1,
            last_error = $2,
            updated_at = now()
        WHERE id = $1
      `,
      [generationId, message.slice(0, 4000)],
    );
  },
});

module.exports = {
  createPlankaRecurringCardRepository,
  mapRuleRow,
  mapGenerationRow,
};
