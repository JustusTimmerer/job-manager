import { useEffect } from 'react';

import {
  applyTheme,
  type ThemeSetting,
} from '../../features/settings/logic/theme';

export function useThemeSync(theme: ThemeSetting, loaded: boolean) {
  useEffect(() => {
    if (loaded) applyTheme(theme);
  }, [loaded, theme]);
}
