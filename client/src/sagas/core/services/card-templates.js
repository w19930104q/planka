/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { call, put, select } from 'redux-saga/effects';

import request from '../request';
import selectors from '../../../selectors';
import actions from '../../../actions';
import api from '../../../api';
import { createLocalId } from '../../../utils/local-id';
import Config from '../../../constants/Config';

export function* createCardTemplate(boardId, data) {
  const localId = yield call(createLocalId);
  const templates = yield select(selectors.selectCardTemplatesForCurrentBoard);
  const position = (templates.length + 1) * Config.POSITION_GAP;

  yield put(
    actions.createCardTemplate({
      ...data,
      boardId,
      position,
      id: localId,
      labels: data.labels || [],
      customFields: data.customFields || [],
    }),
  );

  let cardTemplate;
  try {
    ({ item: cardTemplate } = yield call(request, api.createCardTemplate, boardId, {
      ...data,
      position,
    }));
  } catch (error) {
    yield put(actions.createCardTemplate.failure(localId, error));
    return;
  }

  yield put(actions.createCardTemplate.success(localId, cardTemplate));
}

export function* createCardTemplateInCurrentBoard(data) {
  const { boardId } = yield select(selectors.selectPath);

  yield call(createCardTemplate, boardId, data);
}

export function* createCardTemplateFromCard(cardId, data) {
  const { boardId } = yield select(selectors.selectCardById, cardId);

  yield call(createCardTemplate, boardId, {
    ...data,
    cardId,
  });
}

export function* handleCardTemplateCreate(cardTemplate) {
  yield put(actions.handleCardTemplateCreate(cardTemplate));
}

export function* updateCardTemplate(id, data) {
  yield put(actions.updateCardTemplate(id, data));

  let cardTemplate;
  try {
    ({ item: cardTemplate } = yield call(request, api.updateCardTemplate, id, data));
  } catch (error) {
    yield put(actions.updateCardTemplate.failure(id, error));
    return;
  }

  yield put(actions.updateCardTemplate.success(cardTemplate));
}

export function* handleCardTemplateUpdate(cardTemplate) {
  yield put(actions.handleCardTemplateUpdate(cardTemplate));
}

export function* deleteCardTemplate(id) {
  yield put(actions.deleteCardTemplate(id));

  let cardTemplate;
  try {
    ({ item: cardTemplate } = yield call(request, api.deleteCardTemplate, id));
  } catch (error) {
    yield put(actions.deleteCardTemplate.failure(id, error));
    return;
  }

  yield put(actions.deleteCardTemplate.success(cardTemplate));
}

export function* handleCardTemplateDelete(cardTemplate) {
  yield put(actions.handleCardTemplateDelete(cardTemplate));
}

export default {
  createCardTemplate,
  createCardTemplateInCurrentBoard,
  createCardTemplateFromCard,
  handleCardTemplateCreate,
  updateCardTemplate,
  handleCardTemplateUpdate,
  deleteCardTemplate,
  handleCardTemplateDelete,
};
