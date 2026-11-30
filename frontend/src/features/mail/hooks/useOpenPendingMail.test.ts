import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { createWrapper } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { aPendingMail } from '../testing/builders';
import { useOpenPendingMail } from './useOpenPendingMail';
import { usePendingMails } from './usePendingMails';

function serveList() {
  const counts = { reads: 0 };
  server.use(
    http.get('/api/mail-captures', () => {
      counts.reads++;
      return HttpResponse.json([]);
    }),
  );
  return counts;
}

function renderOpener(onOpen = vi.fn(), onError = vi.fn()) {
  return renderHook(
    () => ({
      list: usePendingMails(),
      opener: useOpenPendingMail(onOpen, onError),
    }),
    { wrapper: createWrapper() },
  );
}

describe('useOpenPendingMail', () => {
  it('hands over the mail that it read', async () => {
    serveList();
    const mail = aPendingMail({ id: 'mail-4' });
    server.use(
      http.get('/api/mail-captures/mail-4', () => HttpResponse.json(mail)),
    );
    const onOpen = vi.fn();
    const { result } = renderOpener(onOpen);

    await act(() => result.current.opener.open('mail-4'));

    expect(onOpen).toHaveBeenCalledWith(mail);
    expect(result.current.opener.opening).toBe(false);
  });

  it('reports a mail that no longer waits and reads the list again', async () => {
    const counts = serveList();
    server.use(
      http.get('/api/mail-captures/mail-4', () =>
        HttpResponse.json(
          { title: 'Not Found', detail: 'This mail is no longer waiting.' },
          { status: 404 },
        ),
      ),
    );
    const onError = vi.fn();
    const { result } = renderOpener(vi.fn(), onError);
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

    await act(() => result.current.opener.open('mail-4'));

    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining('This mail is no longer waiting.'),
    );
    await waitFor(() => expect(counts.reads).toBe(2));
  });
});
