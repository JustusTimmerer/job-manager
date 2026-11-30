import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { moveFocusToThePage } from '../../../shared/testing/focus';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import type { OutlookAddinResponse, OutlookAddinState } from '../types';
import { OutlookAddinSwitch } from './OutlookAddinSwitch';

function answer(
  state: OutlookAddinState,
  details: Partial<OutlookAddinResponse> = {},
): OutlookAddinResponse {
  return {
    state,
    supportedOutlookInstalled: true,
    registeredCopy: state === 'on' ? 'thisProgram' : 'none',
    installedBySetup: false,
    ...details,
  };
}

function serveState(...states: OutlookAddinState[]) {
  let reads = 0;
  server.use(
    http.get('/api/outlook-addin', () => {
      const state = states[Math.min(reads, states.length - 1)];
      if (state === undefined) throw new Error('No state to serve.');
      reads += 1;
      return HttpResponse.json(answer(state));
    }),
  );
}

function serveSwitch(reply?: OutlookAddinResponse) {
  const sent: unknown[] = [];
  server.use(
    http.put('/api/outlook-addin', async ({ request }) => {
      const body = (await request.json()) as { on: boolean };
      sent.push(body);
      return HttpResponse.json(reply ?? answer(body.on ? 'on' : 'off'));
    }),
  );
  return sent;
}

const announcements = () =>
  screen.getByRole('status', { name: 'Announcements' });

describe('OutlookAddinSwitch', () => {
  it('names the supported versions of Outlook', async () => {
    serveState('off');
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        /64-bit classic Outlook for Windows from Microsoft 365 or Office 2016, 2019, 2021 and 2024/,
      ),
    ).toBeVisible();
  });

  it('says where to enable an add-in that Outlook disabled', async () => {
    serveState('on');
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        'If Outlook does not show the add-in after a restart, enable Job ' +
          'Manager under File, Options, Add-ins, Manage: Disabled Items.',
      ),
    ).toBeVisible();
  });

  it('says that it did not find a supported Outlook and keeps the switch', async () => {
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(answer('off', { supportedOutlookInstalled: false })),
      ),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        'Job Manager did not find 64-bit classic Outlook on this computer.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeVisible();
  });

  it('says nothing about Outlook where it found a supported one', async () => {
    serveState('off');
    renderWithProviders(<OutlookAddinSwitch />);

    expect(await screen.findByText('The add-in is off.')).toBeVisible();
    expect(screen.queryByText(/did not find/)).not.toBeInTheDocument();
  });

  it('turns an add-in that is on off and says when Outlook unloads it', async () => {
    serveState('on');
    const sent = serveSwitch();
    renderWithProviders(<OutlookAddinSwitch />);

    expect(await screen.findByText('The add-in is on.')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Turn off' }));

    expect(await screen.findByText('The add-in is off.')).toBeVisible();
    expect(sent).toEqual([{ on: false }]);
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeEnabled();
    expect(announcements()).toHaveTextContent(
      'The Outlook add-in is off. Outlook unloads it at its next start.',
    );
  });

  it('turns an add-in that is off on and says when Outlook loads it', async () => {
    serveState('off');
    const sent = serveSwitch();
    renderWithProviders(<OutlookAddinSwitch />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn on' }),
    );

    expect(await screen.findByText('The add-in is on.')).toBeVisible();
    expect(sent).toEqual([{ on: true }]);
    expect(announcements()).toHaveTextContent(
      'The Outlook add-in is on. Outlook loads it at its next start.',
    );
  });

  it('shows the state that a switch establishes while it is unanswered', async () => {
    serveState('off');
    server.use(
      http.put('/api/outlook-addin', async () => {
        await delay('infinite');
        return HttpResponse.json({ state: 'on' });
      }),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn on' }),
    );

    expect(await screen.findByText('The add-in is on.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Turning on…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('keeps the focus on the switch and sends one request while unanswered', async () => {
    serveState('off');
    const reply = deferred();
    let requests = 0;
    server.use(
      http.put('/api/outlook-addin', async () => {
        requests += 1;
        await reply.promise;
        return HttpResponse.json(answer('on'));
      }),
    );
    renderWithProviders(<OutlookAddinSwitch />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn on' }),
    );

    const pending = await screen.findByRole('button', { name: 'Turning on…' });
    expect(pending).toHaveFocus();
    expect(pending).toBeEnabled();
    await userEvent.click(pending);
    reply.resolve(undefined);

    const turnOff = await screen.findByRole('button', { name: 'Turn off' });
    expect(turnOff).toHaveFocus();
    expect(requests).toBe(1);
  });

  it('moves the focus from the page to the reason of a failed switch', async () => {
    serveState('off');
    const reply = deferred();
    server.use(
      http.put('/api/outlook-addin', async () => {
        await reply.promise;
        return HttpResponse.json(
          { detail: 'Windows refused the change.' },
          { status: 503 },
        );
      }),
    );
    renderWithProviders(<OutlookAddinSwitch />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn on' }),
    );

    moveFocusToThePage();
    reply.resolve(undefined);

    expect(await screen.findByRole('alert')).toHaveFocus();
  });

  it('shows and announces a failed switch and reads the state again', async () => {
    serveState('off', 'on');
    server.use(
      http.put('/api/outlook-addin', () =>
        HttpResponse.json(
          { title: 'Refused', detail: 'Windows refused the change.' },
          { status: 503 },
        ),
      ),
    );
    renderWithProviders(
      <section aria-label="Outlook add-in">
        <OutlookAddinSwitch />
      </section>,
    );
    const section = within(
      screen.getByRole('region', { name: 'Outlook add-in' }),
    );

    await userEvent.click(
      await section.findByRole('button', { name: 'Turn on' }),
    );

    const message = 'Turning the add-in on failed. Windows refused the change.';
    expect(await section.findByText(message)).toBeVisible();
    expect(announcements()).toHaveTextContent(message);
    expect(await section.findByText('The add-in is on.')).toBeVisible();
    expect(section.getByRole('button', { name: 'Turn off' })).toBeEnabled();
  });

  it('says how to install the add-in for a build without it', async () => {
    serveState('missingFiles');
    renderWithProviders(<OutlookAddinSwitch />);

    expect(await screen.findByText(/Not available\./)).toBeVisible();
    expect(screen.getByText(/outlook\\install\.ps1/)).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('tells a user of the setup to run it again for missing add-in files', async () => {
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(answer('missingFiles', { installedBySetup: true })),
      ),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(/Run the setup of Job Manager again/),
    ).toBeVisible();
    expect(screen.queryByText(/install\.ps1/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('turns off a registration whose add-in files are missing', async () => {
    const reads = [
      answer('missingFiles', { registeredCopy: 'thisProgram' }),
      answer('missingFiles'),
    ];
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(reads.shift() ?? answer('missingFiles')),
      ),
    );
    const sent = serveSwitch(answer('missingFiles'));
    renderWithProviders(<OutlookAddinSwitch />);
    const turnOff = await screen.findByRole('button', { name: 'Turn off' });
    expect(screen.getByText(/install the add-in with/)).toBeVisible();

    await userEvent.click(turnOff);

    await waitFor(() =>
      expect(
        screen.queryByText(
          'Outlook still has the add-in of Job Manager registered.',
        ),
      ).not.toBeInTheDocument(),
    );
    expect(sent).toEqual([{ on: false }]);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/^Not available\./)).toHaveFocus();
  });

  it('keeps the focus in the section after a failed Turn off without files', async () => {
    const reads = [
      answer('missingFiles', { registeredCopy: 'thisProgram' }),
      answer('missingFiles'),
    ];
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(reads.shift() ?? answer('missingFiles')),
      ),
      http.put('/api/outlook-addin', () =>
        HttpResponse.json(
          { detail: 'Windows refused the change.' },
          { status: 503 },
        ),
      ),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn off' }),
    );

    expect(await screen.findByRole('alert')).toHaveFocus();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps the setup note when another copy is registered', async () => {
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(
          answer('missingFiles', {
            installedBySetup: true,
            registeredCopy: 'otherCopy',
          }),
        ),
      ),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(/Run the setup of Job Manager again/),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Another copy of the add-in is registered, for example from ' +
          String.raw`outlook\install.ps1.`,
      ),
    ).toBeVisible();
    expect(
      screen.queryByText(/install the add-in with/),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('names another copy without the add-in files and offers no switch', async () => {
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(
          answer('missingFiles', { registeredCopy: 'otherCopy' }),
        ),
      ),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        'Not available. This copy of Job Manager has no add-in next to ' +
          'the program.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Another copy of the add-in is registered, for example from ' +
          String.raw`outlook\install.ps1.`,
      ),
    ).toBeVisible();
    expect(
      screen.queryByText(/install the add-in with/),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('replaces another copy of the add-in with Turn on', async () => {
    server.use(
      http.get('/api/outlook-addin', () =>
        HttpResponse.json(answer('on', { registeredCopy: 'otherCopy' })),
      ),
    );
    const sent = serveSwitch(answer('on'));
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        'Another copy of the add-in is registered, for example from ' +
          String.raw`outlook\install.ps1.`,
      ),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }));

    expect(await screen.findByText('The add-in is on.')).toBeVisible();
    expect(sent).toEqual([{ on: true }]);
    expect(screen.getByRole('button', { name: 'Turn off' })).toHaveFocus();
  });

  it('says that the add-in needs Windows on another system', async () => {
    serveState('unsupportedSystem');
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        'Not available. The add-in needs classic Outlook on Windows.',
      ),
    ).toBeVisible();
    expect(screen.queryByText(/install\.ps1/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reports a state that could not be read and reads it on retry', async () => {
    let reads = 0;
    server.use(
      http.get('/api/outlook-addin', () => {
        reads += 1;
        return reads === 1
          ? HttpResponse.json(
              { title: 'Failed', detail: 'The server failed.' },
              { status: 500 },
            )
          : HttpResponse.json({ state: 'on' });
      }),
    );
    renderWithProviders(<OutlookAddinSwitch />);

    expect(
      await screen.findByText(
        /The state of the add-in could not be loaded\. The server failed\./,
      ),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('The add-in is on.')).toBeVisible();
  });
});
