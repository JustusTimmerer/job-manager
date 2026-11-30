import { useEffect, useId, useState } from 'react';

import { formatDay, formatTime } from '../../../shared/logic/dates';
import type { DueInfo, DueLevel } from '../logic/due';
import { KIND_LABELS } from '../logic/labels';
import styles from './DueMarker.module.css';
import { KindIcon } from './KindIcon';

interface DueMarkerProps {
  info: DueInfo;
  onOpen: (activityId: number) => void;
}

const LEVEL_LABELS: Record<DueLevel, string> = {
  overdue: 'Overdue',
  today: 'Today',
  soon: 'Soon',
};

export function DueMarker({ info, onOpen }: DueMarkerProps) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const tooltip = useId();
  const first = info.entries[0];

  // Escape hides the details without moving the pointer or the focus.
  useEffect(() => {
    if (!anchor) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAnchor(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [anchor]);

  return (
    <>
      <button
        className={styles.marker}
        data-level={info.level}
        aria-label={`${first.item.company}: ${LEVEL_LABELS[info.level].toLowerCase()}, ${info.entries.length} due`}
        aria-describedby={anchor ? tooltip : undefined}
        onMouseEnter={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setAnchor(null)}
        onFocus={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
        onBlur={() => setAnchor(null)}
        onClick={(e) => {
          e.stopPropagation();
          onOpen(first.item.id);
        }}
      >
        <KindIcon kind={first.item.kind} size={13} />
        {info.entries.length > 1 && (
          <span className={styles.count}>{info.entries.length}</span>
        )}
      </button>
      {anchor && (
        <div
          id={tooltip}
          className={styles.tooltip}
          role="tooltip"
          style={{
            '--tooltip-top': `${anchor.bottom + 6}px`,
            '--tooltip-anchor-left': `${anchor.left}px`,
          }}
        >
          {info.entries.map(({ item, level }) => (
            <div key={item.id} className={styles.line} data-level={level}>
              <span className={styles.level}>{LEVEL_LABELS[level]}</span>
              <span className={styles.when}>
                {formatDay(item.startsAt)}, {formatTime(item.startsAt)}
              </span>
              <span className={styles.what}>
                {KIND_LABELS[item.kind]}: {item.title}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
