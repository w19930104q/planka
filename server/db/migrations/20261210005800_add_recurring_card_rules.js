/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports.up = async (knex) => {
  await knex.schema.createTable('recurring_card_rule', (table) => {
    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('board_id').notNullable();
    table.bigInteger('list_id').notNullable();
    table.bigInteger('project_id').notNullable();
    table.bigInteger('creator_user_id');

    table.text('name').notNullable();
    table.text('description');
    table.text('card_type').notNullable().defaultTo('project');

    table.text('frequency').notNullable();
    table.text('due_time').notNullable();
    table.text('time_zone').notNullable().defaultTo('UTC');
    table.smallint('weekday');
    table.smallint('day_of_month');

    table.text('status').notNullable().defaultTo('active');
    table.timestamp('next_due_at', true).notNullable();
    table.timestamp('last_occurrence_at', true);
    table.bigInteger('last_card_id');
    table.timestamp('paused_at', true);
    table.timestamp('resumed_at', true);

    table.timestamp('created_at', true).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', true).notNullable().defaultTo(knex.fn.now());

    table.index('board_id');
    table.index('list_id');
    table.index('project_id');
  });

  await knex.raw(`
    ALTER TABLE recurring_card_rule
      ADD CONSTRAINT recurring_card_rule_frequency_check
      CHECK (frequency IN ('daily', 'weekly', 'monthly'))
  `);

  await knex.raw(`
    ALTER TABLE recurring_card_rule
      ADD CONSTRAINT recurring_card_rule_status_check
      CHECK (status IN ('active', 'paused'))
  `);

  await knex.raw(`
    ALTER TABLE recurring_card_rule
      ADD CONSTRAINT recurring_card_rule_weekday_check
      CHECK (weekday IS NULL OR (weekday BETWEEN 1 AND 7))
  `);

  await knex.raw(`
    ALTER TABLE recurring_card_rule
      ADD CONSTRAINT recurring_card_rule_day_of_month_check
      CHECK (day_of_month IS NULL OR (day_of_month BETWEEN 1 AND 31))
  `);

  await knex.raw(`
    CREATE INDEX recurring_card_rule_due_scheduler_index
      ON recurring_card_rule (next_due_at, id)
      WHERE status = 'active'
  `);

  await knex.schema.createTable('recurring_card_generation', (table) => {
    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));
    table.bigInteger('rule_id').notNullable();
    table.text('occurrence_key').notNullable();
    table.timestamp('scheduled_at', true).notNullable();
    table.text('status').notNullable().defaultTo('pending');
    table.bigInteger('card_id');
    table.integer('attempts').notNullable().defaultTo(0);
    table.text('last_error');
    table.jsonb('rule_snapshot').notNullable();

    table.timestamp('created_at', true).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', true).notNullable().defaultTo(knex.fn.now());

    table.unique(['rule_id', 'occurrence_key'], 'recurring_card_generation_occurrence_unique');
    table.index('rule_id');
    table.index('card_id');
  });

  await knex.raw(`
    ALTER TABLE recurring_card_generation
      ADD CONSTRAINT recurring_card_generation_status_check
      CHECK (status IN ('pending', 'succeeded', 'failed'))
  `);

  await knex.raw(`
    CREATE INDEX recurring_card_generation_pending_index
      ON recurring_card_generation (scheduled_at, id)
      WHERE status = 'pending'
  `);

  await knex.schema.alterTable('card', (table) => {
    table.bigInteger('recurring_rule_id');
    table.text('recurring_occurrence_key');
    table.index('recurring_rule_id');
  });

  // This is the final database-level guard that a given schedule occurrence can
  // produce at most one card, even across restarts, overlapping ticks, or workers.
  await knex.raw(`
    CREATE UNIQUE INDEX card_recurring_occurrence_unique
      ON card (recurring_rule_id, recurring_occurrence_key)
      WHERE recurring_occurrence_key IS NOT NULL
  `);
};

module.exports.down = async (knex) => {
  await knex.raw('DROP INDEX IF EXISTS card_recurring_occurrence_unique');

  await knex.schema.alterTable('card', (table) => {
    table.dropIndex('recurring_rule_id');
    table.dropColumn('recurring_occurrence_key');
    table.dropColumn('recurring_rule_id');
  });

  await knex.schema.dropTableIfExists('recurring_card_generation');
  await knex.schema.dropTableIfExists('recurring_card_rule');
};
