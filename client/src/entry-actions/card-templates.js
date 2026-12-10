/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

const createCardTemplateInCurrentBoard = (data) => ({
  type: EntryActionTypes.CARD_TEMPLATE_IN_CURRENT_BOARD_CREATE,
  payload: {
    data,
  },
});

const createCardTemplateFromCard = (cardId, data) => ({
  type: EntryActionTypes.CARD_TEMPLATE_FROM_CARD_CREATE,
  payload: {
    cardId,
    data,
  },
});

const handleCardTemplateCreate = (cardTemplate) => ({
  type: EntryActionTypes.CARD_TEMPLATE_CREATE_HANDLE,
  payload: {
    cardTemplate,
  },
});

const updateCardTemplate = (id, data) => ({
  type: EntryActionTypes.CARD_TEMPLATE_UPDATE,
  payload: {
    id,
    data,
  },
});

const handleCardTemplateUpdate = (cardTemplate) => ({
  type: EntryActionTypes.CARD_TEMPLATE_UPDATE_HANDLE,
  payload: {
    cardTemplate,
  },
});

const deleteCardTemplate = (id) => ({
  type: EntryActionTypes.CARD_TEMPLATE_DELETE,
  payload: {
    id,
  },
});

const handleCardTemplateDelete = (cardTemplate) => ({
  type: EntryActionTypes.CARD_TEMPLATE_DELETE_HANDLE,
  payload: {
    cardTemplate,
  },
});

export default {
  createCardTemplateInCurrentBoard,
  createCardTemplateFromCard,
  handleCardTemplateCreate,
  updateCardTemplate,
  handleCardTemplateUpdate,
  deleteCardTemplate,
  handleCardTemplateDelete,
};
