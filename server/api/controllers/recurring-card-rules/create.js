/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { idInput } = require('../../../utils/inputs');
const { isDueDate } = require('../../../utils/validators');
const recurringCardRules = require('../../../utils/recurring-cards/planka-rules');
const { FREQUENCIES } = require('../../../utils/recurring-cards/schedule');

module.exports = {
  inputs: {
    listId: {
      ...idInput,
      required: true,
    },
    name: {
      type: 'string',
      maxLength: 1024,
      required: true,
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
      required: true,
    },
    dueTime: {
      type: 'string',
      maxLength: 5,
      required: true,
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
    startAt: {
      type: 'string',
      custom: isDueDate,
      allowNull: true,
    },
  },

  exits: {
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
    const path = await recurringCardRules.authorizeList(this.req.currentUser, inputs.listId, {
      editor: true,
    });

    const item = await recurringCardRules.createRule({
      input: inputs,
      currentUser: this.req.currentUser,
      path,
    });

    return {
      item,
    };
  },
};
