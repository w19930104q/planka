/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Form, Icon, Input, Menu } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';

import styles from './CardTemplatesStep.module.scss';

const CardTemplatesStep = React.memo(({ listId, onClose }) => {
  const templates = useSelector(selectors.selectCardTemplatesForCurrentBoard);
  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  const handleApply = useCallback(
    (cardTemplate) => {
      dispatch(
        entryActions.createCard(listId, {
          cardTemplateId: cardTemplate.id,
        }),
      );
      onClose();
    },
    [dispatch, listId, onClose],
  );

  const handleStartEdit = useCallback((cardTemplate) => {
    setEditingId(cardTemplate.id);
    setEditingName(cardTemplate.name);
  }, []);

  const handleSaveEdit = useCallback(() => {
    const cleanName = editingName.trim();

    if (!cleanName) {
      return;
    }

    dispatch(
      entryActions.updateCardTemplate(editingId, {
        name: cleanName,
      }),
    );
    setEditingId(null);
  }, [dispatch, editingId, editingName]);

  const handleDelete = useCallback(
    (cardTemplateId) => {
      dispatch(entryActions.deleteCardTemplate(cardTemplateId));

      if (editingId === cardTemplateId) {
        setEditingId(null);
      }
    },
    [dispatch, editingId],
  );

  const handleRefreshFromCard = useCallback(
    (cardTemplate) => {
      dispatch(
        entryActions.updateCardTemplate(cardTemplate.id, {
          cardId: cardTemplate.sourceCardId,
        }),
      );
    },
    [dispatch],
  );

  return (
    <>
      <Popup.Header>{t('common.cardTemplates', { context: 'title' })}</Popup.Header>
      <Popup.Content>
        <Menu secondary vertical className={styles.menu}>
          {templates.length === 0 && (
            <div className={styles.empty}>{t('common.noCardTemplates')}</div>
          )}
          {templates.map((cardTemplate) => (
            <Menu.Item key={cardTemplate.id} className={styles.menuItem}>
              {editingId === cardTemplate.id ? (
                <Form onSubmit={handleSaveEdit} className={styles.editForm}>
                  <Input
                    fluid
                    value={editingName}
                    maxLength={128}
                    onChange={(event) => setEditingName(event.target.value)}
                  />
                  <Button type="submit" icon="check" positive size="mini" />
                  <Button
                    type="button"
                    icon="close"
                    size="mini"
                    onClick={() => setEditingId(null)}
                  />
                </Form>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.applyButton}
                    onClick={() => handleApply(cardTemplate)}
                  >
                    <Icon name="clone" className={styles.menuItemIcon} />
                    <span>{cardTemplate.name}</span>
                  </button>
                  <div className={styles.actions}>
                    <Button
                      icon="pencil"
                      size="mini"
                      onClick={() => handleStartEdit(cardTemplate)}
                    />
                    {cardTemplate.sourceCardId && (
                      <Button
                        icon="sync"
                        size="mini"
                        onClick={() => handleRefreshFromCard(cardTemplate)}
                      />
                    )}
                    <Button
                      icon="trash alternate outline"
                      size="mini"
                      negative
                      onClick={() => handleDelete(cardTemplate.id)}
                    />
                  </div>
                </>
              )}
            </Menu.Item>
          ))}
        </Menu>
      </Popup.Content>
    </>
  );
});

CardTemplatesStep.propTypes = {
  listId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default CardTemplatesStep;
