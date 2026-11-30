import { type ReactNode, useId } from 'react';

import { Spacer } from '../../../shared/components/Spacer';
import { addDays, sameDay } from '../../../shared/logic/dates';
import type { AgendaItemResponse } from '../../activities/types';
import { firstOfMonth, gridDays, weekdayLabels } from '../logic/monthGrid';
import { CalendarDay } from './CalendarDay';
import styles from './MonthGrid.module.css';

interface MonthGridProps {
  month: Date;
  items: AgendaItemResponse[];
  status: ReactNode;
  now: Date;
  onMonthChange: (month: Date) => void;
  onCreate: (date: Date) => void;
  onOpen: (item: AgendaItemResponse) => void;
  onShowDay: (day: Date) => void;
}

export function MonthGrid({
  month,
  items,
  status,
  now,
  onMonthChange,
  onCreate,
  onOpen,
  onShowDay,
}: MonthGridProps) {
  const heading = useId();
  return (
    <section aria-labelledby={heading}>
      <header className={styles.header}>
        <button
          className={styles.navButton}
          onClick={() => onMonthChange(firstOfMonth(addDays(month, -1)))}
          aria-label="Previous month"
        >
          ‹
        </button>
        <h2 id={heading}>
          {month.toLocaleDateString(undefined, {
            month: 'long',
            year: 'numeric',
          })}
        </h2>
        <button
          className={styles.navButton}
          onClick={() => onMonthChange(firstOfMonth(addDays(month, 32)))}
          aria-label="Next month"
        >
          ›
        </button>
        <button
          className={styles.navButton}
          onClick={() => onMonthChange(firstOfMonth(new Date()))}
        >
          Today
        </button>
        <Spacer />
        <button
          className={styles.newButton}
          onClick={() => onCreate(new Date())}
        >
          + New entry
        </button>
      </header>
      {status && <div className={styles.notice}>{status}</div>}
      <div className={styles.grid}>
        {weekdayLabels().map((weekday) => (
          <div key={weekday} className={styles.weekday}>
            {weekday}
          </div>
        ))}
        {gridDays(month).map((day) => (
          <CalendarDay
            key={day.toISOString()}
            day={day}
            items={items.filter((item) =>
              sameDay(new Date(item.startsAt), day),
            )}
            outside={day.getMonth() !== month.getMonth()}
            today={sameDay(day, now)}
            now={now}
            onCreate={onCreate}
            onOpen={onOpen}
            onShowAll={onShowDay}
          />
        ))}
      </div>
    </section>
  );
}
