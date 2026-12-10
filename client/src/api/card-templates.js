/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const createCardTemplate = (boardId, data, headers) =>
  socket.post(`/boards/${boardId}/card-templates`, data, headers);

const updateCardTemplate = (id, data, headers) =>
  socket.patch(`/card-templates/${id}`, data, headers);

const deleteCardTemplate = (id, headers) =>
  socket.delete(`/card-templates/${id}`, undefined, headers);

export default {
  createCardTemplate,
  updateCardTemplate,
  deleteCardTemplate,
};
