import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { settingsApi } from '../api';
import type { OutlookAddinResponse } from '../types';
import { settingsKeys } from './settingsKeys';

export function useOutlookAddin() {
  return useQuery({
    queryKey: settingsKeys.outlookAddin,
    queryFn: ({ signal }) => settingsApi.outlookAddin(signal),
  });
}

// After a failure, a fresh read shows whether the registration changed.
export function useSwitchOutlookAddin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => settingsApi.switchOutlookAddin({ on }),
    onSuccess: (addin) =>
      queryClient.setQueryData<OutlookAddinResponse>(
        settingsKeys.outlookAddin,
        addin,
      ),
    onError: () =>
      queryClient.invalidateQueries({ queryKey: settingsKeys.outlookAddin }),
  });
}
