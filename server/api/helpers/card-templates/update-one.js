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
    values: {
      type: 'json',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const template = await CardTemplate.qm.updateOne(inputs.record.id, inputs.values);

    if (template) {
      sails.sockets.broadcast(
        `board:${template.boardId}`,
        'cardTemplateUpdate',
        {
          item: template,
        },
        inputs.request,
      );
    }

    return template;
  },
};
