import { act, renderHook, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type { JobCapture } from '../../features/applications/types';
import { aPendingMail } from '../../features/mail/testing/builders';
import type { PendingMailResponse } from '../../features/mail/types';
import { watchDatabaseReplacement } from '../../shared/api/databaseGeneration';
import { deferred } from '../../shared/testing/deferred';
import { FakeEventSource } from '../../shared/testing/eventSource';
import { createWrapper } from '../../shared/testing/render';
import { server } from '../../shared/testing/server';
import { useDialogQueue } from './useDialogQueue';

const noContent = () => new HttpResponse(null, { status: 204 });

function servePendingItemsInOrder(
  jobAds: JobCapture[] = [],
  mails: PendingMailResponse[] = [],
  firstJobAdTake?: Promise<unknown>,
) {
  const takes = { jobAds: 0, mails: 0 };
  server.use(
    http.post('/api/captures/take', async () => {
      takes.jobAds++;
      if (takes.jobAds === 1 && firstJobAdTake) await firstJobAdTake;
      const next = jobAds.shift();
      return next ? HttpResponse.json(next) : noContent();
    }),
    http.post('/api/mail-captures/take', () => {
      takes.mails++;
      const next = mails.shift();
      return next ? HttpResponse.json(next) : noContent();
    }),
  );
  return takes;
}

function renderQueue(onError = vi.fn()) {
  return renderHook(() => useDialogQueue(onError), {
    wrapper: createWrapper(),
  });
}

function openKey(dialog: { key: number } | null) {
  if (!dialog) throw new Error('No dialog is open.');
  return dialog.key;
}

const contoso: JobCapture = {
  company: 'Contoso GmbH',
  title: 'Senior .NET Developer',
};

describe('useDialogQueue', () => {
  it('shows one dialog at a time and opens a waiting one after a close', async () => {
    const takes = servePendingItemsInOrder();
    const { result } = renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));

    act(() => result.current.open({ type: 'settings' }));
    act(() =>
      result.current.open({ type: 'entry', date: new Date(2026, 9, 8) }),
    );
    expect(result.current.dialog?.type).toBe('settings');

    act(() => result.current.close(openKey(result.current.dialog)));

    expect(result.current.dialog?.type).toBe('entry');
    expect(takes.jobAds).toBe(1);
  });

  it('ignores a close that names another dialog', async () => {
    const takes = servePendingItemsInOrder();
    const { result } = renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));
    act(() => result.current.open({ type: 'settings' }));
    const key = openKey(result.current.dialog);

    act(() => result.current.close(key + 1));

    expect(result.current.dialog?.key).toBe(key);
  });

  it('replaces only the dialog that the request names', async () => {
    const takes = servePendingItemsInOrder();
    const { result } = renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));
    act(() => result.current.open({ type: 'settings' }));
    const key = openKey(result.current.dialog);

    act(() =>
      result.current.replace(key + 1, { type: 'entry', date: new Date() }),
    );
    expect(result.current.dialog?.type).toBe('settings');

    act(() => result.current.replace(key, { type: 'entry', date: new Date() }));
    expect(result.current.dialog?.type).toBe('entry');
    expect(result.current.dialog?.key).not.toBe(key);
  });

  it('opens a waiting job ad in the editor before a waiting mail', async () => {
    const takes = servePendingItemsInOrder([contoso], [aPendingMail()]);
    const { result } = renderQueue();

    await waitFor(() =>
      expect(result.current.dialog).toMatchObject({
        type: 'editor',
        state: { mode: 'create', initial: contoso, fromExtension: true },
      }),
    );
    expect(takes.mails).toBe(0);
  });

  it('opens a waiting mail when no job ad waits', async () => {
    servePendingItemsInOrder([], [aPendingMail({ id: 'mail-7' })]);
    const { result } = renderQueue();

    await waitFor(() =>
      expect(result.current.dialog).toMatchObject({
        type: 'mail',
        mail: { id: 'mail-7' },
      }),
    );
  });

  it('takes the next item after the last dialog closes', async () => {
    const jobAds: JobCapture[] = [];
    const takes = servePendingItemsInOrder(jobAds);
    const { result } = renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));
    act(() => result.current.open({ type: 'settings' }));
    jobAds.push(contoso);

    act(() => result.current.close(openKey(result.current.dialog)));

    await waitFor(() => expect(result.current.dialog?.type).toBe('editor'));
  });

  it('lets an event wait while a dialog is open', async () => {
    const takes = servePendingItemsInOrder();
    const { result } = renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));
    act(() => result.current.open({ type: 'settings' }));

    act(() => FakeEventSource.emit('capture'));
    await delay(20);

    expect(takes.jobAds).toBe(1);
  });

  it('runs a check requested during a take once, right after it', async () => {
    const firstTake = deferred();
    const takes = servePendingItemsInOrder([], [], firstTake.promise);
    renderQueue();

    act(() => FakeEventSource.emit('capture'));
    act(() => FakeEventSource.emit('capture'));
    firstTake.resolve(undefined);

    await waitFor(() => expect(takes.mails).toBe(2));
    await delay(20);
    expect(takes.jobAds).toBe(2);
  });

  it('takes what arrived during a reconnect of the event stream', async () => {
    const takes = servePendingItemsInOrder();
    renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));

    act(() => FakeEventSource.emit('open'));
    await delay(20);
    expect(takes.jobAds).toBe(1);

    act(() => FakeEventSource.emit('open'));
    await waitFor(() => expect(takes.jobAds).toBe(2));
  });

  it('reports a take that failed', async () => {
    server.use(
      http.post('/api/captures/take', () =>
        HttpResponse.json(
          { title: 'Service Unavailable', detail: 'The server is busy.' },
          { status: 503 },
        ),
      ),
    );
    const onError = vi.fn();
    renderQueue(onError);

    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(
        expect.stringContaining('The server is busy.'),
      ),
    );
  });

  it('reports a replaced database when the stream names another one', async () => {
    const takes = servePendingItemsInOrder();
    const replaced = vi.fn();
    watchDatabaseReplacement(replaced);
    renderQueue();
    await waitFor(() => expect(takes.mails).toBe(1));

    act(() => FakeEventSource.emit('database', 'first'));
    act(() => FakeEventSource.emit('mail'));
    await waitFor(() => expect(takes.mails).toBe(2));
    act(() => FakeEventSource.emit('database', 'first'));
    expect(replaced).not.toHaveBeenCalled();
    act(() => FakeEventSource.emit('database', 'second'));

    expect(replaced).toHaveBeenCalledTimes(1);
  });
});
