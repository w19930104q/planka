/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Button, Confirm, Icon, Loader } from 'semantic-ui-react';

import { Popup } from '../../../lib/custom-ui';
import {
  createRecurringCardRule,
  deleteRecurringCardRule,
  getRecurringCardRules,
  pauseRecurringCardRule,
  resumeRecurringCardRule,
} from '../../../api/recurringCardRules';

import styles from './RecurringCardsStep.module.scss';

const FREQUENCY_OPTIONS = [
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
];

const WEEKDAY_OPTIONS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
];

const WEEKDAY_SHORT_LABELS = ['', '一', '二', '三', '四', '五', '六', '日'];

const getErrorMessage = (error) =>
  (error && (error.message || error.data?.message)) || '操作失败，请稍后重试';

const describeSchedule = (rule) => {
  const time = rule.dueTime;

  if (rule.frequency === 'daily') {
    return `每天 ${time} · ${rule.timeZone}`;
  }

  if (rule.frequency === 'weekly') {
    return `每周${WEEKDAY_SHORT_LABELS[rule.weekday] || ''} ${time} · ${rule.timeZone}`;
  }

  return `每月 ${rule.dayOfMonth} 日 ${time} · ${rule.timeZone}`;
};

const formatNextDueAt = (value, timeZone) => {
  if (!value) {
    return '—';
  }

  return new Date(value).toLocaleString('zh-CN', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

const RecurringCardsStep = React.memo(({ listId, onBack, onClose }) => {
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState('weekly');
  const [dueTime, setDueTime] = useState('09:00');
  const [timeZone, setTimeZone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [weekday, setWeekday] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [rules, setRules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyRuleId, setBusyRuleId] = useState(null);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadRules = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const items = await getRecurringCardRules(listId);
      setRules(items);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!name.trim()) {
      setError('请输入巡检卡名称。');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      await createRecurringCardRule(listId, {
        name: name.trim(),
        frequency,
        dueTime,
        timeZone: timeZone.trim() || 'UTC',
        weekday: frequency === 'weekly' ? Number(weekday) : null,
        dayOfMonth: frequency === 'monthly' ? Number(dayOfMonth) : null,
      });

      setName('');
      await loadRules();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRuleAction = async (rule, action) => {
    setBusyRuleId(rule.id);
    setError('');

    try {
      if (action === 'pause') {
        await pauseRecurringCardRule(rule.id);
      } else if (action === 'resume') {
        await resumeRecurringCardRule(rule.id);
      } else {
        await deleteRecurringCardRule(rule.id);
      }

      await loadRules();
    } catch (actionError) {
      setError(getErrorMessage(actionError));
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      await handleRuleAction(deleteTarget, 'delete');
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <Popup.Header onBack={onBack}>周期巡检</Popup.Header>
      <Popup.Content>
        <div className={styles.container}>
          <form className={styles.form} onSubmit={handleSubmit}>
            <input
              className={styles.fullWidth}
              type="text"
              value={name}
              maxLength={1024}
              placeholder="巡检卡名称，例如：机房每周巡检"
              aria-label="巡检卡名称"
              onChange={(event) => setName(event.target.value)}
            />

            <div className={styles.fieldRow}>
              <select
                value={frequency}
                onChange={(event) => setFrequency(event.target.value)}
                aria-label="生成频率"
              >
                {FREQUENCY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={dueTime}
                required
                aria-label="到期时间"
                onChange={(event) => setDueTime(event.target.value)}
              />
            </div>

            {frequency === 'weekly' && (
              <select
                value={weekday}
                onChange={(event) => setWeekday(Number(event.target.value))}
                aria-label="每周生成日期"
              >
                {WEEKDAY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}

            {frequency === 'monthly' && (
              <input
                type="number"
                min={1}
                max={31}
                value={dayOfMonth}
                aria-label="每月生成日期"
                onChange={(event) => setDayOfMonth(Number(event.target.value))}
              />
            )}

            <input
              className={styles.fullWidth}
              type="text"
              value={timeZone}
              placeholder="时区，例如 Asia/Shanghai"
              aria-label="时区"
              onChange={(event) => setTimeZone(event.target.value)}
            />

            {error && <div className={styles.error}>{error}</div>}

            <Button
              type="submit"
              primary
              fluid
              loading={isSubmitting}
              className={styles.submitButton}
            >
              创建周期规则
            </Button>
          </form>

          {isLoading ? (
            <Loader active inline="centered" />
          ) : rules.length === 0 ? (
            <div className={styles.empty}>
              还没有周期规则。创建后，系统会按每天、每周或每月自动生成巡检卡。
            </div>
          ) : (
            <div className={styles.ruleList}>
              {rules.map((rule) => {
                const isPaused = rule.status === 'paused';
                const isBusy = busyRuleId === rule.id;

                return (
                  <div key={rule.id} className={styles.ruleCard}>
                    <div className={styles.ruleHeader}>
                      <div className={styles.ruleName}>{rule.name}</div>
                      <span
                        className={`${styles.status} ${
                          isPaused ? styles.statusPaused : styles.statusActive
                        }`}
                      >
                        {isPaused ? '已暂停' : '生效中'}
                      </span>
                    </div>
                    <div className={styles.ruleMeta}>
                      <div>{describeSchedule(rule)}</div>
                      <div>
                        {isPaused
                          ? '暂停期间不会生成新卡；恢复后重新排期。'
                          : `下次生成：${formatNextDueAt(rule.nextDueAt, rule.timeZone)}`}
                      </div>
                    </div>
                    <div className={styles.ruleActions}>
                      {isPaused ? (
                        <Button
                          size="mini"
                          disabled={isBusy}
                          onClick={() => handleRuleAction(rule, 'resume')}
                        >
                          <Icon name="play" />
                          恢复
                        </Button>
                      ) : (
                        <Button
                          size="mini"
                          disabled={isBusy}
                          onClick={() => handleRuleAction(rule, 'pause')}
                        >
                          <Icon name="pause" />
                          暂停
                        </Button>
                      )}
                      <Button
                        size="mini"
                        color="red"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(rule)}
                      >
                        <Icon name="trash alternate" />
                        删除
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Button fluid className={styles.doneButton} onClick={onClose}>
            完成
          </Button>
        </div>
      </Popup.Content>
      <Confirm
        open={deleteTarget !== null}
        header="删除周期规则"
        content={`确定删除周期规则“${deleteTarget?.name || ''}”吗？已经生成的巡检卡会保留。`}
        confirmButton="删除"
        cancelButton="取消"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
});

RecurringCardsStep.propTypes = {
  listId: PropTypes.string.isRequired,
  onBack: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default RecurringCardsStep;
