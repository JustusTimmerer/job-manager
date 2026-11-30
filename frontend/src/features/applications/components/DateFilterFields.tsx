import type { ColumnFilter } from '../logic/columns';
import styles from './DateFilterFields.module.css';

interface DateFilterFieldsProps {
  filter: { from: string; to: string } | undefined;
  onChange: (filter: ColumnFilter | undefined) => void;
}

export function DateFilterFields({ filter, onChange }: DateFilterFieldsProps) {
  const from = filter?.from ?? '';
  const to = filter?.to ?? '';
  const update = (next: { from: string; to: string }) =>
    onChange(next.from || next.to ? { kind: 'date', ...next } : undefined);

  return (
    <div className={styles.dates}>
      <label>
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => update({ from: e.target.value, to })}
        />
      </label>
      <label>
        To
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => update({ from, to: e.target.value })}
        />
      </label>
      <p className={styles.hint}>
        Entries without a date are hidden while this filter is on.
      </p>
    </div>
  );
}
