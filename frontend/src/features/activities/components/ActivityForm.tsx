import { type SubmitEvent, useState } from 'react';

import { Notice } from '../../../shared/components/Notice';
import { UnsavedNotice } from '../../../shared/components/UnsavedNotice';
import { errorMessage } from '../../../shared/logic/errors';
import { unsavedChanges } from '../../../shared/logic/unsaved';
import { classNames } from '../../../shared/styles/classNames';
import type { ApplicationResponse } from '../../applications/types';
import {
  type ActivityDraft,
  draftChanged,
  draftToRequest,
  initialDraft,
} from '../logic/activityDraft';
import type {
  ActivityKind,
  ActivityResponse,
  CreateActivityRequest,
} from '../types';
import { ActivityFields } from './ActivityFields';
import styles from './ActivityForm.module.css';
import { KindPicker } from './KindPicker';

export interface ActivityFormClosing {
  onCancel: () => void;
  // Escape in a field. Without it, Escape cancels.
  onDismiss?: () => void;
  onUnsavedChange?: (unsaved: boolean) => void;
  closeRefused?: boolean;
}

export interface ActivityFormProps extends ActivityFormClosing {
  kind: ActivityKind;
  activity?: ActivityResponse;
  defaultStart?: Date;
  // When set, the form shows an application picker.
  applications?: ApplicationResponse[];
  applicationId?: number;
  appearance?: 'card' | 'plain';
  onSubmit: (
    input: CreateActivityRequest,
    applicationId: number | undefined,
  ) => Promise<void>;
}

export function ActivityForm({
  kind,
  activity,
  defaultStart,
  applications,
  applicationId,
  appearance = 'card',
  onSubmit,
  onCancel,
  onDismiss = onCancel,
  onUnsavedChange,
  closeRefused = false,
}: ActivityFormProps) {
  const [loaded] = useState(() =>
    initialDraft(kind, activity, defaultStart, applicationId),
  );
  const [draft, setDraft] = useState(loaded);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setField = <Key extends keyof ActivityDraft>(
    key: Key,
    value: ActivityDraft[Key],
  ) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    onUnsavedChange?.(draftChanged(next, loaded));
  };

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = draftToRequest(draft, applications !== undefined, activity);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(result.request, result.applicationId);
    } catch (failure) {
      setError(errorMessage(failure));
      setSaving(false);
    }
  }

  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape in a field asks to close.
    <form
      className={classNames(
        styles.form,
        appearance === 'plain' && styles.plain,
      )}
      aria-label={activity ? 'Edit entry' : 'New entry'}
      onSubmit={(event) => void submit(event)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onDismiss();
        }
      }}
    >
      {error && (
        <Notice kind="error" className={styles.notice} rescueFocus>
          {error}
        </Notice>
      )}
      <KindPicker
        kind={draft.kind}
        emailOnly={activity?.kind === 'email' && activity.files.length > 0}
        onChange={(next) => setField('kind', next)}
      />
      <ActivityFields
        draft={draft}
        applications={applications}
        showDone={draft.kind === 'reminder' && activity !== undefined}
        onChange={setField}
      />
      <div className={styles.actions}>
        <UnsavedNotice
          message={closeRefused ? unsavedChanges('Cancel') : null}
        />
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={styles.submit} disabled={saving}>
          {saving ? 'Saving…' : activity ? 'Save entry' : 'Add entry'}
        </button>
      </div>
    </form>
  );
}
