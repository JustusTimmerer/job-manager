import { waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { LINK_FAILED, LINK_OPENED } from '../../../shared/logic/linkEvents';
import { server } from '../../../shared/testing/server';
import { installExternalLinkHandler } from './externalLinks';

function mailFrame(html: string) {
  const frame = document.implementation.createHTMLDocument('mail');
  frame.body.innerHTML = html;
  installExternalLinkHandler(frame, { strict: true });
  return frame;
}

function click(element: Element | null) {
  if (element === null) throw new Error('The element is missing.');
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
}

function recordOpenedLinks() {
  const opened: unknown[] = [];
  server.use(
    http.post('/api/open-external', async ({ request }) => {
      opened.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return opened;
}

describe('installExternalLinkHandler in a mail', () => {
  it('opens an image-map area in the browser and keeps the frame', async () => {
    const opened = recordOpenedLinks();
    const frame = mailFrame(
      '<map name="m"><area href="https://jobs.example/area" coords="0,0,9,9"></map>',
    );

    const event = click(frame.querySelector('area'));

    expect(event.defaultPrevented).toBe(true);
    await waitFor(() =>
      expect(opened).toEqual([{ url: 'https://jobs.example/area' }]),
    );
  });

  it('opens the address of an SVG link', async () => {
    const opened = recordOpenedLinks();
    const frame = mailFrame(
      '<svg><a href="https://jobs.example/svg"><text>Job</text></a></svg>',
    );

    const event = click(frame.querySelector('text'));

    expect(event.defaultPrevented).toBe(true);
    await waitFor(() =>
      expect(opened).toEqual([{ url: 'https://jobs.example/svg' }]),
    );
  });

  function recordReports(frame: Document) {
    const reports: { type: string; message: unknown }[] = [];
    for (const type of [LINK_OPENED, LINK_FAILED])
      frame.addEventListener(type, (event) =>
        reports.push({
          type,
          message: event instanceof CustomEvent ? event.detail : null,
        }),
      );
    return reports;
  }

  it('opens a mail link in the mail program and says so', async () => {
    const opened = recordOpenedLinks();
    const frame = mailFrame('<a href="mailto:anna@contoso.example">Mail</a>');
    const reports = recordReports(frame);

    const event = click(frame.querySelector('a'));

    expect(event.defaultPrevented).toBe(true);
    await waitFor(() =>
      expect(reports).toEqual([
        { type: LINK_OPENED, message: 'Opened in your mail program.' },
      ]),
    );
    expect(opened).toEqual([{ url: 'mailto:anna@contoso.example' }]);
  });

  it.each([
    ['a phone link', 'tel:+494012345'],
    ['an address that does not parse', 'http://['],
  ])('says why %s does not open', async (_case, address) => {
    const opened = recordOpenedLinks();
    const frame = mailFrame(`<a href="${address}">Link</a>`);
    const reports = recordReports(frame);

    const event = click(frame.querySelector('a'));

    expect(event.defaultPrevented).toBe(true);
    expect(reports).toEqual([
      {
        type: LINK_FAILED,
        message: 'This link type cannot be opened from Job Manager.',
      },
    ]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(opened).toEqual([]);
  });

  it('jumps to a section inside the mail and opens nothing', async () => {
    const opened = recordOpenedLinks();
    const frame = mailFrame(
      '<a href="#details">Details</a><h2 id="details">Details</h2>',
    );
    const reports = recordReports(frame);
    const section = frame.getElementById('details');
    if (!section) throw new Error('The section is missing.');
    const scroll = vi.spyOn(section, 'scrollIntoView');

    const event = click(frame.querySelector('a'));

    expect(event.defaultPrevented).toBe(true);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(reports).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(opened).toEqual([]);
  });

  it('never opens the app itself from a mail', async () => {
    const opened = recordOpenedLinks();
    const frame = mailFrame(
      `<a href="${window.location.origin}/#details">App</a>`,
    );
    const reports = recordReports(frame);

    click(frame.querySelector('a'));

    expect(reports).toEqual([
      {
        type: LINK_FAILED,
        message:
          'This link leads to Job Manager itself, so it does not open from a mail.',
      },
    ]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(opened).toEqual([]);
  });
});

describe('installExternalLinkHandler in the page', () => {
  function page(html: string) {
    const target = document.implementation.createHTMLDocument('page');
    target.body.innerHTML = html;
    installExternalLinkHandler(target);
    return target;
  }

  it('opens a web link of another site in the browser', async () => {
    const opened = recordOpenedLinks();
    const target = page('<a href="https://jobs.example/ad">Ad</a>');

    const event = click(target.querySelector('a'));

    expect(event.defaultPrevented).toBe(true);
    await waitFor(() =>
      expect(opened).toEqual([{ url: 'https://jobs.example/ad' }]),
    );
  });

  it('leaves a link to the app itself to the page', async () => {
    const opened = recordOpenedLinks();
    const own = `${window.location.origin}/api/activity-files/3`;
    const target = page(`<a href="${own}">File</a>`);

    const event = click(target.querySelector('a'));

    expect(event.defaultPrevented).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(opened).toEqual([]);
  });

  it('leaves a download link to the page', () => {
    const target = page(
      '<a href="https://jobs.example/cv.pdf" download>CV</a>',
    );

    const event = click(target.querySelector('a'));

    expect(event.defaultPrevented).toBe(false);
  });

  it('reports a failed link to the link, with the reason', async () => {
    server.use(
      http.post('/api/open-external', () =>
        HttpResponse.json(
          { title: 'Service Unavailable', detail: 'No browser is set up.' },
          { status: 503 },
        ),
      ),
    );
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const target = page('<a href="https://jobs.example/ad">Ad</a>');
    const failures: unknown[] = [];
    target.addEventListener(LINK_FAILED, (event) =>
      failures.push(event instanceof CustomEvent ? event.detail : null),
    );

    click(target.querySelector('a'));

    await waitFor(() =>
      expect(failures).toEqual([
        'The link could not be opened. No browser is set up.',
      ]),
    );
    expect(alert).not.toHaveBeenCalled();
  });

  it('reports an opened link to the link', async () => {
    recordOpenedLinks();
    const target = page('<a href="https://jobs.example/ad">Ad</a>');
    let opened = 0;
    target.addEventListener(LINK_OPENED, () => opened++);

    click(target.querySelector('a'));

    await waitFor(() => expect(opened).toBe(1));
  });
});

describe('installExternalLinkHandler with a reporter', () => {
  it('reports a link of a mail to the frame element in the page', async () => {
    recordOpenedLinks();
    const frameElement = document.createElement('iframe');
    document.body.append(frameElement);
    const frame = document.implementation.createHTMLDocument('mail');
    frame.body.innerHTML = '<a href="https://jobs.example/ad">Ad</a>';
    installExternalLinkHandler(frame, { strict: true, reporter: frameElement });
    let opened = 0;
    frameElement.addEventListener(LINK_OPENED, () => opened++);

    click(frame.querySelector('a'));

    await waitFor(() => expect(opened).toBe(1));
    frameElement.remove();
  });
});
