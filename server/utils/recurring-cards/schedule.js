/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const FREQUENCIES = Object.freeze({
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
});

const STATUSES = Object.freeze({
  ACTIVE: 'active',
  PAUSED: 'paused',
});

const DUE_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MAX_SEARCH_DAYS = 400;

const DEFAULT_TIME_ZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();

class ScheduleValidationError extends Error {
  constructor(errors) {
    super(`Invalid recurring schedule: ${errors.join('; ')}`);
    this.name = 'ScheduleValidationError';
    this.errors = errors;
  }
}

const isValidTimeZone = (timeZone) => {
  if (typeof timeZone !== 'string' || timeZone.length === 0) {
    return false;
  }

  try {
    new Intl.DateTimeFormat('en-US', { timeZone }); // eslint-disable-line no-new
    return true;
  } catch {
    return false;
  }
};

const parseDueTime = (value) => {
  if (typeof value !== 'string' || !DUE_TIME_PATTERN.test(value)) {
    throw new ScheduleValidationError(['dueTime must use HH:mm in 24-hour format']);
  }

  const [hourText, minuteText] = value.split(':');
  return {
    text: value,
    hours: Number(hourText),
    minutes: Number(minuteText),
  };
};

const getZoneOffsetMs = (date, timeZone) => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type) => Number(parts.find((part) => part.type === type).value);

  let hour = getPart('hour');
  if (hour === 24) {
    hour = 0;
  }

  const zonedAsUtc = Date.UTC(
    getPart('year'),
    getPart('month') - 1,
    getPart('day'),
    hour,
    getPart('minute'),
    getPart('second'),
  );

  return zonedAsUtc - date.getTime();
};

const zonedWallTimeToDate = ({ year, month, day, hours, minutes }, timeZone) => {
  const wallAsUtc = Date.UTC(year, month - 1, day, hours, minutes, 0, 0);

  // Resolve the offset at the guessed instant, then correct once for time-zone
  // transitions. Two corrections are enough for the offsets used by IANA zones.
  let utcTime = wallAsUtc - getZoneOffsetMs(new Date(wallAsUtc), timeZone);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const correctedUtcTime = wallAsUtc - getZoneOffsetMs(new Date(utcTime), timeZone);
    if (correctedUtcTime === utcTime) {
      break;
    }
    utcTime = correctedUtcTime;
  }

  return new Date(utcTime);
};

const getZonedDateParts = (date, timeZone) => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type) => Number(parts.find((part) => part.type === type).value);

  let hour = getPart('hour');
  if (hour === 24) {
    hour = 0;
  }

  return {
    year: getPart('year'),
    month: getPart('month'),
    day: getPart('day'),
    hour,
    minute: getPart('minute'),
  };
};

const normalizeSchedule = (rule = {}) => {
  const errors = [];

  if (!Object.values(FREQUENCIES).includes(rule.frequency)) {
    errors.push('frequency must be daily, weekly, or monthly');
  }

  let dueTime;
  try {
    dueTime = parseDueTime(rule.dueTime);
  } catch (error) {
    errors.push(...error.errors);
  }

  const timeZone = rule.timeZone || DEFAULT_TIME_ZONE;
  if (!isValidTimeZone(timeZone)) {
    errors.push(`timeZone "${rule.timeZone}" is not a valid IANA time zone`);
  }

  if (rule.frequency === FREQUENCIES.WEEKLY) {
    if (!Number.isInteger(rule.weekday) || rule.weekday < 1 || rule.weekday > 7) {
      errors.push('weekday must be an integer from 1 (Monday) to 7 (Sunday)');
    }
  }

  if (rule.frequency === FREQUENCIES.MONTHLY) {
    if (!Number.isInteger(rule.dayOfMonth) || rule.dayOfMonth < 1 || rule.dayOfMonth > 31) {
      errors.push('dayOfMonth must be an integer from 1 to 31');
    }
  }

  if (errors.length > 0) {
    throw new ScheduleValidationError(errors);
  }

  return {
    ...rule,
    dueTime: dueTime.text,
    timeZone,
    ...(rule.frequency === FREQUENCIES.WEEKLY ? { weekday: rule.weekday } : {}),
    ...(rule.frequency === FREQUENCIES.MONTHLY ? { dayOfMonth: rule.dayOfMonth } : {}),
  };
};

const getNextOccurrence = (rule, from = new Date(), { inclusive = false } = {}) => {
  const schedule = normalizeSchedule(rule);
  const after = from instanceof Date ? from : new Date(from);

  if (Number.isNaN(after.getTime())) {
    throw new ScheduleValidationError(['from must be a valid date']);
  }

  const startParts = getZonedDateParts(after, schedule.timeZone);
  const startLocalDay = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const due = parseDueTime(schedule.dueTime);

  for (let offsetDay = 0; offsetDay <= MAX_SEARCH_DAYS; offsetDay += 1) {
    const localDay = new Date(startLocalDay + offsetDay * 24 * 60 * 60 * 1000);
    const year = localDay.getUTCFullYear();
    const month = localDay.getUTCMonth() + 1;
    const day = localDay.getUTCDate();
    const weekday = ((localDay.getUTCDay() + 6) % 7) + 1;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    let matches = schedule.frequency === FREQUENCIES.DAILY;

    if (schedule.frequency === FREQUENCIES.WEEKLY) {
      matches = weekday === schedule.weekday;
    } else if (schedule.frequency === FREQUENCIES.MONTHLY) {
      // A 31st on a short month falls back to the last day of that month.
      matches = day === Math.min(schedule.dayOfMonth, daysInMonth);
    }

    if (!matches) {
      continue;
    }

    const candidate = zonedWallTimeToDate(
      { year, month, day, hours: due.hours, minutes: due.minutes },
      schedule.timeZone,
    );

    const isAfterOrAt = candidate.getTime() >= after.getTime();
    const isAfter = candidate.getTime() > after.getTime();

    if (inclusive ? isAfterOrAt : isAfter) {
      return candidate;
    }
  }

  throw new ScheduleValidationError([
    `could not find the next ${schedule.frequency} occurrence within ${MAX_SEARCH_DAYS} days`,
  ]);
};

const getInitialOccurrence = (rule, now = new Date()) => {
  const anchor = rule.startAt ? new Date(rule.startAt) : now;
  return getNextOccurrence(rule, anchor, { inclusive: true });
};

const getFollowingOccurrence = (rule, occurrenceAt) =>
  getNextOccurrence(rule, new Date(new Date(occurrenceAt).getTime() + 1), {
    inclusive: false,
  });

const getOccurrenceKey = (occurrenceAt) => new Date(occurrenceAt).toISOString();

const formatOccurrenceLabel = (occurrenceAt, timeZone = DEFAULT_TIME_ZONE) => {
  const formatter = new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return formatter.format(new Date(occurrenceAt)).replace(/\//g, '-');
};

module.exports = {
  FREQUENCIES,
  STATUSES,
  DEFAULT_TIME_ZONE,
  ScheduleValidationError,
  isValidTimeZone,
  parseDueTime,
  normalizeSchedule,
  getNextOccurrence,
  getInitialOccurrence,
  getFollowingOccurrence,
  getOccurrenceKey,
  formatOccurrenceLabel,
};
