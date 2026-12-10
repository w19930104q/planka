#!/usr/bin/env node

/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const assert = require('assert');

const { RecurringCardEngine } = require('../utils/recurring-cards/engine');
const { MemoryRecurringCardRepository } = require('../utils/recurring-cards/memory-repository');
const { FREQUENCIES } = require('../utils/recurring-cards/schedule');

const RULE_COUNT = Number(process.env.RECURRING_CARD_MEMORY_COUNT || 100);
const MEMORY_LIMIT_BYTES = 128 * 1024 * 1024;
const DUE_AT = new Date('2026-12-10T01:00:00.000Z');

const formatMiB = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MiB`;

const run = async () => {
  if (typeof global.gc === 'function') {
    global.gc();
  }

  const rules = Array.from({ length: RULE_COUNT }, (_, index) => ({
    id: `memory-rule-${index + 1}`,
    boardId: 'memory-board',
    listId: 'memory-list',
    projectId: 'memory-project',
    creatorUserId: 'memory-user',
    name: `机房周巡检 ${index + 1}`,
    description: '检查设备、消防、供电和环境记录；这是用于内存校验的固定模板内容。'.repeat(4),
    cardType: 'project',
    frequency: FREQUENCIES.DAILY,
    dueTime: '09:00',
    timeZone: 'Asia/Shanghai',
    status: 'active',
    nextDueAt: DUE_AT.toISOString(),
    createdAt: DUE_AT.toISOString(),
    updatedAt: DUE_AT.toISOString(),
  }));

  const repository = new MemoryRecurringCardRepository({ rules });
  const cardsByIdKey = new Map();
  let factoryCalls = 0;

  const createCard = ({ rule, occurrence }) => {
    factoryCalls += 1;
    const key = `${rule.id}:${occurrence.key}`;

    if (cardsByIdKey.has(key)) {
      return cardsByIdKey.get(key);
    }

    const card = {
      id: `memory-card-${cardsByIdKey.size + 1}`,
      recurringRuleId: rule.id,
      recurringOccurrenceKey: occurrence.key,
      boardId: rule.boardId,
      listId: rule.listId,
      creatorUserId: rule.creatorUserId,
      type: rule.cardType,
      name: rule.name,
      description: rule.description,
      dueDate: occurrence.scheduledAt,
      isDueCompleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    cardsByIdKey.set(key, card);
    return card;
  };

  const engine = new RecurringCardEngine({
    repository,
    createCard,
    batchSize: 10,
    logger: { error() {}, info() {}, warn() {} },
  });

  const stats = await engine.runOnce({ now: DUE_AT });
  const repeatStats = await engine.runOnce({ now: DUE_AT });

  if (typeof global.gc === 'function') {
    global.gc();
  }

  const resourceUsage = process.resourceUsage();
  const peakRssBytes = (resourceUsage.maxRSS || process.memoryUsage().rss / 1024) * 1024;
  const heapUsedBytes = process.memoryUsage().heapUsed;

  assert.equal(stats.cardsCreated, RULE_COUNT, 'every due rule must create one card');
  assert.equal(stats.failures, 0, 'generation must not fail');
  assert.equal(cardsByIdKey.size, RULE_COUNT, 'card occurrence keys must be unique');
  assert.equal(factoryCalls, RULE_COUNT, 'factory must be called once per occurrence');
  assert.equal(repeatStats.cardsCreated, 0, 'repeated run must not create cards');
  assert.ok(
    peakRssBytes <= MEMORY_LIMIT_BYTES,
    `peak RSS ${formatMiB(peakRssBytes)} exceeds 128 MiB`,
  );

  console.log(
    JSON.stringify(
      {
        ruleCount: RULE_COUNT,
        cardsCreated: stats.cardsCreated,
        repeatCardsCreated: repeatStats.cardsCreated,
        factoryCalls,
        peakRssMiB: Number((peakRssBytes / 1024 / 1024).toFixed(2)),
        heapUsedMiB: Number((heapUsedBytes / 1024 / 1024).toFixed(2)),
        memoryLimitMiB: 128,
      },
      null,
      2,
    ),
  );
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
