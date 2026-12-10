/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { idInput } = require('../../../utils/inputs');
const recurringCardRules = require('../../../utils/recurring-cards/planka-rules');

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
  },

  exits: {
    ruleNotFound: {
      responseType: 'notFound',
    },
    listNotFound: {
      responseType: 'notFound',
    },
    notEnoughRights: {
      responseType: 'forbidden',
    },
    invalidSchedule: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const item = await recurringCardRules.resumeRule({
      id: inputs.id,
      currentUser: this.req.currentUser,
    });

    return {
      item,
    };
  },
};
