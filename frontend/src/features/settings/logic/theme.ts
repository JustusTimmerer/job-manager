export type ThemeSetting = 'system' | 'light' | 'dark';

export const THEME_LABELS: Record<ThemeSetting, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

// The database holds the setting. This copy only lets index.html pick the
// theme before the first paint.
const CACHE_KEY = 'jobmanager.theme';

const pageDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let currentSetting: ThemeSetting = 'system';
let currentSystemDark: boolean | null = null;

export function parseTheme(value: unknown): ThemeSetting {
  return value === 'light' || value === 'dark' ? value : 'system';
}

function apply() {
  const dark =
    currentSetting === 'dark' ||
    (currentSetting === 'system' &&
      (currentSystemDark ?? pageDarkQuery.matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

pageDarkQuery.addEventListener('change', () => {
  if (currentSetting === 'system') apply();
});

// On Linux, a window that holds the light or dark theme hides the system
// theme from the page, so the window reports it as systemDark.
export function applyTheme(
  setting: ThemeSetting,
  systemDark: boolean | null = null,
) {
  currentSetting = setting;
  currentSystemDark = systemDark;
  apply();
  // Without storage, the first paint uses the system theme.
  try {
    localStorage.setItem(CACHE_KEY, setting);
  } catch (failure) {
    console.warn('The theme could not be kept for the first paint.', failure);
  }
}
