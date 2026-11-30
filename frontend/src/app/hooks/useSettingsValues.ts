import {
  parseColumnWidths,
  parseSort,
} from '../../features/applications/logic/columnSettings';
import {
  usePendingSetting,
  useSettings,
} from '../../features/settings/hooks/useSettings';
import { parsePreferredLocations } from '../../features/settings/logic/preferredLocations';
import { parseTheme } from '../../features/settings/logic/theme';

// Stored settings that cannot be read fall back to the defaults. A save of
// one setting before the others are read would overwrite them with the
// defaults, so changing them waits until the read succeeds.
export function useSettingsValues() {
  const query = useSettings();
  const unavailable = query.isSuccess
    ? null
    : query.isError
      ? 'The settings could not be loaded.'
      : 'The settings are loading.';
  const pendingSort = usePendingSetting('sort');
  const pendingWidths = usePendingSetting('columnWidths');
  const stored = query.data ?? {};
  return {
    query,
    unavailable,
    sort: parseSort(pendingSort ? pendingSort.value : stored.sort),
    columnWidths: parseColumnWidths(
      pendingWidths ? pendingWidths.value : stored.columnWidths,
    ),
    preferredLocations: parsePreferredLocations(stored.preferredLocations),
    theme: parseTheme(stored.theme),
  };
}
