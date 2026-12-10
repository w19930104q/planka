/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { POSITION_GAP } = require('../../../constants');

module.exports = {
  inputs: {
    values: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { values } = inputs;
    const templates = await CardTemplate.qm.getByBoardId(values.board.id);

    const nextPosition = _.isUndefined(values.position)
      ? (templates.length + 1) * POSITION_GAP
      : values.position;

    const { position } = sails.helpers.utils.insertToPositionables(nextPosition, templates);

    const template = await CardTemplate.qm.createOne({
      ...values,
      position,
      boardId: values.board.id,
    });

    sails.sockets.broadcast(
      `board:${template.boardId}`,
      'cardTemplateCreate',
      {
        item: template,
      },
      inputs.request,
    );

    return template;
  },
};
