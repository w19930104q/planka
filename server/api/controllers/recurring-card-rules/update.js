/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { idInput } = require('../../../utils/inputs');
const recurringCardRules = require('../../../utils/recurring-cards/planka-rules');
const { FREQUENCIES } = require('../../../utils/recurring-cards/schedule');

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    name: {
      type: 'string',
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
    },
    frequency: {
      type: 'string',
      isIn: Object.values(FREQUENCIES),
    },
    dueTime: {
      type: 'string',
      maxLength: 5,
    },
    timeZone: {
      type: 'string',
      maxLength: 64,
    },
    weekday: {
      type: 'number',
      min: 1,
      max: 7,
      allowNull: true,
    },
    dayOfMonth: {
      type: 'number',
      min: 1,
      max: 31,
      allowNull: true,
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
    const item = await recurringCardRules.updateRule({
      id: inputs.id,
      input: inputs,
      currentUser: this.req.currentUser,
    });

    return {
      item,
    };
  },
};
