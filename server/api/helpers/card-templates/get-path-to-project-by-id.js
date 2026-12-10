/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    id: {
      type: 'string',
      required: true,
    },
  },

  exits: {
    pathNotFound: {},
  },

  async fn(inputs) {
    const cardTemplate = await CardTemplate.qm.getOneById(inputs.id);

    if (!cardTemplate) {
      throw 'pathNotFound';
    }

    const pathToProject = await sails.helpers.boards
      .getPathToProjectById(cardTemplate.boardId)
      .intercept('pathNotFound', (nodes) => ({
        pathNotFound: {
          cardTemplate,
          ...nodes,
        },
      }));

    return {
      cardTemplate,
      ...pathToProject,
    };
  },
};
