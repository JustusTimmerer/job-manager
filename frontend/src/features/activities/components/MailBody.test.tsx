import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { LINK_FAILED } from '../../../shared/logic/linkEvents';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { anActivity } from '../testing/builders';
import { mailWithHiddenLinks } from '../testing/hiddenLinks';
import { MailBody } from './MailBody';

const mail = anActivity({
  id: 5,
  kind: 'email',
  title: 'Einladung',
  body: 'Hallo',
  hasHtml: true,
});

describe('MailBody', () => {
  it('reads the formatted mail only when the user asks for it', async () => {
    let reads = 0;
    server.use(
      http.get('/api/activities/5/html', async () => {
        reads++;
        await delay(30);
        return HttpResponse.json({ html: '<p>Hallo <b>Alex</b></p>' });
      }),
    );
    renderWithProviders(<MailBody activity={mail} />);
    expect(screen.getByText('Hallo')).toBeVisible();
    expect(reads).toBe(0);

    await userEvent.click(screen.getByRole('button', { name: 'Formatted' }));

    expect(screen.getByText('Loading…')).toBeVisible();
    const frame = await screen.findByTitle('Mail: Einladung');
    expect(frame.getAttribute('srcdoc')).toContain('<b>Alex</b>');
    expect(reads).toBe(1);
  });

  it('says why a mail that keeps making link elements shows no frame', async () => {
    server.use(
      http.get('/api/activities/5/html', () =>
        HttpResponse.json({ html: mailWithHiddenLinks(3) }),
      ),
    );
    renderWithProviders(<MailBody activity={mail} />);

    await userEvent.click(screen.getByRole('button', { name: 'Formatted' }));

    expect(
      await screen.findByText('This mail cannot be shown formatted. Use Text.'),
    ).toBeVisible();
    expect(screen.queryByTitle('Mail: Einladung')).toBeNull();
  });

  it('says which view of the mail is shown', async () => {
    server.use(
      http.get('/api/activities/5/html', () =>
        HttpResponse.json({ html: '<p>Hi</p>' }),
      ),
    );
    renderWithProviders(<MailBody activity={mail} />);
    const text = screen.getByRole('button', { name: 'Text' });
    const formatted = screen.getByRole('button', { name: 'Formatted' });
    expect(text).toHaveAttribute('aria-pressed', 'true');
    expect(formatted).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(formatted);

    expect(formatted).toHaveAttribute('aria-pressed', 'true');
    expect(text).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows why the formatted mail failed and reads it on retry', async () => {
    let attempts = 0;
    server.use(
      http.get('/api/activities/5/html', () => {
        attempts++;
        return attempts === 1
          ? HttpResponse.json({ detail: 'Gone.' }, { status: 404 })
          : HttpResponse.json({ html: '<p>Hi</p>' });
      }),
    );
    renderWithProviders(<MailBody activity={mail} />);

    await userEvent.click(screen.getByRole('button', { name: 'Formatted' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'The formatted mail could not be loaded. Gone.',
    );
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByTitle('Mail: Einladung')).toBeVisible();
  });

  it('keeps scripts, pop-ups and navigation out of the mail frame', async () => {
    server.use(
      http.get('/api/activities/5/html', () =>
        HttpResponse.json({ html: '<p>Hi</p>' }),
      ),
    );
    renderWithProviders(<MailBody activity={mail} />);

    await userEvent.click(screen.getByRole('button', { name: 'Formatted' }));

    expect(await screen.findByTitle('Mail: Einladung')).toHaveAttribute(
      'sandbox',
      'allow-same-origin',
    );
  });

  it('keeps the frame on a link to the app and does not open the app', async () => {
    const opened: unknown[] = [];
    const failures: unknown[] = [];
    document.addEventListener(LINK_FAILED, (event) =>
      failures.push(event instanceof CustomEvent ? event.detail : null),
    );
    server.use(
      http.get('/api/activities/5/html', () =>
        HttpResponse.json({ html: '<p>Hi</p>' }),
      ),
      http.post('/api/open-external', async ({ request }) => {
        opened.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(<MailBody activity={mail} />);
    await userEvent.click(screen.getByRole('button', { name: 'Formatted' }));
    const frame = await screen.findByTitle('Mail: Einladung');
    if (!(frame instanceof HTMLIFrameElement) || !frame.contentDocument)
      throw new Error('The mail frame has no document.');
    const appLink = `${window.location.origin}/api/info`;
    frame.contentDocument.body.innerHTML = `<a href="${appLink}">App</a>`;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    frame.contentDocument.querySelector('a')?.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(failures).toEqual([
      'This link leads to Job Manager itself, so it does not open from a mail.',
    ]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(opened).toEqual([]);
  });

  it('passes an Escape inside the formatted mail on to the page', async () => {
    server.use(
      http.get('/api/activities/5/html', () =>
        HttpResponse.json({ html: '<p>Hi</p>' }),
      ),
    );
    const keys: string[] = [];
    window.addEventListener('keydown', (event) => keys.push(event.key), {
      once: true,
    });
    renderWithProviders(<MailBody activity={mail} />);
    await userEvent.click(screen.getByRole('button', { name: 'Formatted' }));
    const frame = await screen.findByTitle('Mail: Einladung');
    if (!(frame instanceof HTMLIFrameElement) || !frame.contentDocument)
      throw new Error('The mail frame has no document.');

    frame.contentDocument.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );

    expect(keys).toEqual(['Escape']);
  });

  it('offers no formatted view for a mail without HTML', () => {
    renderWithProviders(<MailBody activity={{ ...mail, hasHtml: false }} />);

    expect(screen.queryByRole('button', { name: 'Formatted' })).toBeNull();
  });

  it('folds a long text and unfolds it on request', async () => {
    const lines = Array.from({ length: 8 }, (_, index) => `Line ${index + 1}`);
    renderWithProviders(
      <MailBody activity={{ ...mail, body: lines.join('\n') }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    expect(screen.getByRole('button', { name: 'Show less' })).toBeVisible();
  });

  it('does not fold a short text', () => {
    renderWithProviders(<MailBody activity={mail} />);

    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });
});
