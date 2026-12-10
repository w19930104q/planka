/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* cardTemplatesWatchers() {
  yield all([
    takeEvery(EntryActionTypes.CARD_TEMPLATE_IN_CURRENT_BOARD_CREATE, ({ payload: { data } }) =>
      services.createCardTemplateInCurrentBoard(data),
    ),
    takeEvery(EntryActionTypes.CARD_TEMPLATE_FROM_CARD_CREATE, ({ payload: { cardId, data } }) =>
      services.createCardTemplateFromCard(cardId, data),
    ),
    takeEvery(EntryActionTypes.CARD_TEMPLATE_CREATE_HANDLE, ({ payload: { cardTemplate } }) =>
      services.handleCardTemplateCreate(cardTemplate),
    ),
    takeEvery(EntryActionTypes.CARD_TEMPLATE_UPDATE, ({ payload: { id, data } }) =>
      services.updateCardTemplate(id, data),
    ),
    takeEvery(EntryActionTypes.CARD_TEMPLATE_UPDATE_HANDLE, ({ payload: { cardTemplate } }) =>
      services.handleCardTemplateUpdate(cardTemplate),
    ),
    takeEvery(EntryActionTypes.CARD_TEMPLATE_DELETE, ({ payload: { id } }) =>
      services.deleteCardTemplate(id),
    ),
    takeEvery(EntryActionTypes.CARD_TEMPLATE_DELETE_HANDLE, ({ payload: { cardTemplate } }) =>
      services.handleCardTemplateDelete(cardTemplate),
    ),
  ]);
}
