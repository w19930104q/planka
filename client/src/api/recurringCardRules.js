/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

export const getRecurringCardRules = (listId) =>
  socket.get(`/lists/${listId}/recurring-card-rules`).then((body) => body.items);

export const createRecurringCardRule = (listId, data) =>
  socket.post(`/lists/${listId}/recurring-card-rules`, data).then((body) => body.item);

export const pauseRecurringCardRule = (ruleId) =>
  socket.post(`/recurring-card-rules/${ruleId}/pause`).then((body) => body.item);

export const resumeRecurringCardRule = (ruleId) =>
  socket.post(`/recurring-card-rules/${ruleId}/resume`).then((body) => body.item);

export const deleteRecurringCardRule = (ruleId) =>
  socket.delete(`/recurring-card-rules/${ruleId}`).then((body) => body.item);
