/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const assert = require('assert');

const { RecurringCardEngine } = require('../../utils/recurring-cards/engine');
const { MemoryRecurringCardRepository } = require('../../utils/recurring-cards/memory-repository');

const DUE_AT = new Date('2026-12-10T01:00:00.000Z');

const makeRule = (id) => ({
  id,
  boardId: 'board',
  listId: 'list',
  projectId: 'project',
  creatorUserId: 'user',
  name: `巡检 ${id}`,
  frequency: 'daily',
  dueTime: '09:00',
  timeZone: 'Asia/Shanghai',
  status: 'active',
  nextDueAt: DUE_AT.toISOString(),
});

const makeSink = () => {
  const cards = [];
  const keys = new Set();

  return {
    cards,
    createCard({ rule, occurrence }) {
      const key = `${rule.id}:${occurrence.key}`;
      if (keys.has(key)) {
        return cards.find((card) => card.key === key);
      }

      keys.add(key);
      const card = { id: `card-${cards.length + 1}`, key, ruleId: rule.id };
      cards.push(card);
      return card;
    },
  };
};

describe('Recurring card scheduler', () => {
  it('creates 100 simultaneous due cards exactly once', async () => {
    const repository = new MemoryRecurringCardRepository({
      rules: Array.from({ length: 100 }, (_, index) => makeRule(`rule-${index + 1}`)),
    });
    const sink = makeSink();
    const engine = new RecurringCardEngine({
      repository,
      createCard: sink.createCard,
      batchSize: 10,
      logger: { error() {}, info() {}, warn() {} },
    });

    const stats = await engine.runOnce({ now: DUE_AT });

    assert.strictEqual(stats.cardsCreated, 100);
    assert.strictEqual(sink.cards.length, 100);
    assert.strictEqual(new Set(sink.cards.map((card) => card.key)).size, 100);

    const repeatStats = await engine.runOnce({ now: DUE_AT });
    assert.strictEqual(repeatStats.cardsCreated, 0);
    assert.strictEqual(sink.cards.length, 100);
  });

  it('does not generate cards while a rule is paused', async () => {
    const repository = new MemoryRecurringCardRepository({ rules: [makeRule('paused')] });
    const sink = makeSink();
    const engine = new RecurringCardEngine({
      repository,
      createCard: sink.createCard,
      logger: { error() {}, info() {}, warn() {} },
    });

    repository.updateRule('paused', { status: 'paused' });
    const stats = await engine.runOnce({ now: DUE_AT });

    assert.strictEqual(stats.cardsCreated, 0);
    assert.strictEqual(sink.cards.length, 0);
  });

  it('recovers a claimed occurrence after a restart', async () => {
    const repository = new MemoryRecurringCardRepository({ rules: [makeRule('restart')] });
    const claim = await repository.claimDueOccurrence({
      rule: repository.getRule('restart'),
      now: DUE_AT.toISOString(),
    });

    assert.strictEqual(claim.status, 'claimed');

    const restartedRepository = MemoryRecurringCardRepository.fromJSON(repository.toJSON());
    const sink = makeSink();
    const engine = new RecurringCardEngine({
      repository: restartedRepository,
      createCard: sink.createCard,
      logger: { error() {}, info() {}, warn() {} },
    });

    const stats = await engine.runOnce({ now: DUE_AT });
    assert.strictEqual(stats.pendingRecovered, 1);
    assert.strictEqual(stats.cardsCreated, 1);
    assert.strictEqual(sink.cards.length, 1);
  });
});
