import { classNames } from '../../../shared/styles/classNames';
import { isStage } from '../logic/guards';
import { STAGE_LABELS } from '../logic/labels';
import type { KeyPress } from '../logic/selectKeys';
import { type Stage, STAGES, type Status } from '../types';
import styles from './StageSelect.module.css';

interface StageSelectProps {
  value: Stage | null;
  status: Status;
  onChange: (stage: Stage | null) => void;
  onKeyDown?: (press: KeyPress) => void;
  onPointerDown?: () => void;
  onBlur?: () => void;
  label: string;
  compact?: boolean;
  describedBy?: string;
}

export function StageSelect({
  value,
  status,
  onChange,
  onKeyDown,
  onPointerDown,
  onBlur,
  label,
  compact = false,
  describedBy,
}: StageSelectProps) {
  const reached = value ? STAGES.indexOf(value) : -1;
  return (
    <div
      className={classNames(styles.stageSelect, compact && styles.compact)}
      data-status={status}
      title={value ? `Stage: ${STAGE_LABELS[value]}` : 'No stage yet'}
    >
      <div className={styles.bars} aria-hidden="true">
        {STAGES.map((stage, index) => (
          <span
            key={stage}
            className={classNames(
              styles.bar,
              index <= reached && styles.reached,
            )}
          />
        ))}
      </div>
      <span className={classNames(styles.label, !compact && styles.fieldLabel)}>
        {value ? STAGE_LABELS[value] : '–'}
      </span>
      <select
        aria-label={label}
        aria-describedby={describedBy}
        value={value ?? ''}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const value = e.target.value;
          if (value === '') onChange(null);
          else if (isStage(value)) onChange(value);
        }}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onBlur={onBlur}
      >
        <option value="">– (no stage)</option>
        {STAGES.map((stage) => (
          <option key={stage} value={stage}>
            {STAGE_LABELS[stage]}
          </option>
        ))}
      </select>
    </div>
  );
}
