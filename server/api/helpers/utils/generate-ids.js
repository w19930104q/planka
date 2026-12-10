/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    total: {
      type: 'number',
      required: true,
    },
    db: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const query = sails.sendNativeQuery(
      'SELECT next_id() as id from generate_series(1, $1) ORDER BY id',
      [inputs.total],
    );

    const queryResult = inputs.db ? await query.usingConnection(inputs.db) : await query;

    return sails.helpers.utils.mapRecords(queryResult.rows);
  },
};
