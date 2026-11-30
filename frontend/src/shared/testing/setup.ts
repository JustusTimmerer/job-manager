import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';

import { forgetDatabaseGeneration } from '../api/databaseGeneration';
import { matchMediaOfThePage, showDarkPage } from './colorScheme';
import { FakeEventSource } from './eventSource';
import { server } from './server';

Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: matchMediaOfThePage,
});
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.setPointerCapture = () => undefined;
// jsdom has no top layer, so a modal dialog shows as an open one.
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  },
});

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});
beforeEach(() => {
  vi.stubGlobal('EventSource', FakeEventSource);
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  FakeEventSource.reset();
  forgetDatabaseGeneration();
  window.location.hash = '';
  showDarkPage(false);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(() => {
  server.close();
});
