/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const recurringCardRules = require('../../../utils/recurring-cards/planka-rules');

module.exports = {
  inputs: {},

  exits: {},

  async fn() {
    const item = await recurringCardRules.runDueRules();
    return {
      item,
    };
  },
};
