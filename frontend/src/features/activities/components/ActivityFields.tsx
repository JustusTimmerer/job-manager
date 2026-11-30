import { Field } from '../../../shared/components/Field';
import type { ApplicationResponse } from '../../applications/types';
import {
  type ActivityDraft,
  hasDirection,
  hasEnd,
} from '../logic/activityDraft';
import { applicationChoices } from '../logic/applicationChoices';
import { isDirection } from '../logic/guards';
import { KIND_LABELS } from '../logic/labels';
import styles from './ActivityFields.module.css';

interface ActivityFieldsProps {
  draft: ActivityDraft;
  applications: ApplicationResponse[] | undefined;
  showDone: boolean;
  onChange: <Key extends keyof ActivityDraft>(
    key: Key,
    value: ActivityDraft[Key],
  ) => void;
}

export function ActivityFields({
  draft,
  applications,
  showDone,
  onChange,
}: ActivityFieldsProps) {
  const { kind } = draft;
  const sortedApplications = applications
    ? applicationChoices(applications)
    : null;

  return (
    <div className={styles.fields}>
      {sortedApplications && (
        <Field label="Application *" wide>
          <select
            value={draft.applicationId}
            onChange={(e) =>
              onChange(
                'applicationId',
                e.target.value ? Number(e.target.value) : '',
              )
            }
          >
            <option value="">Choose an application…</option>
            {sortedApplications.map((application) => (
              <option key={application.id} value={application.id}>
                {application.company} – {application.title}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={kind === 'reminder' ? 'Due' : 'When'}>
        <input
          type="datetime-local"
          required
          value={draft.start}
          onChange={(e) => onChange('start', e.target.value)}
        />
      </Field>
      {hasEnd(kind) ? (
        <Field label="Until (optional)">
          <input
            type="time"
            value={draft.endTime}
            onChange={(e) => onChange('endTime', e.target.value)}
          />
        </Field>
      ) : hasDirection(kind) ? null : (
        <span />
      )}
      {hasDirection(kind) && (
        <Field label="Direction">
          <select
            value={draft.direction}
            onChange={(e) => {
              if (isDirection(e.target.value))
                onChange('direction', e.target.value);
            }}
          >
            <option value="incoming">
              {kind === 'email' ? 'Received' : 'They called me'}
            </option>
            <option value="outgoing">
              {kind === 'email' ? 'Sent' : 'I called them'}
            </option>
          </select>
        </Field>
      )}
      <Field label="Title" wide>
        <input
          value={draft.title}
          placeholder={KIND_LABELS[kind]}
          onChange={(e) => onChange('title', e.target.value)}
        />
      </Field>
      {kind !== 'note' && kind !== 'reminder' && (
        <Field label={kind === 'email' ? 'From / to' : 'With'}>
          <input
            value={draft.participants}
            placeholder="Name, role"
            onChange={(e) => onChange('participants', e.target.value)}
          />
        </Field>
      )}
      {(kind === 'video' || kind === 'onsite' || kind === 'phone') && (
        <Field
          label={
            kind === 'video'
              ? 'Meeting link'
              : kind === 'onsite'
                ? 'Address'
                : 'Phone number'
          }
        >
          <input
            value={draft.location}
            onChange={(e) => onChange('location', e.target.value)}
          />
        </Field>
      )}
      <Field label="Notes" wide>
        <textarea
          rows={4}
          value={draft.notes}
          placeholder={
            kind === 'reminder'
              ? 'What to do'
              : 'What was discussed, next steps…'
          }
          onChange={(e) => onChange('notes', e.target.value)}
        />
      </Field>
      {showDone && (
        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={draft.done}
            onChange={(e) => onChange('done', e.target.checked)}
          />
          Done
        </label>
      )}
    </div>
  );
}
