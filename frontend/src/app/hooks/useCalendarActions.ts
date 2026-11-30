import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import { useSetActivityDone } from '../../features/activities/hooks/useActivityChanges';
import type { AgendaItemResponse } from '../../features/activities/types';
import type { ApplicationResponse } from '../../features/applications/types';
import { useAnnounce } from '../../shared/hooks/useAnnounce';
import { errorMessage } from '../../shared/logic/errors';
import type { useDialogQueue } from './useDialogQueue';
import { useRefreshSchedule } from './useRefreshSchedule';

// A new entry needs a loaded application to belong to. A failure of either
// action shows in the calendar.
export function useCalendarActions(
  applicationsQuery: UseQueryResult<ApplicationResponse[]>,
  applications: ApplicationResponse[],
  dialogs: ReturnType<typeof useDialogQueue>,
) {
  const announce = useAnnounce();
  const refreshSchedule = useRefreshSchedule();
  const setDone = useSetActivityDone();
  const [error, setError] = useState<string | null>(null);

  return {
    error,
    dismissError: () => setError(null),
    createEntry: (date: Date) => {
      setError(null);
      if (!applicationsQuery.isSuccess)
        setError('The applications are not loaded yet.');
      else if (applications.length === 0)
        setError(
          'Add an application first. Calendar entries always belong to an application.',
        );
      else dialogs.open({ type: 'entry', date });
    },
    toggleDone: (item: AgendaItemResponse, done: boolean) => {
      setError(null);
      void setDone.mutateAsync({ id: item.id, done }).then(
        () => {
          announce(`${item.title}: ${done ? 'done' : 'open again'}.`);
          refreshSchedule();
        },
        (failure: unknown) =>
          setError(
            `${item.title} could not be marked as ${done ? 'done' : 'open'}. ${errorMessage(failure)}`,
          ),
      );
    },
  };
}
