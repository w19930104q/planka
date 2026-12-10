/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/* eslint-disable no-restricted-syntax, no-await-in-loop */

class RecurringCardEngine {
  constructor({
    repository,
    createCard,
    clock = () => new Date(),
    batchSize = 25,
    maxOccurrencesPerRule = 100,
    logger = console,
  }) {
    if (!repository || typeof repository.listDueRuleBatch !== 'function') {
      throw new Error('A recurring-card repository is required');
    }
    if (typeof createCard !== 'function') {
      throw new Error('A createCard factory is required');
    }

    this.repository = repository;
    this.createCard = createCard;
    this.clock = clock;
    this.batchSize = batchSize;
    this.maxOccurrencesPerRule = maxOccurrencesPerRule;
    this.logger = logger;
    this.isRunning = false;
  }

  async runOnce({ now = this.clock(), recoverPending = true } = {}) {
    if (this.isRunning) {
      return { ran: false, reason: 'already-running', created: 0 };
    }

    this.isRunning = true;
    const stats = {
      ran: true,
      rulesScanned: 0,
      occurrencesClaimed: 0,
      cardsCreated: 0,
      pendingRecovered: 0,
      failures: 0,
      skipped: 0,
    };

    try {
      const currentTime = now instanceof Date ? now : new Date(now);
      const nowIso = currentTime.toISOString();

      if (recoverPending) {
        await this.recoverPendingGenerations(nowIso, stats);
      }

      // Re-query a bounded batch after every batch. Claimed rules advance their
      // next_due_at, so the next query naturally moves past them without loading
      // all due rules or building a large cursor array in memory.
      for (;;) {
        const batch = await this.repository.listDueRuleBatch({
          now: nowIso,
          limit: this.batchSize,
        });

        if (!Array.isArray(batch) || batch.length === 0) {
          break;
        }

        stats.rulesScanned += batch.length;

        // Sequential processing keeps peak memory and database connection use
        // bounded. The unique generation/card keys make retries idempotent.
        for (const rule of batch) {
          await this.processRule(rule, nowIso, stats);
        }
      }

      return stats;
    } finally {
      this.isRunning = false;
    }
  }

  async processRule(rule, nowIso, stats) {
    let currentRule = rule;

    for (
      let occurrenceIndex = 0;
      occurrenceIndex < this.maxOccurrencesPerRule;
      occurrenceIndex += 1
    ) {
      if (new Date(currentRule.nextDueAt).getTime() > new Date(nowIso).getTime()) {
        break;
      }

      const claim = await this.repository.claimDueOccurrence({
        rule: currentRule,
        now: nowIso,
      });

      if (claim.status !== 'claimed') {
        stats.skipped += 1;
        return;
      }

      stats.occurrencesClaimed += 1;
      const succeeded = await this.executeGeneration(claim, stats);

      if (!succeeded) {
        // The generation remains pending and is recovered on the next run.
        return;
      }

      currentRule = claim.rule;
    }
  }

  async recoverPendingGenerations(nowIso, stats) {
    if (typeof this.repository.listPendingGenerations !== 'function') {
      return;
    }

    const pending = await this.repository.listPendingGenerations({
      now: nowIso,
      limit: this.batchSize,
    });

    for (const generation of pending) {
      stats.pendingRecovered += 1;

      await this.executeGeneration(
        {
          status: 'pending-recovery',
          rule: generation.ruleSnapshot || generation.rule,
          occurrence: {
            key: generation.occurrenceKey,
            scheduledAt: generation.scheduledAt,
          },
          generation,
        },
        stats,
      );
    }
  }

  async executeGeneration(claim, stats) {
    try {
      const card = await this.createCard({
        rule: claim.rule,
        occurrence: claim.occurrence,
        generation: claim.generation,
      });

      await this.repository.markGenerationSucceeded({
        generationId: claim.generation.id,
        cardId: card && card.id ? card.id : null,
      });

      stats.cardsCreated += 1;
      return true;
    } catch (error) {
      stats.failures += 1;

      try {
        await this.repository.markGenerationFailed({
          generationId: claim.generation.id,
          error,
        });
      } catch (markError) {
        this.logger.error?.(
          `Recurring card generation ${claim.generation.id} failed and its state ` +
            `could not be updated: ${markError.message}`,
        );
      }

      this.logger.error?.(
        `Recurring card generation ${claim.generation.id} failed: ${
          error && error.stack ? error.stack : error
        }`,
      );
      return false;
    }
  }
}

module.exports = {
  RecurringCardEngine,
};
