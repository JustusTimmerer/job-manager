import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { createWrapper } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { anActivity } from '../../activities/testing/builders';
import { aPendingMail } from '../testing/builders';
import type { PendingMailResponse } from '../types';
import { useMailAttach } from './useMailAttach';

function renderAttach(mail: PendingMailResponse) {
  return renderHook(
    () =>
      useMailAttach(
        mail,
        () => undefined,
        () => undefined,
      ),
    { wrapper: createWrapper() },
  );
}

function captureAttach(applicationId: number) {
  const sent = deferred<unknown>();
  server.use(
    http.post('/api/mail-captures/mail-1/attach', async ({ request }) => {
      sent.resolve(await request.json());
      return HttpResponse.json({
        applicationId,
        activity: anActivity({ applicationId }),
      });
    }),
    http.get('/api/mail-captures', () => HttpResponse.json([])),
  );
  return sent.promise;
}

const suggestion = (applicationId: number, score: number) => ({
  applicationId,
  score,
  reason: 'Matches mail domain',
});

describe('useMailAttach', () => {
  it('preselects the strongest suggestion from the threshold on', () => {
    const { result } = renderAttach(
      aPendingMail({ suggestions: [suggestion(7, 40)] }),
    );

    expect(result.current.choice).toEqual({ type: 'existing', id: 7 });
  });

  it('preselects nothing below the threshold', () => {
    const { result } = renderAttach(
      aPendingMail({ suggestions: [suggestion(7, 39)] }),
    );

    expect(result.current.choice).toBeNull();
  });

  it('skips a stronger suggestion that already holds the mail', () => {
    const { result } = renderAttach(
      aPendingMail({
        suggestions: [suggestion(3, 160), suggestion(7, 60)],
        attachedTo: [3],
      }),
    );

    expect(result.current.choice).toEqual({ type: 'existing', id: 7 });
  });

  it('says why Attach waits for each missing part', () => {
    const { result } = renderAttach(aPendingMail());
    expect(result.current.attachUnavailable).toBe('Choose an application.');

    act(() => result.current.setChoice({ type: 'new' }));
    act(() => result.current.setNewTitle('   '));
    expect(result.current.attachUnavailable).toBe(
      'Enter a company and a job title.',
    );

    act(() => result.current.setNewTitle('Senior .NET Developer'));
    expect(result.current.attachUnavailable).toBeNull();
  });

  it('makes Attach unavailable for an application that holds the mail', () => {
    const { result } = renderAttach(aPendingMail({ attachedTo: [3] }));

    act(() => result.current.setChoice({ type: 'existing', id: 3 }));

    expect(result.current.attachUnavailable).toBe(
      'The mail is already attached to this application.',
    );
  });

  it('makes Attach unavailable while the mail is being discarded', async () => {
    const answer = deferred();
    server.use(
      http.delete('/api/mail-captures/mail-1', async () => {
        await answer.promise;
        return new HttpResponse(null, { status: 204 });
      }),
      http.get('/api/mail-captures', () => HttpResponse.json([])),
    );
    const { result } = renderAttach(
      aPendingMail({ suggestions: [suggestion(7, 60)] }),
    );

    act(() => result.current.discard());

    await waitFor(() =>
      expect(result.current.attachUnavailable).toBe(
        'The mail is being discarded.',
      ),
    );
    answer.resolve(undefined);
    await waitFor(() => expect(result.current.discarding).toBe(false));
  });

  it('sends the chosen application and leaves out an unchosen status', async () => {
    const sent = captureAttach(7);
    const { result } = renderAttach(
      aPendingMail({ suggestions: [suggestion(7, 60)] }),
    );

    act(() => result.current.setStage('interview1'));
    act(() => result.current.attach());

    expect(await sent).toEqual({
      applicationId: 7,
      stage: 'interview1',
      direction: 'incoming',
    });
  });

  it('sends the company and the title for a new application', async () => {
    const sent = captureAttach(9);
    const { result } = renderAttach(aPendingMail());

    act(() => result.current.setChoice({ type: 'new' }));
    act(() => result.current.setNewCompany('Contoso GmbH'));
    act(() => result.current.attach());

    expect(await sent).toEqual({
      newCompany: 'Contoso GmbH',
      newTitle: 'Termin bestätigt',
      direction: 'incoming',
    });
  });
});
