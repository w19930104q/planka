/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { getOccurrenceKey, getFollowingOccurrence, STATUSES } = require('./schedule');

const clone = (value) => JSON.parse(JSON.stringify(value));

class MemoryRecurringCardRepository {
  constructor({ rules = [], generations = [] } = {}) {
    this.rules = new Map(rules.map((rule) => [rule.id, clone(rule)]));
    this.generations = new Map(
      generations.map((generation) => [
        this.generationKey(generation.ruleId, generation.occurrenceKey),
        clone(generation),
      ]),
    );
    this.generationSequence = this.generations.size;
  }

  generationKey(ruleId, occurrenceKey) {
    return `${ruleId}:${occurrenceKey}`;
  }

  createRule(rule) {
    const storedRule = clone(rule);
    this.rules.set(storedRule.id, storedRule);
    return clone(storedRule);
  }

  getRule(id) {
    const rule = this.rules.get(id);
    return rule ? clone(rule) : null;
  }

  updateRule(id, values) {
    const rule = this.rules.get(id);
    if (!rule) {
      return null;
    }

    Object.assign(rule, clone(values), { updatedAt: new Date().toISOString() });
    return clone(rule);
  }

  listDueRuleBatch({ now, limit }) {
    const nowTime = new Date(now).getTime();

    return [...this.rules.values()]
      .filter(
        (rule) => rule.status === STATUSES.ACTIVE && new Date(rule.nextDueAt).getTime() <= nowTime,
      )
      .sort((first, second) => {
        const timeDifference = new Date(first.nextDueAt) - new Date(second.nextDueAt);
        if (timeDifference !== 0) {
          return timeDifference;
        }
        return String(first.id).localeCompare(String(second.id));
      })
      .slice(0, limit)
      .map(clone);
  }

  claimDueOccurrence({ rule, now }) {
    const current = this.rules.get(rule.id);

    if (!current) {
      return { status: 'missing' };
    }

    if (current.status !== STATUSES.ACTIVE) {
      return { status: 'paused', rule: clone(current) };
    }

    const nowTime = new Date(now).getTime();
    const occurrenceAt = new Date(current.nextDueAt);

    if (occurrenceAt.getTime() > nowTime) {
      return { status: 'not-due', rule: clone(current) };
    }

    const occurrenceKey = getOccurrenceKey(occurrenceAt);
    const generationKey = this.generationKey(current.id, occurrenceKey);

    if (this.generations.has(generationKey)) {
      const existingGeneration = clone(this.generations.get(generationKey));
      return {
        status: 'already-claimed',
        rule: clone(current),
        occurrence: { key: occurrenceKey, scheduledAt: occurrenceAt.toISOString() },
        generation: existingGeneration,
      };
    }

    const nextOccurrenceAt = getFollowingOccurrence(current, occurrenceAt);
    const generationId = `generation_${(this.generationSequence += 1)}`;
    const timestamp = new Date().toISOString();
    const generation = {
      id: generationId,
      ruleId: current.id,
      occurrenceKey,
      scheduledAt: occurrenceAt.toISOString(),
      status: 'pending',
      cardId: null,
      attempts: 1,
      lastError: null,
      ruleSnapshot: clone(current),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    this.generations.set(generationKey, generation);

    current.nextDueAt = nextOccurrenceAt.toISOString();
    current.lastOccurrenceAt = occurrenceAt.toISOString();
    current.updatedAt = timestamp;

    return {
      status: 'claimed',
      rule: clone(current),
      occurrence: {
        key: occurrenceKey,
        scheduledAt: occurrenceAt.toISOString(),
      },
      generation: clone(generation),
    };
  }

  listPendingGenerations({ limit = 25 } = {}) {
    return [...this.generations.values()]
      .filter((generation) => generation.status === 'pending')
      .sort((first, second) => {
        const timeDifference = new Date(first.scheduledAt) - new Date(second.scheduledAt);
        if (timeDifference !== 0) {
          return timeDifference;
        }
        return String(first.id).localeCompare(String(second.id));
      })
      .slice(0, limit)
      .map(clone);
  }

  markGenerationSucceeded({ generationId, cardId }) {
    const generation = [...this.generations.values()].find((item) => item.id === generationId);
    if (!generation) {
      return null;
    }

    generation.status = 'succeeded';
    generation.cardId = cardId;
    generation.lastError = null;
    generation.updatedAt = new Date().toISOString();
    return clone(generation);
  }

  markGenerationFailed({ generationId, error }) {
    const generation = [...this.generations.values()].find((item) => item.id === generationId);
    if (!generation) {
      return null;
    }

    generation.attempts += 1;
    generation.lastError = error && error.message ? error.message : String(error);
    generation.updatedAt = new Date().toISOString();
    return clone(generation);
  }

  toJSON() {
    return {
      rules: [...this.rules.values()].map(clone),
      generations: [...this.generations.values()].map(clone),
    };
  }

  static fromJSON(data) {
    return new MemoryRecurringCardRepository(data);
  }
}

module.exports = {
  MemoryRecurringCardRepository,
};
