import { useState } from 'react';

import {
  useSetStage,
  useSetStatus,
} from '../../features/applications/hooks/useApplicationChanges';
import {
  STAGE_LABELS,
  STATUS_LABELS,
} from '../../features/applications/logic/labels';
import type {
  ApplicationResponse,
  Stage,
  Status,
} from '../../features/applications/types';
import { useSaveSetting } from '../../features/settings/hooks/useSettings';
import { useAnnounce } from '../../shared/hooks/useAnnounce';
import { errorMessage } from '../../shared/logic/errors';
import { useRefreshSchedule } from './useRefreshSchedule';

// Status and stage changes in a row, and saves of the column layout. A failed
// row change shows at its row, a failed layout save above the table.
export function useListChanges(applications: ApplicationResponse[]) {
  const announce = useAnnounce();
  const refreshSchedule = useRefreshSchedule();
  const setStatus = useSetStatus();
  const setStage = useSetStage();
  const saveSetting = useSaveSetting();
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [layoutError, setLayoutError] = useState<string | null>(null);

  const companyOf = (id: number) =>
    applications.find((application) => application.id === id)?.company ??
    'The application';
  const clearRowError = (id: number) =>
    setRowErrors(({ [id]: _cleared, ...others }) => others);
  // Each change settles by itself. Callbacks given to `mutate` run only for
  // the latest call, so an earlier change would lose its message.
  const settle = (
    change: Promise<unknown>,
    id: number,
    what: string,
    message: string,
  ) =>
    void change.then(
      () => {
        announce(message);
        refreshSchedule();
      },
      (failure: unknown) =>
        setRowErrors((errors) => ({
          ...errors,
          [id]: `${companyOf(id)}: ${what} could not be changed. ${errorMessage(failure)}`,
        })),
    );

  return {
    rowErrors,
    clearRowError,
    layoutError,
    dismissLayoutError: () => setLayoutError(null),
    changeStatus: (id: number, status: Status) => {
      clearRowError(id);
      settle(
        setStatus.mutateAsync({ id, status }),
        id,
        'the status',
        `${companyOf(id)}: status ${STATUS_LABELS[status]}.`,
      );
    },
    changeStage: (id: number, stage: Stage | null) => {
      clearRowError(id);
      settle(
        setStage.mutateAsync({ id, stage }),
        id,
        'the stage',
        `${companyOf(id)}: ${stage ? `stage ${STAGE_LABELS[stage]}` : 'stage cleared'}.`,
      );
    },
    saveLayout: (key: string, value: unknown) => {
      setLayoutError(null);
      saveSetting.mutate(
        { key, value },
        {
          onError: (failure) =>
            setLayoutError(
              `Could not save the ${key} setting: ${errorMessage(failure)}`,
            ),
        },
      );
    },
  };
}
