import { Dialog } from '../../../shared/components/Dialog';
import { QueryError } from '../../../shared/components/QueryError';
import { Spacer } from '../../../shared/components/Spacer';
import { formatTime, sameDay } from '../../../shared/logic/dates';
import { classNames } from '../../../shared/styles/classNames';
import { KindIcon } from '../../activities/components/KindIcon';
import { usePendingDone } from '../../activities/hooks/useActivityChanges';
import type { AgendaItemResponse } from '../../activities/types';
import { useCalendar } from '../hooks/useCalendar';
import { formatLongDate } from '../logic/monthGrid';
import styles from './DayEntriesDialog.module.css';

interface DayEntriesDialogProps {
  date: Date;
  // The month whose grid shows the day, so its read is already cached.
  month: Date;
  onOpen: (item: AgendaItemResponse) => void;
  onClose: () => void;
}

export function DayEntriesDialog({
  date,
  month,
  onOpen,
  onClose,
}: DayEntriesDialogProps) {
  const calendar = useCalendar(month);
  const showPendingDone = usePendingDone();
  const items = (calendar.data ?? [])
    .filter((item) => sameDay(new Date(item.startsAt), date))
    .map(showPendingDone);
  const label = `Entries on ${formatLongDate(date)}`;

  return (
    <Dialog
      label={label}
      heading={label}
      width="narrow"
      footer={
        <>
          <Spacer />
          <button type="button" onClick={onClose}>
            Close
          </button>
        </>
      }
      onClose={onClose}
    >
      {calendar.isPending ? (
        <p className={styles.message}>Loading…</p>
      ) : calendar.data === undefined ? (
        <QueryError
          what="The calendar"
          error={calendar.error}
          retrying={calendar.isFetching}
          onRetry={() => void calendar.refetch()}
        />
      ) : items.length === 0 ? (
        <p className={styles.message}>No entries on this day.</p>
      ) : (
        <ul className={styles.entries}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={classNames(styles.entry, item.done && styles.done)}
                data-kind={item.kind}
                onClick={() => onOpen(item)}
              >
                <KindIcon kind={item.kind} size={14} />
                <span className={styles.time}>{formatTime(item.startsAt)}</span>
                <span>{item.title}</span>
                <span className={styles.company}>{item.company}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
