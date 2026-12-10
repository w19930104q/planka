/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const assert = require('assert');
const { test } = require('node:test');

const { RecurringCardEngine } = require('../../utils/recurring-cards/engine');
const { MemoryRecurringCardRepository } = require('../../utils/recurring-cards/memory-repository');
const {
  FREQUENCIES,
  getInitialOccurrence,
  getFollowingOccurrence,
  getNextOccurrence,
} = require('../../utils/recurring-cards/schedule');

const DUE_AT = new Date('2026-12-10T01:00:00.000Z'); // 09:00 in Asia/Shanghai
const SILENT_LOGGER = { error() {}, info() {}, warn() {} };

const makeRule = (id, overrides = {}) => ({
  id,
  boardId: 'board-1',
  listId: 'list-1',
  projectId: 'project-1',
  creatorUserId: 'user-1',
  name: `巡检卡 ${id}`,
  description: '按周期生成的巡检卡',
  cardType: 'project',
  frequency: FREQUENCIES.DAILY,
  dueTime: '09:00',
  timeZone: 'Asia/Shanghai',
  status: 'active',
  nextDueAt: DUE_AT.toISOString(),
  createdAt: DUE_AT.toISOString(),
  updatedAt: DUE_AT.toISOString(),
  ...overrides,
});

const createCardSink = () => {
  const cards = [];
  const keys = new Set();
  const calls = [];

  const createCard = ({ rule, occurrence }) => {
    const key = `${rule.id}::${occurrence.key}`;
    calls.push(key);

    if (keys.has(key)) {
      return cards.find((card) => card.occurrenceKey === occurrence.key && card.ruleId === rule.id);
    }

    keys.add(key);
    const card = {
      id: `card-${cards.length + 1}`,
      ruleId: rule.id,
      occurrenceKey: occurrence.key,
      name: rule.name,
      dueDate: occurrence.scheduledAt,
    };
    cards.push(card);
    return card;
  };

  return { cards, calls, createCard };
};

const createEngine = (repository, sink, options = {}) =>
  new RecurringCardEngine({
    repository,
    createCard: sink.createCard,
    batchSize: 10,
    logger: SILENT_LOGGER,
    ...options,
  });

test('computes daily, weekly, and monthly occurrences in the configured time zone', () => {
  const daily = getInitialOccurrence(makeRule('daily'), new Date('2026-12-10T00:00:00Z'));
  assert.equal(daily.toISOString(), '2026-12-10T01:00:00.000Z');

  const weekly = getInitialOccurrence(
    makeRule('weekly', { frequency: FREQUENCIES.WEEKLY, weekday: 1 }),
    new Date('2026-12-14T00:00:00Z'),
  );
  assert.equal(weekly.toISOString(), '2026-12-14T01:00:00.000Z');

  const monthly = getInitialOccurrence(
    makeRule('monthly', { frequency: FREQUENCIES.MONTHLY, dayOfMonth: 31 }),
    new Date('2027-01-31T01:00:00Z'),
  );
  assert.equal(monthly.toISOString(), '2027-01-31T01:00:00.000Z');

  const shortMonth = getFollowingOccurrence(
    makeRule('monthly', { frequency: FREQUENCIES.MONTHLY, dayOfMonth: 31 }),
    new Date('2027-01-31T01:00:00Z'),
  );
  assert.equal(shortMonth.toISOString(), '2027-02-28T01:00:00.000Z');

  assert.throws(
    () => getNextOccurrence(makeRule('invalid', { dueTime: '24:00' }), DUE_AT),
    /HH:mm/,
  );
});

test('generates 100 simultaneous due cards once each and stays bounded by batches', async () => {
  const rules = Array.from({ length: 100 }, (_, index) => makeRule(`rule-${index + 1}`));
  const repository = new MemoryRecurringCardRepository({ rules });
  const sink = createCardSink();
  const engine = createEngine(repository, sink);

  const stats = await engine.runOnce({ now: DUE_AT });

  assert.equal(stats.cardsCreated, 100);
  assert.equal(stats.failures, 0);
  assert.equal(sink.cards.length, 100);
  assert.equal(new Set(sink.cards.map((card) => `${card.ruleId}:${card.occurrenceKey}`)).size, 100);
  assert.equal(sink.calls.length, 100);

  const storedRules = [...repository.rules.values()];
  assert.ok(storedRules.every((rule) => rule.nextDueAt === '2026-12-11T01:00:00.000Z'));
  assert.ok(
    [...repository.generations.values()].every((generation) => generation.status === 'succeeded'),
  );

  const secondRun = await engine.runOnce({ now: DUE_AT });
  assert.equal(secondRun.cardsCreated, 0);
  assert.equal(sink.cards.length, 100);
});

test('continues from persisted state after a restart without duplicating cards', async () => {
  const rules = [
    makeRule('rule-a'),
    makeRule('rule-b', { id: 'rule-b', nextDueAt: '2026-12-10T01:00:00.000Z' }),
  ];
  const repository = new MemoryRecurringCardRepository({ rules });
  const sink = createCardSink();

  await createEngine(repository, sink).runOnce({ now: DUE_AT });
  assert.equal(sink.cards.length, 2);

  const restartedRepository = MemoryRecurringCardRepository.fromJSON(repository.toJSON());
  const restartedEngine = createEngine(restartedRepository, sink);
  const restartStats = await restartedEngine.runOnce({ now: DUE_AT });

  assert.equal(restartStats.cardsCreated, 0);
  assert.equal(sink.cards.length, 2);
});

test('recovers a claimed but uncreated generation after restart exactly once', async () => {
  const repository = new MemoryRecurringCardRepository({ rules: [makeRule('crash-rule')] });
  const claim = await repository.claimDueOccurrence({
    rule: repository.getRule('crash-rule'),
    now: DUE_AT.toISOString(),
  });

  assert.equal(claim.status, 'claimed');
  assert.equal(repository.getRule('crash-rule').nextDueAt, '2026-12-11T01:00:00.000Z');

  const restartedRepository = MemoryRecurringCardRepository.fromJSON(repository.toJSON());
  const sink = createCardSink();
  const engine = createEngine(restartedRepository, sink);

  const stats = await engine.runOnce({ now: DUE_AT });
  assert.equal(stats.pendingRecovered, 1);
  assert.equal(stats.cardsCreated, 1);
  assert.equal(sink.cards.length, 1);
  assert.equal(
    restartedRepository.generations.get(`crash-rule:${claim.occurrence.key}`).status,
    'succeeded',
  );

  const secondRun = await engine.runOnce({ now: DUE_AT });
  assert.equal(secondRun.cardsCreated, 0);
  assert.equal(sink.calls.length, 1);
});

test('retries a failed generation and uses the unique occurrence key on retry', async () => {
  const repository = new MemoryRecurringCardRepository({ rules: [makeRule('retry-rule')] });
  const successfulSink = createCardSink();
  let attempts = 0;
  const flakyCreateCard = (params) => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error('temporary database failure');
    }
    return successfulSink.createCard(params);
  };

  const firstEngine = createEngine(repository, { createCard: flakyCreateCard });
  const firstStats = await firstEngine.runOnce({ now: DUE_AT });
  assert.equal(firstStats.failures, 1);
  assert.equal(successfulSink.cards.length, 0);

  const retryEngine = createEngine(repository, successfulSink);
  const retryStats = await retryEngine.runOnce({ now: DUE_AT });
  assert.equal(retryStats.cardsCreated, 1);
  assert.equal(successfulSink.cards.length, 1);

  const finalRun = await retryEngine.runOnce({ now: DUE_AT });
  assert.equal(finalRun.cardsCreated, 0);
  assert.equal(successfulSink.cards.length, 1);
});

test('pause suppresses occurrences and resume skips the interval while paused', async () => {
  const repository = new MemoryRecurringCardRepository({ rules: [makeRule('pause-rule')] });
  const sink = createCardSink();
  const engine = createEngine(repository, sink);

  repository.updateRule('pause-rule', {
    status: 'paused',
    pausedAt: DUE_AT.toISOString(),
  });

  const pausedStats = await engine.runOnce({ now: DUE_AT });
  assert.equal(pausedStats.cardsCreated, 0);
  assert.equal(sink.cards.length, 0);

  const resumedAt = new Date('2026-12-10T02:00:00.000Z'); // 10:00 Shanghai
  const resumedRule = repository.getRule('pause-rule');
  const nextDueAt = getNextOccurrence(resumedRule, resumedAt, { inclusive: false });
  repository.updateRule('pause-rule', {
    status: 'active',
    resumedAt: resumedAt.toISOString(),
    nextDueAt: nextDueAt.toISOString(),
  });

  const beforeNextDue = await engine.runOnce({ now: resumedAt });
  assert.equal(beforeNextDue.cardsCreated, 0);

  const nextDue = new Date(repository.getRule('pause-rule').nextDueAt);
  const dueStats = await engine.runOnce({ now: nextDue });
  assert.equal(dueStats.cardsCreated, 1);
  assert.equal(sink.cards.length, 1);
  assert.equal(sink.cards[0].dueDate, '2026-12-11T01:00:00.000Z');
});

test('concurrent engine runs claim each occurrence only once', async () => {
  const repository = new MemoryRecurringCardRepository({ rules: [makeRule('concurrent-rule')] });
  const sink = createCardSink();
  const engine1 = createEngine(repository, sink, { batchSize: 1 });
  const engine2 = createEngine(repository, sink, { batchSize: 1 });

  const [stats1, stats2] = await Promise.all([
    engine1.runOnce({ now: DUE_AT }),
    engine2.runOnce({ now: DUE_AT }),
  ]);

  assert.equal(sink.cards.length, 1);
  assert.equal(stats1.cardsCreated + stats2.cardsCreated, 1);
});
