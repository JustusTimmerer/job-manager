import { useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';

import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import {
  type ApplicationDraft,
  applicationToDraft,
  changedFields,
  draftToRequest,
  rebaseDraft,
} from '../logic/applicationForm';
import type { ApplicationDetailsResponse } from '../types';
import { applicationKeys } from './applicationKeys';
import {
  useDeleteApplication,
  useSaveApplication,
} from './useApplicationChanges';

export function useApplicationForm(
  editId: number | null,
  initial: ApplicationDraft,
  onSaved: () => void,
  onDeleted: () => void,
) {
  const [read, setRead] = useState(initial);
  const [form, setForm] = useState(initial);
  const [invalid, setInvalid] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const announce = useAnnounce();
  // A dialog that stays open after the save edits the saved record.
  const save = useSaveApplication(({ application }) => {
    const saved = applicationToDraft(application);
    setRead(saved);
    setForm(saved);
    announce(`${application.company} – ${application.title} saved.`);
    onSaved();
  });
  const remove = useDeleteApplication(() => {
    announce(`${form.company} – ${form.title} deleted.`);
    onDeleted();
  });

  return {
    form,
    setField: <Key extends keyof ApplicationDraft>(
      key: Key,
      value: ApplicationDraft[Key],
    ) => setForm((current) => ({ ...current, [key]: value })),
    unsaved: changedFields(form, read).length > 0,
    saving: save.isPending,
    busy: save.isPending || remove.isPending,
    invalid,
    failure: save.error ?? remove.error,
    submit: (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!form.company.trim() || !form.title.trim()) {
        setInvalid('Enter a company and a job title.');
        return;
      }
      setInvalid(null);
      const stored =
        editId === null
          ? undefined
          : queryClient.getQueryData<ApplicationDetailsResponse>(
              applicationKeys.detail(editId),
            );
      const draft = stored
        ? rebaseDraft(form, read, applicationToDraft(stored.application))
        : form;
      save.mutate({ id: editId, input: draftToRequest(draft) });
    },
    confirmDelete: () => {
      if (editId === null) return;
      const question = `Delete the application at ${form.company} (${form.title})? This cannot be undone.`;
      if (!window.confirm(question)) return;
      remove.mutate(editId);
    },
  };
}
