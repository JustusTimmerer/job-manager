import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { addDays, startOfDay } from '../../../shared/logic/dates';
import { deferred } from '../../../shared/testing/deferred';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { anAgendaItem } from '../../activities/testing/builders';
import type { AgendaItemResponse } from '../../activities/types';
import { firstOfMonth, GRID_DAYS, gridStart } from '../logic/monthGrid';
import { CalendarView } from './CalendarView';

const now = new Date();
const thisMonth = firstOfMonth(now);
const nextMonth = new Date(
  thisMonth.getFullYear(),
  thisMonth.getMonth() + 1,
  1,
);
const at = (day: number, hour: number) =>
  new Date(
    thisMonth.getFullYear(),
    thisMonth.getMonth(),
    day,
    hour,
  ).toISOString();

function serveCalendar(
  items: AgendaItemResponse[] = [],
  agenda: AgendaItemResponse[] = [],
) {
  const ranges: { from: string | null; to: string | null }[] = [];
  server.use(
    http.get('/api/calendar', ({ request }) => {
      const url = new URL(request.url);
      ranges.push({
        from: url.searchParams.get('from'),
        to: url.searchParams.get('to'),
      });
      return HttpResponse.json(items);
    }),
    http.get('/api/agenda', () => HttpResponse.json(agenda)),
  );
  return ranges;
}

function renderCalendar() {
  const handlers = {
    onOpen: vi.fn(),
    onCreate: vi.fn(),
    onShowDay: vi.fn(),
    onToggleDone: vi.fn(),
  };
  renderWithProviders(<CalendarView now={now} {...handlers} />);
  return handlers;
}

const month = (date: Date) =>
  screen.getByRole('region', {
    name: date.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    }),
  });

describe('CalendarView', () => {
  it('shows that the month and the agenda are loading', async () => {
    const answer = deferred();
    server.use(
      http.get('/api/calendar', async () => {
        await answer.promise;
        return HttpResponse.json([]);
      }),
      http.get('/api/agenda', async () => {
        await answer.promise;
        return HttpResponse.json([]);
      }),
    );
    renderCalendar();
    const agenda = screen.getByRole('complementary', { name: 'Upcoming' });

    expect(screen.getByText('Loading the month…')).toBeVisible();
    expect(within(agenda).getByText('Loading…')).toBeVisible();
    answer.resolve(undefined);
    await waitFor(() =>
      expect(screen.queryByText('Loading the month…')).toBeNull(),
    );
    expect(within(agenda).queryByText('Loading…')).toBeNull();
  });

  it('reads the six weeks that the month grid shows', async () => {
    const ranges = serveCalendar();

    renderCalendar();

    const from = gridStart(thisMonth);
    await waitFor(() =>
      expect(ranges).toEqual([
        {
          from: from.toISOString(),
          to: addDays(from, GRID_DAYS).toISOString(),
        },
      ]),
    );
  });

  it('reads the next month when the user moves on', async () => {
    const ranges = serveCalendar();
    renderCalendar();
    await waitFor(() => expect(ranges).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: 'Next month' }));

    expect(month(nextMonth)).toBeVisible();
    await waitFor(() =>
      expect(ranges[1]?.from).toBe(gridStart(nextMonth).toISOString()),
    );
  });

  it('opens an entry of the month', async () => {
    const call = anAgendaItem({ title: 'First call', startsAt: at(15, 10) });
    serveCalendar([call]);
    const { onOpen } = renderCalendar();

    await userEvent.click(
      await within(month(thisMonth)).findByRole('button', {
        name: /Contoso GmbH/,
      }),
    );

    expect(onOpen).toHaveBeenCalledWith(call);
  });

  it('shows why the month failed and reads it on retry', async () => {
    let attempts = 0;
    server.use(
      http.get('/api/calendar', () => {
        attempts++;
        return attempts === 1
          ? HttpResponse.json({ detail: 'Locked.' }, { status: 500 })
          : HttpResponse.json([
              anAgendaItem({ title: 'Interview', startsAt: at(15, 10) }),
            ]);
      }),
      http.get('/api/agenda', () => HttpResponse.json([])),
    );
    renderCalendar();

    const alert = await within(month(thisMonth)).findByRole('alert');
    expect(alert).toHaveTextContent(
      'The calendar could not be loaded. Locked.',
    );
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(
      await within(month(thisMonth)).findByRole('button', {
        name: /Contoso GmbH/,
      }),
    ).toBeVisible();
  });

  it('adds an entry on the clicked day at nine in the morning', async () => {
    serveCalendar();
    const { onCreate } = renderCalendar();
    const fifteenth = new Date(
      thisMonth.getFullYear(),
      thisMonth.getMonth(),
      15,
    );

    await userEvent.click(
      screen.getByRole('button', {
        name: `Add an entry on ${fifteenth.toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}`,
      }),
    );

    expect(onCreate).toHaveBeenCalledWith(
      new Date(fifteenth.getFullYear(), fifteenth.getMonth(), 15, 9),
    );
  });

  it('adds an entry on a day chosen from the keyboard', async () => {
    serveCalendar();
    const { onCreate } = renderCalendar();
    const tenth = new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 10);
    const day = screen.getByRole('button', {
      name: `Add an entry on ${tenth.toLocaleDateString(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })}`,
    });

    day.focus();
    await userEvent.keyboard('{Enter}');

    expect(onCreate).toHaveBeenCalledWith(
      new Date(tenth.getFullYear(), tenth.getMonth(), 10, 9),
    );
  });

  describe('the agenda', () => {
    const agenda = () =>
      screen.getByRole('complementary', { name: 'Upcoming' });

    it('says that nothing is planned', async () => {
      serveCalendar([], []);
      renderCalendar();

      expect(
        await within(agenda()).findByText(
          'Nothing planned for the next 30 days.',
        ),
      ).toBeVisible();
    });

    it('lists an overdue reminder in its own group', async () => {
      const overdue = anAgendaItem({
        id: 7,
        kind: 'reminder',
        title: 'Send references',
        startsAt: addDays(startOfDay(now), -2).toISOString(),
      });
      serveCalendar([], [overdue]);
      renderCalendar();

      expect(await within(agenda()).findByText('Overdue')).toBeVisible();
      expect(within(agenda()).getByText('Send references')).toBeVisible();
    });

    it('marks a reminder as done through the handler', async () => {
      const reminder = anAgendaItem({
        id: 7,
        kind: 'reminder',
        title: 'Send references',
        startsAt: addDays(startOfDay(now), 1).toISOString(),
      });
      serveCalendar([], [reminder]);
      const { onToggleDone } = renderCalendar();

      await userEvent.click(
        await within(agenda()).findByRole('checkbox', {
          name: 'Mark Send references as done',
        }),
      );

      expect(onToggleDone).toHaveBeenCalledWith(reminder, true);
    });

    it('shows why the agenda failed and reads it on retry', async () => {
      let attempts = 0;
      server.use(
        http.get('/api/calendar', () => HttpResponse.json([])),
        http.get('/api/agenda', () => {
          attempts++;
          return attempts === 1
            ? HttpResponse.json({ detail: 'Locked.' }, { status: 500 })
            : HttpResponse.json([]);
        }),
      );
      renderCalendar();

      const alert = await within(agenda()).findByRole('alert');
      expect(alert).toHaveTextContent(
        'The agenda could not be loaded. Locked.',
      );
      await userEvent.click(
        within(alert).getByRole('button', { name: 'Retry' }),
      );

      expect(
        await within(agenda()).findByText(
          'Nothing planned for the next 30 days.',
        ),
      ).toBeVisible();
    });
  });
});
