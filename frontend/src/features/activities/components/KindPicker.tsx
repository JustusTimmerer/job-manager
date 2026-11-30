import { useId } from 'react';

import { KIND_LABELS } from '../logic/labels';
import { ACTIVITY_KINDS, type ActivityKind } from '../types';
import styles from './KindPicker.module.css';

interface KindPickerProps {
  kind: ActivityKind;
  emailOnly: boolean;
  onChange: (kind: ActivityKind) => void;
}

export function KindPicker({ kind, emailOnly, onChange }: KindPickerProps) {
  const group = useId();
  const hint = useId();
  return (
    <fieldset
      className={styles.kindPicker}
      aria-describedby={emailOnly ? hint : undefined}
    >
      <legend className={styles.legend}>Kind</legend>
      {ACTIVITY_KINDS.map((option) => (
        <label key={option} className={styles.option}>
          <input
            className={styles.input}
            type="radio"
            name={group}
            value={option}
            checked={kind === option}
            disabled={emailOnly && option !== 'email'}
            onChange={() => onChange(option)}
          />
          <span className={styles.text}>{KIND_LABELS[option]}</span>
        </label>
      ))}
      {emailOnly && (
        <p id={hint} className={styles.hint}>
          An imported mail stays an email.
        </p>
      )}
    </fieldset>
  );
}
