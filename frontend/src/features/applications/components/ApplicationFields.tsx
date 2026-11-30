import { Field } from '../../../shared/components/Field';
import { isWebUrl } from '../../../shared/logic/urls';
import type { ApplicationDraft } from '../logic/applicationForm';
import styles from './ApplicationFields.module.css';
import { StageSelect } from './StageSelect';
import { StatusSelect } from './StatusSelect';

interface ApplicationFieldsProps {
  form: ApplicationDraft;
  disabled: boolean;
  focusFirst: boolean;
  onChange: <Key extends keyof ApplicationDraft>(
    key: Key,
    value: ApplicationDraft[Key],
  ) => void;
}

export function ApplicationFields({
  form,
  disabled,
  focusFirst,
  onChange,
}: ApplicationFieldsProps) {
  return (
    <fieldset className={styles.fields} disabled={disabled}>
      <Field label="Company *">
        <input
          data-initial-focus={focusFirst || undefined}
          required
          value={form.company}
          onChange={(e) => onChange('company', e.target.value)}
        />
      </Field>
      <Field label="Job title *">
        <input
          required
          value={form.title}
          onChange={(e) => onChange('title', e.target.value)}
        />
      </Field>
      <Field label="Status">
        <StatusSelect
          value={form.status}
          variant="field"
          label="Status"
          onChange={(status) => onChange('status', status)}
        />
      </Field>
      <Field label="Stage">
        <StageSelect
          value={form.stage || null}
          status={form.status}
          label="Stage"
          onChange={(stage) => onChange('stage', stage ?? '')}
        />
      </Field>
      <Field label="Applied on">
        <input
          type="date"
          value={form.appliedOn}
          onChange={(e) => onChange('appliedOn', e.target.value)}
        />
      </Field>
      <Field label="Location">
        <input
          value={form.location}
          placeholder="Separate several locations with /"
          onChange={(e) => onChange('location', e.target.value)}
        />
      </Field>
      <Field label="Employment type">
        <input
          value={form.employmentType}
          onChange={(e) => onChange('employmentType', e.target.value)}
        />
      </Field>
      <Field label="Salary">
        <input
          value={form.salary}
          onChange={(e) => onChange('salary', e.target.value)}
        />
      </Field>
      <Field label="Source">
        <input
          value={form.source}
          placeholder="linkedin.com"
          onChange={(e) => onChange('source', e.target.value)}
        />
      </Field>
      <Field label="Job ad link" wide>
        <span className={styles.inputWithAction}>
          <input
            type="url"
            value={form.url}
            onChange={(e) => onChange('url', e.target.value)}
          />
          {isWebUrl(form.url) && (
            <a
              className={styles.openLink}
              href={form.url}
              target="_blank"
              rel="noreferrer"
            >
              Open
            </a>
          )}
        </span>
      </Field>
      <Field label="Notes" wide>
        <textarea
          rows={4}
          value={form.notes}
          placeholder="Contact person, salary expectation you sent, next steps…"
          onChange={(e) => onChange('notes', e.target.value)}
        />
      </Field>
      <Field label="Job description" wide>
        <textarea
          rows={10}
          value={form.description}
          onChange={(e) => onChange('description', e.target.value)}
        />
      </Field>
    </fieldset>
  );
}
