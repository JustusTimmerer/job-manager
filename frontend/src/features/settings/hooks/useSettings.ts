import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { settingsApi } from '../api';
import type { ThemeSetting } from '../logic/theme';
import { settingsKeys } from './settingsKeys';

type Settings = Record<string, unknown>;

interface SettingChange {
  key: string;
  value: unknown;
}

export interface SettingsValues {
  preferredLocations: string[];
  theme: ThemeSetting;
}

export function useSettings() {
  return useQuery({
    queryKey: settingsKeys.all,
    queryFn: ({ signal }) => settingsApi.settings(signal),
  });
}

// Each save sends the whole value. The saves run one after another, so the
// value that the server stores last is the newest.
export function useSaveSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: settingsKeys.changes,
    scope: { id: 'settings-changes' },
    mutationFn: ({ key, value }: SettingChange) =>
      settingsApi.saveSetting(key, value),
    onSuccess: async (_answer, { key, value }) => {
      if (queryClient.getQueryData(settingsKeys.all) === undefined)
        await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
      else
        queryClient.setQueryData<Settings>(
          settingsKeys.all,
          (settings) => settings && { ...settings, [key]: value },
        );
    },
  });
}

// The dialog saves two settings. After a failure, a fresh read shows which
// of them the server holds.
export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: settingsKeys.dialogSave,
    mutationFn: async (values: SettingsValues) => {
      await settingsApi.saveSetting(
        'preferredLocations',
        values.preferredLocations,
      );
      await settingsApi.saveSetting('theme', values.theme);
    },
    onSuccess: (_answer, values) =>
      queryClient.setQueryData<Settings>(
        settingsKeys.all,
        (settings) => settings && { ...settings, ...values },
      ),
    onError: () =>
      queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}

const isSettingChange = (value: unknown): value is SettingChange =>
  typeof value === 'object' && value !== null && 'key' in value;

export function usePendingSetting(key: string): { value: unknown } | undefined {
  const change = useMutationState({
    filters: { mutationKey: settingsKeys.changes, status: 'pending' },
    select: (mutation) => mutation.state.variables,
  })
    .filter(isSettingChange)
    .filter((candidate) => candidate.key === key)
    .at(-1);
  return change && { value: change.value };
}
