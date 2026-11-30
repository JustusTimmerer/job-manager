import { useState } from 'react';

import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import { errorMessage } from '../../../shared/logic/errors';
import { isMailFile, leftOutFiles } from '../logic/mailFiles';
import type { ActivityResponse, CreateActivityRequest } from '../types';
import {
  useCreateActivity,
  useDeleteActivity,
  useImportMail,
  useSetActivityDone,
  useUpdateActivity,
} from './useActivityChanges';

export function useTimelineActions(
  applicationId: number,
  onChanged: () => void,
) {
  const announce = useAnnounce();
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const create = useCreateActivity();
  const update = useUpdateActivity();
  const setDone = useSetActivityDone();
  const remove = useDeleteActivity();
  const importMail = useImportMail();

  const succeeded = (message: string) => {
    announce(message);
    onChanged();
  };
  const report = (failure: unknown) => setError(errorMessage(failure));

  const importFiles = async (files: File[]) => {
    if (importing) {
      setError('Wait until the current import finishes.');
      return;
    }
    const mails = files.filter(isMailFile);
    if (mails.length === 0) {
      setError('Only mail files (.msg or .eml) can be added here.');
      return;
    }
    setImporting(true);
    setError(null);
    const leftOut = leftOutFiles(files);
    const failures: string[] = [];
    for (const file of mails) {
      try {
        await importMail.mutateAsync({ file, applicationId });
      } catch (failure) {
        failures.push(`${file.name}: ${errorMessage(failure)}`);
      }
    }
    setImporting(false);
    const problems = leftOut ? [leftOut, ...failures] : failures;
    if (problems.length > 0) setError(problems.join(' '));
    const added = mails.length - failures.length;
    if (added > 0)
      succeeded(added === 1 ? '1 mail added.' : `${added} mails added.`);
  };

  return {
    error,
    importing,
    deletingId: remove.isPending ? remove.variables.id : null,
    dismissError: () => setError(null),
    importFiles,
    add: async (input: CreateActivityRequest) => {
      await create.mutateAsync({ applicationId, input });
      succeeded(`${input.title} added.`);
    },
    save: async (activity: ActivityResponse, input: CreateActivityRequest) => {
      await update.mutateAsync({ id: activity.id, input });
      succeeded(`${input.title} saved.`);
    },
    toggleDone: (activity: ActivityResponse, done: boolean) =>
      void setDone
        .mutateAsync({ id: activity.id, done })
        .then(
          () =>
            succeeded(`${activity.title}: ${done ? 'done' : 'open again'}.`),
          report,
        ),
    remove: (activity: ActivityResponse) => {
      if (!window.confirm(`Delete "${activity.title}"? This cannot be undone.`))
        return;
      void remove
        .mutateAsync(activity)
        .then(() => succeeded(`${activity.title} deleted.`), report);
    },
    report,
  };
}
