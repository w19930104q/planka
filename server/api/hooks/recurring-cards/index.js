/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * recurring-cards hook
 *
 * Starts the durable scheduler that turns active recurring-card rules into
 * cards. The database is the source of truth: rules and generation records are
 * persisted, and each occurrence has a unique key, so restarts and overlapping
 * ticks cannot create the same card twice.
 */

const recurringCardRules = require('../../../utils/recurring-cards/planka-rules');

module.exports = function defineRecurringCardsHook(sails) {
  let timer = null;
  let running = false;

  const isSchedulerEnabled = () =>
    process.env.NODE_ENV !== 'test' && process.env.RECURRING_CARDS_SCHEDULER_ENABLED !== 'false';

  const runTick = async () => {
    if (running) {
      return;
    }

    running = true;
    try {
      const stats = await recurringCardRules.runDueRules();
      if (stats && (stats.cardsCreated > 0 || stats.failures > 0)) {
        sails.log.info(
          `Recurring card tick: created=${stats.cardsCreated}, ` +
            `recovered=${stats.pendingRecovered}, failed=${stats.failures}`,
        );
      }
    } catch (error) {
      sails.log.error(`Recurring card scheduler tick failed: ${error.stack || error.message}`);
    } finally {
      running = false;
    }
  };

  return {
    async initialize() {
      if (!isSchedulerEnabled()) {
        sails.log.info('Recurring card scheduler is disabled');
        return;
      }

      sails.log.info('Initializing custom hook (`recurring-cards`)');

      await new Promise((resolve) => {
        sails.after('hook:orm:loaded', resolve);
      });

      const intervalMs = Number(process.env.RECURRING_CARDS_INTERVAL_MS) || 30 * 1000;

      // Run one recovery/due pass shortly after lift, then on a fixed interval.
      // The engine itself rejects overlapping runs inside this process.
      const initialTimer = setTimeout(runTick, 250);
      if (typeof initialTimer.unref === 'function') {
        initialTimer.unref();
      }
      timer = setInterval(runTick, intervalMs);

      if (typeof timer.unref === 'function') {
        timer.unref();
      }
    },

    runOnce: runTick,
  };
};
