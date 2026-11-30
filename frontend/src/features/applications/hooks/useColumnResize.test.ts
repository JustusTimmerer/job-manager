import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH } from '../logic/columns';
import { useColumnResize } from './useColumnResize';

function drag(
  startResize: ReturnType<typeof useColumnResize>['startResize'],
  fromX: number,
  toX: number,
) {
  const handle = document.createElement('span');
  act(() => startResize('company', { handle, clientX: fromX, pointerId: 1 }));
  act(() => {
    handle.dispatchEvent(new MouseEvent('pointermove', { clientX: toX }));
  });
  act(() => {
    handle.dispatchEvent(new MouseEvent('pointerup'));
  });
}

describe('useColumnResize', () => {
  it('keeps a dragged width between the smallest and the largest width', () => {
    const save = vi.fn();
    const { result } = renderHook(() =>
      useColumnResize({ company: 300 }, save, undefined),
    );

    drag(result.current.startResize, 500, 5000);
    drag(result.current.startResize, 500, -5000);

    expect(save.mock.calls).toEqual([
      [{ company: MAX_COLUMN_WIDTH }],
      [{ company: MIN_COLUMN_WIDTH }],
    ]);
  });

  it('saves nothing for a drag that ends where it started', () => {
    const save = vi.fn();
    const { result } = renderHook(() =>
      useColumnResize({ company: 300 }, save, undefined),
    );

    drag(result.current.startResize, 500, 500);

    expect(save).not.toHaveBeenCalled();
  });

  it('resets only a stored width and keeps the others', () => {
    const save = vi.fn();
    const { result } = renderHook(() =>
      useColumnResize({ company: 300, title: 250 }, save, undefined),
    );

    act(() => result.current.resetWidth('location'));
    act(() => result.current.resetWidth('company'));

    expect(save.mock.calls).toEqual([[{ title: 250 }]]);
  });
});
