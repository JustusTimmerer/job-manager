import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { anAgendaItem } from '../../activities/testing/builders';
import { DayEntriesDialog } from './DayEntriesDialog';

const call = anAgendaItem({
  id: 1,
  title: 'First call',
  startsAt: new Date(2026, 9, 8, 9).toISOString(),
});
const visit = anAgendaItem({
  id: 2,
  title: 'On-site day',
  startsAt: new Date(2026, 9, 9, 9).toISOString(),
});

function renderDay(onOpen = vi.fn()) {
  server.use(http.get('/api/calendar', () => HttpResponse.json([call, visit])));
  renderWithProviders(
    <DayEntriesDialog
      date={new Date(2026, 9, 8)}
      month={new Date(2026, 9, 1)}
      onOpen={onOpen}
      onClose={() => undefined}
    />,
  );
}

describe('DayEntriesDialog', () => {
  it('lists the entries of its day and no other day', async () => {
    renderDay();

    expect(
      await screen.findByRole('button', { name: /First call/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /On-site day/ }),
    ).not.toBeInTheDocument();
  });

  it('opens the entry that the user picks', async () => {
    const onOpen = vi.fn();
    renderDay(onOpen);

    await userEvent.click(
      await screen.findByRole('button', { name: /First call/ }),
    );

    expect(onOpen).toHaveBeenCalledWith(call);
  });
});
