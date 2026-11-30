import { Field } from '../../../shared/components/Field';
import { isDirection } from '../../activities/logic/guards';
import type { Direction } from '../../activities/types';
import { isStage, isStatus } from '../../applications/logic/guards';
import { STAGE_LABELS, STATUS_LABELS } from '../../applications/logic/labels';
import {
  type Stage,
  STAGES,
  type Status,
  STATUSES,
} from '../../applications/types';
import styles from './AttachSettings.module.css';

interface AttachSettingsProps {
  forNewApplication: boolean;
  direction: Direction;
  onDirection: (direction: Direction) => void;
  status: Status | '';
  onStatus: (status: Status | '') => void;
  stage: Stage | '';
  onStage: (stage: Stage | '') => void;
}

export function AttachSettings({
  forNewApplication,
  direction,
  onDirection,
  status,
  onStatus,
  stage,
  onStage,
}: AttachSettingsProps) {
  return (
    <div className={styles.settings}>
      <Field label="Mail direction">
        <select
          value={direction}
          onChange={(e) => {
            if (isDirection(e.target.value)) onDirection(e.target.value);
          }}
        >
          <option value="incoming">Received</option>
          <option value="outgoing">Sent by me</option>
        </select>
      </Field>
      <Field
        label={
          forNewApplication
            ? 'Status of the new application'
            : 'Also change the status to'
        }
      >
        <select
          value={status}
          onChange={(e) => {
            const value = e.target.value;
            if (value === '' || isStatus(value)) onStatus(value);
          }}
        >
          <option value="">
            {forNewApplication ? 'In progress' : 'Keep the current status'}
          </option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={
          forNewApplication
            ? 'Stage of the new application'
            : 'Also change the stage to'
        }
      >
        <select
          value={stage}
          onChange={(e) => {
            const value = e.target.value;
            if (value === '' || isStage(value)) onStage(value);
          }}
        >
          <option value="">
            {forNewApplication ? 'Applied' : 'Keep the current stage'}
          </option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
