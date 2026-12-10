/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

const createCardTemplate = (cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_CREATE,
  payload: {
    cardTemplate,
  },
});

createCardTemplate.success = (localId, cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_CREATE__SUCCESS,
  payload: {
    localId,
    cardTemplate,
  },
});

createCardTemplate.failure = (localId, error) => ({
  type: ActionTypes.CARD_TEMPLATE_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handleCardTemplateCreate = (cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_CREATE_HANDLE,
  payload: {
    cardTemplate,
  },
});

const updateCardTemplate = (id, data) => ({
  type: ActionTypes.CARD_TEMPLATE_UPDATE,
  payload: {
    id,
    data,
  },
});

updateCardTemplate.success = (cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_UPDATE__SUCCESS,
  payload: {
    cardTemplate,
  },
});

updateCardTemplate.failure = (id, error) => ({
  type: ActionTypes.CARD_TEMPLATE_UPDATE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handleCardTemplateUpdate = (cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_UPDATE_HANDLE,
  payload: {
    cardTemplate,
  },
});

const deleteCardTemplate = (id) => ({
  type: ActionTypes.CARD_TEMPLATE_DELETE,
  payload: {
    id,
  },
});

deleteCardTemplate.success = (cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_DELETE__SUCCESS,
  payload: {
    cardTemplate,
  },
});

deleteCardTemplate.failure = (id, error) => ({
  type: ActionTypes.CARD_TEMPLATE_DELETE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handleCardTemplateDelete = (cardTemplate) => ({
  type: ActionTypes.CARD_TEMPLATE_DELETE_HANDLE,
  payload: {
    cardTemplate,
  },
});

export default {
  createCardTemplate,
  handleCardTemplateCreate,
  updateCardTemplate,
  handleCardTemplateUpdate,
  deleteCardTemplate,
  handleCardTemplateDelete,
};
