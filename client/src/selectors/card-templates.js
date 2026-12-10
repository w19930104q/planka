/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { selectPath } from './router';

export const selectCardTemplatesForCurrentBoard = createSelector(
  orm,
  (state) => selectPath(state).boardId,
  ({ Board }, boardId) => {
    const boardModel = Board.withId(boardId);

    if (!boardModel) {
      return [];
    }

    return boardModel.cardTemplates
      .orderBy(['position', 'id.length', 'id'])
      .toModelArray()
      .map((cardTemplateModel) => cardTemplateModel.ref);
  },
);

export const makeSelectCardTemplateById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ CardTemplate }, id) => CardTemplate.withId(id)?.ref,
  );

export const selectCardTemplateById = makeSelectCardTemplateById();

export default {
  selectCardTemplatesForCurrentBoard,
  makeSelectCardTemplateById,
  selectCardTemplateById,
};
