/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { idInput } = require('../../../utils/inputs');
const recurringCardRules = require('../../../utils/recurring-cards/planka-rules');

module.exports = {
  inputs: {
    listId: {
      ...idInput,
      required: true,
    },
  },

  exits: {
    listNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const items = await recurringCardRules.listRulesForList(inputs.listId, this.req.currentUser);

    return {
      items,
    };
  },
};
