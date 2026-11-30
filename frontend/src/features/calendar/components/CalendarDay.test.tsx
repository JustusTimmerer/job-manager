import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { anAgendaItem } from '../../activities/testing/builders';
import { CalendarDay } from './CalendarDay';

function renderDay(count: number) {
  const day = new Date(2026, 9, 8);
  const items = Array.from({ length: count }, (_, index) =>
    anAgendaItem({
      id: index + 1,
      title: `Entry ${String(index + 1)}`,
      startsAt: new Date(2026, 9, 8, 9 + index).toISOString(),
    }),
  );
  renderWithProviders(
    <CalendarDay
      day={day}
      items={items}
      outside={false}
      today={false}
      now={day}
      onCreate={vi.fn()}
      onOpen={vi.fn()}
      onShowAll={vi.fn()}
    />,
  );
}

describe('CalendarDay', () => {
  it('offers the hidden fifth entry of a day through "+1 more"', () => {
    renderDay(5);

    expect(screen.getByRole('button', { name: /^\+1 more on / })).toBeVisible();
  });

  it('shows four entries without "more"', () => {
    renderDay(4);

    expect(screen.queryByRole('button', { name: /more on / })).toBeNull();
  });
});
