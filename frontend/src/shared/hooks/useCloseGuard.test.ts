import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useCloseGuard } from './useCloseGuard';

function renderGuard() {
  return renderHook(({ unsaved }) => useCloseGuard(unsaved), {
    initialProps: { unsaved: true },
  });
}

describe('useCloseGuard', () => {
  it('refuses a dismiss while there are unsaved changes', () => {
    const close = vi.fn();
    const { result } = renderGuard();

    act(() => result.current.dismiss(close));

    expect(close).not.toHaveBeenCalled();
    expect(result.current.refused).toBe(true);
  });

  it('closes on a dismiss without unsaved changes', () => {
    const close = vi.fn();
    const { result, rerender } = renderGuard();
    rerender({ unsaved: false });

    act(() => result.current.dismiss(close));

    expect(close).toHaveBeenCalledTimes(1);
    expect(result.current.refused).toBe(false);
  });

  it('forgets a refusal once the changes are undone', () => {
    const { result, rerender } = renderGuard();
    act(() => result.current.dismiss(vi.fn()));

    rerender({ unsaved: false });
    rerender({ unsaved: true });

    expect(result.current.refused).toBe(false);
  });

  it('closes at once and forgets the refusal on closeNow', () => {
    const close = vi.fn();
    const { result } = renderGuard();
    act(() => result.current.dismiss(vi.fn()));

    act(() => result.current.closeNow(close));

    expect(close).toHaveBeenCalledTimes(1);
    expect(result.current.refused).toBe(false);
  });
});
