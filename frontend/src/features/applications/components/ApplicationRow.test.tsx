import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { anApplication } from '../testing/builders';
import { ApplicationRow } from './ApplicationRow';

function renderRow() {
  const onStatusChange = vi.fn();
  const onStageChange = vi.fn();
  const view = renderWithProviders(
    <table>
      <tbody>
        <ApplicationRow
          application={anApplication({ status: 'bookmarked', stage: null })}
          preferredLocations={[]}
          dueMarker={null}
          failureMessageId={undefined}
          onOpen={vi.fn()}
          onStatusChange={onStatusChange}
          onStageChange={onStageChange}
        />
      </tbody>
    </table>,
  );
  return { ...view, onStatusChange, onStageChange };
}

const statusSelect = () =>
  screen.getByRole('combobox', { name: 'Status of Contoso GmbH' });
const stageSelect = () =>
  screen.getByRole('combobox', { name: 'Stage of Contoso GmbH' });

function walkWithArrowKeys(select: HTMLElement, values: string[]) {
  select.focus();
  for (const value of values) {
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    fireEvent.change(select, { target: { value } });
  }
}

function chooseWithPointer(select: HTMLElement, value: string) {
  select.focus();
  fireEvent.pointerDown(select);
  fireEvent.change(select, { target: { value } });
}

describe('ApplicationRow', () => {
  it('saves nothing while the arrow keys move through the statuses', () => {
    const { onStatusChange } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted', 'rejected']);

    expect(statusSelect()).toHaveValue('rejected');
    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('saves the status that Enter selects, once', () => {
    const { onStatusChange } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted', 'rejected']);
    fireEvent.keyDown(statusSelect(), { key: 'Enter' });

    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledWith('rejected');
  });

  it('saves the stage that Tab selects, once', async () => {
    const { onStageChange } = renderRow();

    walkWithArrowKeys(stageSelect(), ['applied', 'interview1', 'offer']);
    expect(onStageChange).not.toHaveBeenCalled();
    await userEvent.tab();

    expect(onStageChange).toHaveBeenCalledTimes(1);
    expect(onStageChange).toHaveBeenCalledWith('offer');
  });

  it('saves a status chosen with the pointer at once', () => {
    const { onStatusChange } = renderRow();

    chooseWithPointer(statusSelect(), 'rejected');

    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledWith('rejected');
  });

  it('saves the pointer choice after a walk with the arrow keys', () => {
    const { onStatusChange } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted']);
    chooseWithPointer(statusSelect(), 'rejected');

    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledWith('rejected');
  });

  it.each([
    ['Alt with the down arrow', { key: 'ArrowDown', altKey: true }],
    ['Alt with the up arrow', { key: 'ArrowUp', altKey: true }],
    ['F4', { key: 'F4' }],
    ['the space bar', { key: ' ' }],
  ])(
    'opens the list at the stored status when %s follows a walk',
    (_name, openingPress) => {
      const { onStatusChange } = renderRow();

      walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted']);
      fireEvent.keyDown(statusSelect(), openingPress);

      expect(statusSelect()).toHaveValue('bookmarked');
      expect(onStatusChange).not.toHaveBeenCalled();
    },
  );

  it('keeps a type-ahead walk when Space follows a letter at once', () => {
    const { onStatusChange } = renderRow();
    statusSelect().focus();

    fireEvent.keyDown(statusSelect(), { key: 'n' });
    fireEvent.change(statusSelect(), { target: { value: 'notapplied' } });
    fireEvent.keyDown(statusSelect(), { key: ' ' });
    fireEvent.keyDown(statusSelect(), { key: 'a' });

    expect(statusSelect()).toHaveValue('notapplied');
    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('opens the list at the stored status when Space follows a pause', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { onStatusChange } = renderRow();
      statusSelect().focus();

      fireEvent.keyDown(statusSelect(), { key: 'n' });
      fireEvent.change(statusSelect(), { target: { value: 'notapplied' } });
      vi.advanceTimersByTime(1000);
      fireEvent.keyDown(statusSelect(), { key: ' ' });

      expect(statusSelect()).toHaveValue('bookmarked');
      expect(onStatusChange).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens the list at the stored status when the pointer follows a walk', () => {
    const { onStatusChange } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted']);
    fireEvent.pointerDown(statusSelect());

    expect(statusSelect()).toHaveValue('bookmarked');
    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('drops a walk on Escape and saves nothing at the focus loss', async () => {
    const { onStatusChange } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted']);
    fireEvent.keyDown(statusSelect(), { key: 'Escape' });
    expect(statusSelect()).toHaveValue('bookmarked');
    await userEvent.tab();

    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('saves nothing when the selection is the stored status', () => {
    const { onStatusChange } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'bookmarked']);
    fireEvent.keyDown(statusSelect(), { key: 'Enter' });
    chooseWithPointer(statusSelect(), 'bookmarked');

    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('saves nothing when the row goes away during a walk', () => {
    const { onStatusChange, unmount } = renderRow();

    walkWithArrowKeys(statusSelect(), ['inprogress', 'accepted']);
    unmount();

    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('saves nothing when the window closes during a walk', () => {
    const { onStageChange } = renderRow();

    walkWithArrowKeys(stageSelect(), ['applied', 'interview1']);
    fireEvent(window, new Event('pagehide'));

    expect(onStageChange).not.toHaveBeenCalled();
  });
});
