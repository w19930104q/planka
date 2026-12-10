/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import ActionTypes from '../constants/ActionTypes';

export default class extends BaseModel {
  static modelName = 'CardTemplate';

  static fields = {
    id: attr(),
    position: attr(),
    name: attr(),
    type: attr(),
    description: attr(),
    labels: attr({
      getDefault: () => [],
    }),
    customFields: attr({
      getDefault: () => [],
    }),
    sourceCardId: attr(),
    boardId: fk({
      to: 'Board',
      as: 'board',
      relatedName: 'cardTemplates',
    }),
  };

  static reducer({ type, payload }, CardTemplate) {
    switch (type) {
      case ActionTypes.CORE_INITIALIZE:
        if (payload.cardTemplates) {
          payload.cardTemplates.forEach((cardTemplate) => {
            CardTemplate.upsert(cardTemplate);
          });
        }

        break;
      case ActionTypes.SOCKET_RECONNECT_HANDLE:
        CardTemplate.all().delete();

        if (payload.cardTemplates) {
          payload.cardTemplates.forEach((cardTemplate) => {
            CardTemplate.upsert(cardTemplate);
          });
        }

        break;
      case ActionTypes.BOARD_FETCH__SUCCESS:
        payload.cardTemplates.forEach((cardTemplate) => {
          CardTemplate.upsert(cardTemplate);
        });

        break;
      case ActionTypes.CARD_TEMPLATE_CREATE:
      case ActionTypes.CARD_TEMPLATE_CREATE_HANDLE:
      case ActionTypes.CARD_TEMPLATE_UPDATE__SUCCESS:
      case ActionTypes.CARD_TEMPLATE_UPDATE_HANDLE:
        CardTemplate.upsert(payload.cardTemplate);

        break;
      case ActionTypes.CARD_TEMPLATE_CREATE__SUCCESS:
        CardTemplate.withId(payload.localId).delete();
        CardTemplate.upsert(payload.cardTemplate);

        break;
      case ActionTypes.CARD_TEMPLATE_CREATE__FAILURE:
        CardTemplate.withId(payload.localId).delete();

        break;
      case ActionTypes.CARD_TEMPLATE_UPDATE:
        CardTemplate.withId(payload.id).update(payload.data);

        break;
      case ActionTypes.CARD_TEMPLATE_DELETE:
        CardTemplate.withId(payload.id).delete();

        break;
      case ActionTypes.CARD_TEMPLATE_DELETE__SUCCESS:
      case ActionTypes.CARD_TEMPLATE_DELETE_HANDLE: {
        const cardTemplateModel = CardTemplate.withId(payload.cardTemplate.id);

        if (cardTemplateModel) {
          cardTemplateModel.delete();
        }

        break;
      }
      default:
    }
  }
}
