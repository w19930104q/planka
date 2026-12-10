/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const template = await CardTemplate.qm.deleteOne(inputs.record.id);

    if (template) {
      sails.sockets.broadcast(
        `board:${template.boardId}`,
        'cardTemplateDelete',
        {
          item: template,
        },
        inputs.request,
      );
    }

    return template;
  },
};
