import { afterEach, describe, expect, it, vi } from 'vitest';

import indexHtml from '../../../../index.html?raw';
import { applyTheme, parseTheme } from './theme';

const firstPaintScript = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1];

function paintFirst(systemIsDark: boolean) {
  if (firstPaintScript === undefined) {
    throw new Error('index.html has no inline script.');
  }
  document.documentElement.removeAttribute('data-theme');
  const script = document.createElement('script');
  const matchMediaOfTheScriptWindow =
    'window.matchMedia = () => ({ matches: ' + String(systemIsDark) + ' });';
  script.textContent = matchMediaOfTheScriptWindow + firstPaintScript;
  document.head.append(script);
  script.remove();
  return document.documentElement.getAttribute('data-theme');
}

const keptMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

function showSystemTheme(dark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: dark,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

describe('theme', () => {
  it('reads only the known themes', () => {
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('blue')).toBe('system');
    expect(parseTheme(null)).toBe('system');
  });

  it('applies a theme to the document and remembers it for the next start', () => {
    applyTheme('dark');

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('jobmanager.theme')).toBe('dark');

    applyTheme('system');

    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('applies a theme without storage and records the failure', () => {
    const failure = new DOMException('Storage is off.', 'SecurityError');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw failure;
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    applyTheme('dark');

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(warn).toHaveBeenCalledWith(
      'The theme could not be kept for the first paint.',
      failure,
    );
  });
});

describe('the first paint in index.html', () => {
  afterEach(() => {
    if (keptMatchMedia) {
      Object.defineProperty(window, 'matchMedia', keptMatchMedia);
    }
    localStorage.clear();
  });

  it.each([
    ['dark', false],
    ['light', true],
    ['system', true],
    ['system', false],
  ] as const)(
    'paints the kept theme %s as the app does, on a dark system: %s',
    async (setting, systemIsDark) => {
      showSystemTheme(systemIsDark);
      vi.resetModules();
      const theme = await import('./theme');
      theme.applyTheme(setting);
      const applied = document.documentElement.getAttribute('data-theme');

      expect(paintFirst(systemIsDark)).toBe(applied);
    },
  );
});
