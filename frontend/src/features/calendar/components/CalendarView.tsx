import { useState } from 'react';

import { QueryError } from '../../../shared/components/QueryError';
import { usePendingDone } from '../../activities/hooks/useActivityChanges';
import type { AgendaItemResponse } from '../../activities/types';
import { useCalendar } from '../hooks/useCalendar';
import { firstOfMonth } from '../logic/monthGrid';
import { AgendaList } from './AgendaList';
import styles from './CalendarView.module.css';
import { MonthGrid } from './MonthGrid';

interface CalendarViewProps {
  now: Date;
  onOpen: (item: AgendaItemResponse) => void;
  onCreate: (date: Date) => void;
  onShowDay: (date: Date, month: Date) => void;
  onToggleDone: (item: AgendaItemResponse, done: boolean) => void;
}

export function CalendarView({
  now,
  onOpen,
  onCreate,
  onShowDay,
  onToggleDone,
}: CalendarViewProps) {
  const [month, setMonth] = useState(() => firstOfMonth(new Date()));
  const calendar = useCalendar(month);
  const showPendingDone = usePendingDone();

  return (
    <div className={styles.layout}>
      <MonthGrid
        month={month}
        items={(calendar.data ?? []).map(showPendingDone)}
        status={
          calendar.isPending ? (
            <p className={styles.loading}>Loading the month…</p>
          ) : (
            calendar.isError && (
              <QueryError
                what="The calendar"
                error={calendar.error}
                retrying={calendar.isFetching}
                onRetry={() => void calendar.refetch()}
              />
            )
          )
        }
        now={now}
        onMonthChange={setMonth}
        onCreate={onCreate}
        onOpen={onOpen}
        onShowDay={(day) => onShowDay(day, month)}
      />
      <AgendaList now={now} onOpen={onOpen} onToggleDone={onToggleDone} />
    </div>
  );
}
