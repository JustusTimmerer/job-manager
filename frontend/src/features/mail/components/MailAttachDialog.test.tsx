import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { moveFocusToThePage } from '../../../shared/testing/focus';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { anApplication } from '../../applications/testing/builders';
import { aPendingMail } from '../testing/builders';
import type { PendingMailResponse } from '../types';
import { MailAttachDialog } from './MailAttachDialog';

const contoso = anApplication();
const fabrikam = anApplication({
  id: 2,
  company: 'Fabrikam AG',
  title: 'Backend Engineer',
});

function renderDialog(mail: PendingMailResponse = aPendingMail()) {
  const onAttached = vi.fn();
  const onDiscarded = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(
    <MailAttachDialog
      mail={mail}
      applications={[contoso, fabrikam]}
      onAttached={onAttached}
      onDiscarded={onDiscarded}
      onClose={onClose}
    />,
  );
  return { onAttached, onDiscarded, onClose };
}

const option = (name: RegExp) => screen.getByRole('radio', { name });
const attachButton = () => screen.getByRole('button', { name: 'Attach' });

function serveAttach() {
  let sent: unknown = null;
  server.use(
    http.post('/api/mail-captures/mail-1/attach', async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ applicationId: 1, activity: {} });
    }),
    http.get('/api/mail-captures', () => HttpResponse.json([])),
  );
  return () => sent;
}

describe('MailAttachDialog', () => {
  it('preselects a strong suggestion', () => {
    renderDialog(
      aPendingMail({
        suggestions: [
          { applicationId: 2, score: 40, reason: 'Matches subject' },
        ],
      }),
    );

    expect(option(/Fabrikam AG/)).toBeChecked();
    expect(attachButton()).toBeEnabled();
  });

  it('names the choice and each of its lists as a group', () => {
    renderDialog(
      aPendingMail({
        suggestions: [
          { applicationId: 2, score: 40, reason: 'Matches subject' },
        ],
      }),
    );

    const choice = screen.getByRole('group', { name: 'Attach to' });
    expect(within(choice).getAllByRole('radio')).toHaveLength(3);
    const suggested = screen.getByRole('group', { name: 'Suggested' });
    expect(within(suggested).getByRole('radio')).toHaveAccessibleName(
      /Fabrikam AG/,
    );
    const all = screen.getByRole('group', { name: 'All applications' });
    expect(within(all).getByRole('radio')).toHaveAccessibleName(/Contoso GmbH/);
  });

  it('preselects nothing for a weak suggestion', () => {
    renderDialog(
      aPendingMail({
        suggestions: [
          { applicationId: 2, score: 39, reason: 'Matches mail text' },
        ],
      }),
    );

    expect(option(/Fabrikam AG/)).not.toBeChecked();
    expect(attachButton()).toBeDisabled();
    expect(attachButton()).toHaveAccessibleDescription(
      'Choose an application.',
    );
  });

  it('attaches the mail to the chosen application with the chosen changes', async () => {
    const sent = serveAttach();
    const { onAttached } = renderDialog();

    await userEvent.click(option(/Contoso GmbH/));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Also change the status to' }),
      'Rejected',
    );
    await userEvent.click(attachButton());

    await waitFor(() => expect(onAttached).toHaveBeenCalledWith(1));
    expect(sent()).toEqual({
      applicationId: 1,
      status: 'rejected',
      direction: 'incoming',
    });
  });

  it('creates a new application from the sender and the subject', async () => {
    const sent = serveAttach();
    renderDialog(aPendingMail({ fromName: 'Northwind Recruiting' }));

    await userEvent.click(option(/New application/));
    expect(screen.getByRole('textbox', { name: 'Company *' })).toHaveValue(
      'Northwind',
    );
    await userEvent.click(attachButton());

    await waitFor(() =>
      expect(sent()).toEqual({
        newCompany: 'Northwind',
        newTitle: 'Termin bestätigt',
        direction: 'incoming',
      }),
    );
  });

  it('needs a company and a title for a new application', async () => {
    renderDialog();

    await userEvent.click(option(/New application/));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Job title *' }));

    expect(attachButton()).toBeDisabled();
    expect(attachButton()).toHaveAccessibleDescription(
      'Enter a company and a job title.',
    );
  });

  it('shows why attaching failed and keeps the choice', async () => {
    server.use(
      http.post('/api/mail-captures/mail-1/attach', () =>
        HttpResponse.json(
          { detail: 'This mail is already attached to this application.' },
          { status: 409 },
        ),
      ),
    );
    const { onAttached } = renderDialog();

    await userEvent.click(option(/Contoso GmbH/));
    await userEvent.click(attachButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This mail is already attached to this application.',
    );
    expect(option(/Contoso GmbH/)).toBeChecked();
    expect(onAttached).not.toHaveBeenCalled();
  });

  it('moves the focus from the page to the reason of a failed attach', async () => {
    const answer = deferred();
    server.use(
      http.post('/api/mail-captures/mail-1/attach', async () => {
        await answer.promise;
        return HttpResponse.json(
          { detail: 'This mail is already attached to this application.' },
          { status: 409 },
        );
      }),
    );
    renderDialog();
    await userEvent.click(option(/Contoso GmbH/));
    await userEvent.click(attachButton());

    moveFocusToThePage();
    answer.resolve(undefined);

    expect(await screen.findByRole('alert')).toHaveFocus();
  });

  it('names the applications that already hold the mail', () => {
    renderDialog(aPendingMail({ attachedTo: [2] }));

    expect(
      screen.getByText('Already attached to: Fabrikam AG – Backend Engineer'),
    ).toBeVisible();
  });

  it('preselects no application that already holds the mail', () => {
    renderDialog(
      aPendingMail({
        attachedTo: [2],
        suggestions: [
          { applicationId: 2, score: 100, reason: 'Matches subject' },
          { applicationId: 1, score: 60, reason: 'Matches mail domain' },
        ],
      }),
    );

    expect(option(/Contoso GmbH/)).toBeChecked();
    expect(option(/Fabrikam AG/)).not.toBeChecked();
  });

  it('makes Attach unavailable for an application that holds the mail', async () => {
    renderDialog(aPendingMail({ attachedTo: [2] }));

    await userEvent.click(option(/Fabrikam AG/));

    expect(attachButton()).toBeDisabled();
    expect(attachButton()).toHaveAccessibleDescription(
      'The mail is already attached to this application.',
    );
  });

  it('lets the mail wait without a request', async () => {
    const requests: string[] = [];
    const record = ({ request }: { request: Request }) => {
      requests.push(`${request.method} ${new URL(request.url).pathname}`);
    };
    server.events.on('request:start', record);
    server.use(
      http.delete(
        '/api/mail-captures/mail-1',
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.post('/api/mail-captures/mail-1/attach', () =>
        HttpResponse.json({ applicationId: 1, activity: {} }),
      ),
      http.get('/api/mail-captures', () => HttpResponse.json([])),
    );
    const { onClose } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    server.events.removeListener('request:start', record);

    expect(onClose).toHaveBeenCalled();
    expect(requests).toEqual([]);
  });

  it('says why Discard waits while the mail is being attached', async () => {
    const answer = deferred();
    server.use(
      http.post('/api/mail-captures/mail-1/attach', async () => {
        await answer.promise;
        return HttpResponse.json({ applicationId: 2, activity: {} });
      }),
      http.get('/api/mail-captures', () => HttpResponse.json([])),
    );
    renderDialog(
      aPendingMail({
        suggestions: [
          { applicationId: 2, score: 40, reason: 'Matches subject' },
        ],
      }),
    );

    await userEvent.click(attachButton());

    const discard = screen.getByRole('button', { name: 'Discard' });
    expect(discard).toBeDisabled();
    expect(discard).toHaveAccessibleDescription('The mail is being attached.');
    expect(screen.getByText('The mail is being attached.')).toBeVisible();
    answer.resolve(undefined);
  });

  it('discards the mail and announces it', async () => {
    let discarded = false;
    server.use(
      http.delete('/api/mail-captures/mail-1', () => {
        discarded = true;
        return new HttpResponse(null, { status: 204 });
      }),
      http.get('/api/mail-captures', () => HttpResponse.json([])),
    );
    const { onDiscarded } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));

    await waitFor(() => expect(onDiscarded).toHaveBeenCalled());
    expect(discarded).toBe(true);
    expect(
      screen.getByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Termin bestätigt: mail discarded.');
  });

  it('shows why a discard failed and stays open', async () => {
    server.use(
      http.delete('/api/mail-captures/:id', () =>
        HttpResponse.json(
          { title: 'Internal Server Error', status: 500 },
          { status: 500 },
        ),
      ),
    );
    const { onDiscarded, onClose } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Internal Server Error',
    );
    expect(onDiscarded).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('filters the other applications by the search', async () => {
    renderDialog();

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search applications' }),
      'fabri',
    );

    expect(screen.getByRole('radio', { name: /Fabrikam AG/ })).toBeVisible();
    expect(screen.queryByRole('radio', { name: /Contoso GmbH/ })).toBeNull();
  });
});
