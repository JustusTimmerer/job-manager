import type { ReactNode } from 'react';

import { classNames } from '../../../shared/styles/classNames';
import { STATUS_LABELS } from '../../applications/logic/labels';
import { type Status } from '../../applications/types';
import styles from './PickOption.module.css';

interface PickOptionProps {
  checked: boolean;
  onSelect: () => void;
  reason?: string;
  status?: Status;
  children: ReactNode;
}

export function PickOption({
  checked,
  onSelect,
  reason,
  status,
  children,
}: PickOptionProps) {
  return (
    <label
      className={classNames(styles.pickOption, checked && styles.selected)}
    >
      <input
        type="radio"
        name="application"
        checked={checked}
        onChange={onSelect}
      />
      <span className={styles.pickMain}>
        {children}
        {reason && <span className={styles.pickReason}>{reason}</span>}
      </span>
      {status && (
        <span className={styles.statusChip} data-status={status}>
          {STATUS_LABELS[status]}
        </span>
      )}
    </label>
  );
}
