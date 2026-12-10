/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports.up = async (knex) => {
  await knex.schema.createTable('card_template', (table) => {
    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('board_id').notNullable();
    table.bigInteger('source_card_id');

    table.specificType('position', 'double precision').notNullable();
    table.text('name').notNullable();
    table.text('type').notNullable();
    table.text('description');
    table.jsonb('labels').notNullable().defaultTo(JSON.stringify([]));
    table.jsonb('custom_fields').notNullable().defaultTo(JSON.stringify([]));

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    table.index('board_id');
    table.index('position');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.dropTable('card_template');
};
