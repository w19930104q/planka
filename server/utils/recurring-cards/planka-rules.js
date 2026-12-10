/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { RecurringCardEngine } = require('./engine');
const { createPlankaRecurringCardRepository } = require('./planka-repository');
const { createPlankaGeneratedCard } = require('./create-generated-card');
const {
  STATUSES,
  normalizeSchedule,
  getInitialOccurrence,
  getNextOccurrence,
} = require('./schedule');

const RULE_NOT_FOUND = { ruleNotFound: 'Recurring card rule not found' };
const LIST_NOT_FOUND = { listNotFound: 'List not found' };
const NOT_ENOUGH_RIGHTS = { notEnoughRights: 'Not enough rights' };
const INVALID_SCHEDULE = { invalidSchedule: 'Invalid recurring schedule' };

let scheduler = null;

const getScheduler = () => {
  if (!scheduler) {
    scheduler = new RecurringCardEngine({
      repository: createPlankaRecurringCardRepository(),
      createCard: createPlankaGeneratedCard,
      batchSize: Number(process.env.RECURRING_CARDS_BATCH_SIZE) || 25,
      logger: sails.log,
    });
  }

  return scheduler;
};

const runDueRules = () => getScheduler().runOnce();

const presentRule = (rule) => {
  if (!rule) {
    return null;
  }

  return {
    ...rule,
    id: String(rule.id),
    boardId: String(rule.boardId),
    listId: String(rule.listId),
    projectId: String(rule.projectId),
    creatorUserId: rule.creatorUserId === null ? null : String(rule.creatorUserId),
    weekday: rule.weekday === null || rule.weekday === undefined ? null : Number(rule.weekday),
    dayOfMonth:
      rule.dayOfMonth === null || rule.dayOfMonth === undefined ? null : Number(rule.dayOfMonth),
    nextDueAt: rule.nextDueAt ? new Date(rule.nextDueAt).toISOString() : null,
    lastOccurrenceAt: rule.lastOccurrenceAt ? new Date(rule.lastOccurrenceAt).toISOString() : null,
    pausedAt: rule.pausedAt ? new Date(rule.pausedAt).toISOString() : null,
    resumedAt: rule.resumedAt ? new Date(rule.resumedAt).toISOString() : null,
    createdAt: rule.createdAt ? new Date(rule.createdAt).toISOString() : null,
    updatedAt: rule.updatedAt ? new Date(rule.updatedAt).toISOString() : null,
  };
};

const authorizeList = async (currentUser, listId, { editor = false } = {}) => {
  let path;

  try {
    path = await sails.helpers.lists.getPathToProjectById.with({ id: listId });
  } catch {
    throw LIST_NOT_FOUND; // eslint-disable-line no-throw-literal
  }

  const boardMembership = await BoardMembership.qm.getOneByBoardIdAndUserId(
    path.board.id,
    currentUser.id,
  );

  if (!boardMembership) {
    throw LIST_NOT_FOUND; // eslint-disable-line no-throw-literal
  }

  if (editor && boardMembership.role !== BoardMembership.Roles.EDITOR) {
    throw NOT_ENOUGH_RIGHTS; // eslint-disable-line no-throw-literal
  }

  return path;
};

const authorizeRule = async (currentUser, id, { editor = false } = {}) => {
  const rule = await RecurringCardRule.qm.getOneById(id);

  if (!rule) {
    throw RULE_NOT_FOUND; // eslint-disable-line no-throw-literal
  }

  const path = await authorizeList(currentUser, rule.listId, { editor });
  return { rule, path };
};

const normalizeRuleInput = (input) => {
  try {
    return normalizeSchedule({
      frequency: input.frequency,
      dueTime: input.dueTime,
      timeZone: input.timeZone,
      weekday: input.weekday ?? null,
      dayOfMonth: input.dayOfMonth ?? null,
    });
  } catch {
    throw INVALID_SCHEDULE; // eslint-disable-line no-throw-literal
  }
};

const createRule = async ({ input, currentUser, path }) => {
  const schedule = normalizeRuleInput(input);
  const anchor = input.startAt ? new Date(input.startAt) : new Date();

  if (Number.isNaN(anchor.getTime())) {
    throw INVALID_SCHEDULE; // eslint-disable-line no-throw-literal
  }

  const nextDueAt = getInitialOccurrence(
    { ...schedule, startAt: input.startAt },
    anchor,
  ).toISOString();

  const rule = await RecurringCardRule.qm.createOne({
    boardId: path.board.id,
    listId: path.list.id,
    projectId: path.project.id,
    creatorUserId: currentUser.id,
    name: input.name,
    description: input.description ?? null,
    cardType: input.cardType || path.board.defaultCardType || Card.Types.PROJECT,
    frequency: schedule.frequency,
    dueTime: schedule.dueTime,
    timeZone: schedule.timeZone,
    weekday: schedule.weekday ?? null,
    dayOfMonth: schedule.dayOfMonth ?? null,
    status: STATUSES.ACTIVE,
    nextDueAt,
  });

  return presentRule(rule);
};

const listRulesForList = async (listId, currentUser) => {
  await authorizeList(currentUser, listId);
  const rules = await RecurringCardRule.qm.getByListId(listId);
  return rules.map(presentRule);
};

const showRule = async ({ id, currentUser }) => {
  const { rule } = await authorizeRule(currentUser, id);
  return presentRule(rule);
};

const updateRule = async ({ id, input, currentUser }) => {
  const { rule } = await authorizeRule(currentUser, id, { editor: true });
  const values = {};

  if (input.name !== undefined) {
    values.name = input.name;
  }
  if (input.description !== undefined) {
    values.description = input.description;
  }
  if (input.cardType !== undefined) {
    values.cardType = input.cardType;
  }

  const scheduleFields = ['frequency', 'dueTime', 'timeZone', 'weekday', 'dayOfMonth'];
  const hasScheduleChange = scheduleFields.some((field) => input[field] !== undefined);

  if (hasScheduleChange) {
    const schedule = normalizeRuleInput({
      frequency: input.frequency ?? rule.frequency,
      dueTime: input.dueTime ?? rule.dueTime,
      timeZone: input.timeZone ?? rule.timeZone,
      weekday: input.weekday ?? rule.weekday,
      dayOfMonth: input.dayOfMonth ?? rule.dayOfMonth,
    });

    Object.assign(values, {
      frequency: schedule.frequency,
      dueTime: schedule.dueTime,
      timeZone: schedule.timeZone,
      weekday: schedule.weekday ?? null,
      dayOfMonth: schedule.dayOfMonth ?? null,
      nextDueAt: getNextOccurrence(schedule, new Date(), { inclusive: false }).toISOString(),
    });
  }

  if (Object.keys(values).length === 0) {
    return presentRule(rule);
  }

  const updatedRule = await RecurringCardRule.qm.updateOne({ id: rule.id }, values);
  return presentRule(updatedRule || rule);
};

const pauseRule = async ({ id, currentUser }) => {
  const { rule } = await authorizeRule(currentUser, id, { editor: true });

  if (rule.status === STATUSES.PAUSED) {
    return presentRule(rule);
  }

  const updatedRule = await RecurringCardRule.qm.updateOne(
    { id: rule.id },
    {
      status: STATUSES.PAUSED,
      pausedAt: new Date().toISOString(),
    },
  );

  return presentRule(updatedRule || rule);
};

const resumeRule = async ({ id, currentUser }) => {
  const { rule } = await authorizeRule(currentUser, id, { editor: true });

  if (rule.status === STATUSES.ACTIVE) {
    return presentRule(rule);
  }

  const schedule = normalizeSchedule(rule);
  const nextDueAt = getNextOccurrence(schedule, new Date(), { inclusive: false }).toISOString();
  const updatedRule = await RecurringCardRule.qm.updateOne(
    { id: rule.id },
    {
      status: STATUSES.ACTIVE,
      pausedAt: null,
      resumedAt: new Date().toISOString(),
      nextDueAt,
    },
  );

  return presentRule(updatedRule || { ...rule, status: STATUSES.ACTIVE, nextDueAt });
};

const deleteRule = async ({ id, currentUser }) => {
  const { rule } = await authorizeRule(currentUser, id, { editor: true });

  await RecurringCardGeneration.destroy({
    ruleId: rule.id,
    status: RecurringCardGeneration.Statuses.PENDING,
  }).fetch();

  await RecurringCardRule.qm.deleteOne({ id: rule.id });
  return presentRule(rule);
};

module.exports = {
  runDueRules,
  authorizeList,
  createRule,
  listRulesForList,
  showRule,
  updateRule,
  pauseRule,
  resumeRule,
  deleteRule,
  presentRule,
};
