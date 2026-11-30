import { classNames } from '../../../shared/styles/classNames';
import { isStatus } from '../logic/guards';
import { STATUS_LABELS } from '../logic/labels';
import type { KeyPress } from '../logic/selectKeys';
import { type Status, STATUSES } from '../types';
import styles from './StatusSelect.module.css';

interface StatusSelectProps {
  value: Status;
  onChange: (status: Status) => void;
  onKeyDown?: (press: KeyPress) => void;
  onPointerDown?: () => void;
  onBlur?: () => void;
  variant: 'cell' | 'field';
  label: string;
  describedBy?: string;
}

export function StatusSelect({
  value,
  onChange,
  onKeyDown,
  onPointerDown,
  onBlur,
  variant,
  label,
  describedBy,
}: StatusSelectProps) {
  return (
    <select
      className={classNames(
        styles.select,
        variant === 'cell' ? styles.cell : styles.field,
      )}
      aria-label={label}
      aria-describedby={describedBy}
      data-status={value}
      value={value}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        if (isStatus(e.target.value)) onChange(e.target.value);
      }}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onBlur={onBlur}
    >
      {STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </select>
  );
}
