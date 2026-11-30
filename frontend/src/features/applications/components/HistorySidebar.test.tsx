import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import type { HistoryEntryResponse } from '../types';
import { HistorySidebar } from './HistorySidebar';

const applied: HistoryEntryResponse = {
  id: 2,
  field: 'status',
  value: 'inprogress',
  changedAt: '2026-10-02T09:00:00+00:00',
};
const interview: HistoryEntryResponse = {
  id: 3,
  field: 'stage',
  value: 'interview1',
  changedAt: '2026-10-05T09:00:00+00:00',
};
const bookmarked: HistoryEntryResponse = {
  id: 1,
  field: 'status',
  value: 'bookmarked',
  changedAt: '2026-10-01T09:00:00+00:00',
};

function item(label: string) {
  const found = screen
    .getAllByRole('listitem')
    .find((entry) => within(entry).queryByText(label));
  if (!found) throw new Error(`No history entry says ${label}.`);
  return found;
}

describe('HistorySidebar', () => {
  it('lists each change with its label', () => {
    renderWithProviders(
      <HistorySidebar
        history={[applied, interview]}
        createdAt="2026-10-01T09:00:00+00:00"
      />,
    );

    const [first, second] = screen.getAllByRole('listitem');
    expect(first).toHaveTextContent(/^In progress/);
    expect(second).toHaveTextContent(/^Stage: 1st interview/);
  });

  it('keeps the element of a change when an earlier change arrives', () => {
    const { rerender } = renderWithProviders(
      <HistorySidebar history={[applied, interview]} createdAt={null} />,
    );
    const before = item('In progress');

    rerender(
      <HistorySidebar
        history={[bookmarked, applied, interview]}
        createdAt={null}
      />,
    );

    expect(item('In progress')).toBe(before);
  });

  it('keeps the element of each of two equal changes by its id', () => {
    const first = { ...applied, id: 11 };
    const second = { ...applied, id: 12 };
    const errors = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const { rerender } = renderWithProviders(
      <HistorySidebar history={[first, second]} createdAt={null} />,
    );
    const secondItem = screen.getAllByRole('listitem')[1];

    rerender(<HistorySidebar history={[second]} createdAt={null} />);

    expect(screen.getAllByRole('listitem')).toEqual([secondItem]);
    expect(errors).not.toHaveBeenCalled();
  });
});
