import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { DatabaseTransfer, OVERWRITE_WARNING } from './DatabaseTransfer';

interface Download {
  file: Blob;
  fileName: string;
}

function fakeObjectAddressesAndDownloads() {
  const downloads: Download[] = [];
  const files = new Map<string, Blob>();
  URL.createObjectURL = (file: Blob) => {
    const address = `blob:export-${files.size}`;
    files.set(address, file);
    return address;
  };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const file = files.get(this.href);
    if (file) downloads.push({ file, fileName: this.download });
  });
  return downloads;
}

function renderTransfer() {
  const onReplaced = vi.fn();
  renderWithProviders(<DatabaseTransfer onReplaced={onReplaced} />);
  return { onReplaced };
}

function serveImports(
  answer: () => Response | Promise<Response> = () =>
    new HttpResponse(null, { status: 204 }),
) {
  const imports: {
    body: string;
    contentType: string | null;
    windowKey: string | null;
  }[] = [];
  server.use(
    http.post('/api/database-imports', async ({ request }) => {
      imports.push({
        body: await request.text(),
        contentType: request.headers.get('Content-Type'),
        windowKey: request.headers.get('X-Window-Key'),
      });
      return answer();
    }),
  );
  return imports;
}

function chooseFile(name = 'jobs-2026-11-30.db', content = 'SQLite format 3') {
  fireEvent.change(screen.getByLabelText('Database file to import'), {
    target: { files: [new File([content], name)] },
  });
}

const announcements = () =>
  screen.getByRole('status', { name: 'Announcements' });

describe('DatabaseTransfer', () => {
  it('offers the exported database as a download named after the day', async () => {
    const downloads = fakeObjectAddressesAndDownloads();
    const keys: (string | null)[] = [];
    window.location.hash = '#windowKey=0A1B2C';
    server.use(
      http.post('/api/database-exports', ({ request }) => {
        keys.push(request.headers.get('X-Window-Key'));
        return HttpResponse.arrayBuffer(
          new TextEncoder().encode('exported').buffer,
          { headers: { 'Content-Type': 'application/vnd.sqlite3' } },
        );
      }),
    );
    renderTransfer();

    await userEvent.click(screen.getByRole('button', { name: 'Export…' }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]?.fileName).toMatch(/^jobs-\d{8}-\d{6}\.db$/);
    expect(keys).toEqual(['0A1B2C']);
    expect(await downloads[0]?.file.text()).toBe('exported');
    expect(announcements()).toHaveTextContent(
      'The download of the export started in the window.',
    );
  });

  it('sends one export at a time', async () => {
    fakeObjectAddressesAndDownloads();
    const answer = deferred();
    let exports = 0;
    server.use(
      http.post('/api/database-exports', async () => {
        exports++;
        await answer.promise;
        return HttpResponse.arrayBuffer(new ArrayBuffer(1));
      }),
    );
    renderTransfer();

    await userEvent.click(screen.getByRole('button', { name: 'Export…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Exporting…' }));
    answer.resolve(undefined);

    await screen.findByRole('button', { name: 'Export…' });
    expect(exports).toBe(1);
  });

  it('shows why an export failed', async () => {
    server.use(
      http.post('/api/database-exports', () =>
        HttpResponse.json(
          { status: 500, detail: 'The disk is full.' },
          { status: 500 },
        ),
      ),
    );
    renderTransfer();

    await userEvent.click(screen.getByRole('button', { name: 'Export…' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Export failed. The disk is full.',
    );
  });

  it('asks before an import and moves the focus to the question', () => {
    const imports = serveImports();
    renderTransfer();

    chooseFile();

    expect(screen.getByText(OVERWRITE_WARNING)).toBeVisible();
    expect(OVERWRITE_WARNING).toBe(
      'You are overwriting the current jobs.db. If you want to keep the ' +
        'current db, export it first.',
    );
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveFocus();
    expect(cancel).toHaveAccessibleDescription(OVERWRITE_WARNING);
    expect(imports).toHaveLength(0);
  });

  it('imports nothing after Cancel and gives the focus back', async () => {
    const imports = serveImports();
    const { onReplaced } = renderTransfer();
    chooseFile();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText(OVERWRITE_WARNING)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import…' })).toHaveFocus();
    expect(imports).toHaveLength(0);
    expect(onReplaced).not.toHaveBeenCalled();
  });

  it('sends the chosen file and reports the replaced database', async () => {
    const imports = serveImports();
    const { onReplaced } = renderTransfer();
    chooseFile('backup.db', 'the whole database');

    await userEvent.click(
      screen.getByRole('button', { name: 'Import backup.db' }),
    );

    await waitFor(() => expect(onReplaced).toHaveBeenCalledTimes(1));
    expect(imports).toEqual([
      {
        body: 'the whole database',
        contentType: 'application/octet-stream',
        windowKey: null,
      },
    ]);
  });

  it('shows the reason of a refused import and keeps the page', async () => {
    serveImports(() =>
      HttpResponse.json(
        {
          status: 422,
          detail:
            'The file is not a SQLite database. ' +
            'The current database stays as it is.',
        },
        { status: 422 },
      ),
    );
    const { onReplaced } = renderTransfer();
    chooseFile('notes.txt', 'Contoso GmbH');

    await userEvent.click(
      screen.getByRole('button', { name: 'Import notes.txt' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Import failed. The file is not a SQLite database. ' +
        'The current database stays as it is.',
    );
    expect(onReplaced).not.toHaveBeenCalled();
  });

  it('opens no file choice while a chosen file waits for the answer', () => {
    serveImports();
    renderTransfer();
    chooseFile();
    const picker = vi.spyOn(HTMLInputElement.prototype, 'click');

    fireEvent.click(screen.getByRole('button', { name: 'Import…' }));

    expect(picker).not.toHaveBeenCalled();
  });

  it('sends the key of the window with the chosen file', async () => {
    const imports = serveImports();
    window.location.hash = '#windowKey=0A1B2C';
    const { onReplaced } = renderTransfer();
    chooseFile('backup.db', 'the whole database');

    await userEvent.click(
      screen.getByRole('button', { name: 'Import backup.db' }),
    );

    await waitFor(() => expect(onReplaced).toHaveBeenCalledTimes(1));
    expect(imports.map((sent) => sent.windowKey)).toEqual(['0A1B2C']);
  });

  it('keeps a pending import and its refusal when it mounts again', async () => {
    const answer = deferred();
    serveImports(async () => {
      await answer.promise;
      return HttpResponse.json(
        { status: 422, detail: 'The file is not a SQLite database.' },
        { status: 422 },
      );
    });
    const onReplaced = vi.fn();
    const { rerender } = renderWithProviders(
      <DatabaseTransfer key="first" onReplaced={onReplaced} />,
    );
    chooseFile('notes.db', 'not sqlite');
    await userEvent.click(
      screen.getByRole('button', { name: 'Import notes.db' }),
    );

    rerender(<DatabaseTransfer key="second" onReplaced={onReplaced} />);
    expect(screen.getByRole('button', { name: 'Importing…' })).toBeVisible();
    answer.resolve(undefined);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Import failed. The file is not a SQLite database.',
    );
    expect(announcements()).toHaveTextContent(
      'Import failed. The file is not a SQLite database.',
    );
  });
});
