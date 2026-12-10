/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { POSITION_GAP } = require('../../constants');

const SYSTEM_ACTOR = {
  id: null,
  name: '周期规则',
  email: null,
  role: 'admin',
};

const isUniqueViolation = (error) => {
  if (!error) {
    return false;
  }

  return (
    error.code === 'E_UNIQUE' ||
    error.code === '23505' ||
    error.constraint === 'card_recurring_occurrence_unique' ||
    (error.message && error.message.includes('card_recurring_occurrence_unique'))
  );
};

const resolveActor = async (rule) => {
  if (rule.creatorUserId) {
    const creator = await User.qm.getOneById(rule.creatorUserId);
    if (creator) {
      return creator;
    }
  }

  const admin = await User.findOne({ role: User.Roles.ADMIN }).sort('id ASC');
  return admin || SYSTEM_ACTOR;
};

const createPlankaGeneratedCard = async ({ rule, occurrence }) => {
  const path = await sails.helpers.lists.getPathToProjectById.with({
    id: rule.listId,
  });

  const [lastCard] = await Card.find({ listId: rule.listId }).sort('position DESC').limit(1);

  const nextPosition =
    lastCard && Number.isFinite(lastCard.position)
      ? lastCard.position + POSITION_GAP
      : POSITION_GAP;

  const creatorUser = await resolveActor(rule);
  const values = {
    type: rule.cardType || path.board.defaultCardType || Card.Types.PROJECT,
    position: nextPosition,
    name: rule.name,
    description: rule.description || null,
    dueDate: occurrence.scheduledAt,
    isDueCompleted: false,
    board: path.board,
    list: path.list,
    creatorUser,
    recurringRuleId: rule.id,
    recurringOccurrenceKey: occurrence.key,
  };

  try {
    return await sails.helpers.cards.createOne.with({
      project: path.project,
      values,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existingCard = await Card.findOne({
        recurringRuleId: rule.id,
        recurringOccurrenceKey: occurrence.key,
      });

      if (existingCard) {
        return existingCard;
      }
    }

    throw error;
  }
};

module.exports = {
  createPlankaGeneratedCard,
  isUniqueViolation,
};
