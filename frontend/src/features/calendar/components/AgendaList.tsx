import { useId } from 'react';

import { QueryError } from '../../../shared/components/QueryError';
import { formatDay, formatTime, startOfDay } from '../../../shared/logic/dates';
import { classNames } from '../../../shared/styles/classNames';
import { KindIcon } from '../../activities/components/KindIcon';
import { useAgenda } from '../../activities/hooks/useActivities';
import { usePendingDone } from '../../activities/hooks/useActivityChanges';
import type { AgendaItemResponse } from '../../activities/types';
import {
  agendaItemLabel,
  groupAgenda,
  OVERDUE_GROUP,
  UPCOMING_DAYS,
} from '../logic/agendaGroups';
import styles from './AgendaList.module.css';

interface AgendaListProps {
  now: Date;
  onOpen: (item: AgendaItemResponse) => void;
  onToggleDone: (item: AgendaItemResponse, done: boolean) => void;
}

export function AgendaList({ now, onOpen, onToggleDone }: AgendaListProps) {
  const heading = useId();
  const agenda = useAgenda(startOfDay(now));
  const showPendingDone = usePendingDone();
  const groups = groupAgenda((agenda.data ?? []).map(showPendingDone), now);
  return (
    <aside className={styles.agenda} aria-labelledby={heading}>
      <h3 id={heading}>Upcoming</h3>
      {agenda.isPending && <p className={styles.nothingPlanned}>Loading…</p>}
      {agenda.isError && (
        <QueryError
          what="The agenda"
          error={agenda.error}
          retrying={agenda.isFetching}
          onRetry={() => void agenda.refetch()}
        />
      )}
      {agenda.isSuccess && groups.size === 0 && (
        <p className={styles.nothingPlanned}>
          Nothing planned for the next {UPCOMING_DAYS} days.
        </p>
      )}
      {[...groups.entries()].map(([label, groupItems]) => (
        <div key={label} className={styles.group}>
          <div
            className={classNames(
              styles.agendaDay,
              label === OVERDUE_GROUP && styles.overdue,
            )}
          >
            {label}
          </div>
          {groupItems.map((item) => (
            <div
              key={item.id}
              className={styles.agendaItem}
              data-kind={item.kind}
            >
              {item.kind === 'reminder' ? (
                <input
                  type="checkbox"
                  checked={item.done}
                  title="Mark as done"
                  aria-label={`Mark ${item.title} as done`}
                  onChange={(e) => onToggleDone(item, e.target.checked)}
                />
              ) : (
                <KindIcon kind={item.kind} size={14} />
              )}
              <button
                className={styles.agendaLink}
                onClick={() => onOpen(item)}
                title={agendaItemLabel(item)}
              >
                <span className={styles.agendaTime}>
                  {label === OVERDUE_GROUP
                    ? formatDay(item.startsAt, now)
                    : formatTime(item.startsAt)}
                </span>
                <span className={styles.agendaTitle}>{item.title}</span>
                <span className={styles.agendaCompany}>{item.company}</span>
              </button>
            </div>
          ))}
        </div>
      ))}
    </aside>
  );
}
