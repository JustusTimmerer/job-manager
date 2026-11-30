import { formatTime } from '../../../shared/logic/dates';
import { classNames } from '../../../shared/styles/classNames';
import { KindIcon } from '../../activities/components/KindIcon';
import { dueLevel } from '../../activities/logic/due';
import type { AgendaItemResponse } from '../../activities/types';
import { agendaItemLabel } from '../logic/agendaGroups';
import { formatLongDate, newEntryStart } from '../logic/monthGrid';
import styles from './CalendarDay.module.css';

const SHOWN_ITEMS = 4;

interface CalendarDayProps {
  day: Date;
  items: AgendaItemResponse[];
  outside: boolean;
  today: boolean;
  now: Date;
  onCreate: (date: Date) => void;
  onOpen: (item: AgendaItemResponse) => void;
  onShowAll: (day: Date) => void;
}

export function CalendarDay({
  day,
  items,
  outside,
  today,
  now,
  onCreate,
  onOpen,
  onShowAll,
}: CalendarDayProps) {
  return (
    <div
      className={classNames(
        styles.day,
        outside && styles.outside,
        today && styles.today,
      )}
    >
      <button
        type="button"
        className={styles.add}
        aria-label={`Add an entry on ${formatLongDate(day)}`}
        title="Click to add an entry on this day"
        onClick={() => onCreate(newEntryStart(day))}
      />
      <div className={styles.date}>{day.getDate()}</div>
      {items.slice(0, SHOWN_ITEMS).map((item) => (
        <button
          key={item.id}
          className={classNames(
            styles.item,
            item.done && styles.done,
            dueLevel(item, now) === 'overdue' && styles.overdue,
          )}
          data-kind={item.kind}
          title={agendaItemLabel(item)}
          onClick={() => onOpen(item)}
        >
          <KindIcon kind={item.kind} size={12} />
          <span className={styles.time}>{formatTime(item.startsAt)}</span>
          <span className={styles.company}>{item.company}</span>
        </button>
      ))}
      {items.length > SHOWN_ITEMS && (
        <button
          type="button"
          className={styles.more}
          aria-label={`+${String(items.length - SHOWN_ITEMS)} more on ${formatLongDate(day)}`}
          onClick={() => onShowAll(day)}
        >
          +{items.length - SHOWN_ITEMS} more
        </button>
      )}
    </div>
  );
}
