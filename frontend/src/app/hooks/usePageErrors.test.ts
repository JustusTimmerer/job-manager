import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePageErrors } from './usePageErrors';

describe('usePageErrors', () => {
  it('gives each error its own id and dismisses only that one', () => {
    const { result } = renderHook(() => usePageErrors());

    act(() => result.current.report('The list could not be loaded.'));
    act(() => result.current.report('The list could not be loaded.'));
    const [first, second] = result.current.errors;
    act(() => {
      if (first) result.current.dismiss(first.id);
    });

    expect(first?.id).not.toBe(second?.id);
    expect(result.current.errors).toEqual([second]);
  });

  it('keeps one report function across renders', () => {
    const { result, rerender } = renderHook(() => usePageErrors());
    const report = result.current.report;

    act(() => result.current.report('A mail could not be taken.'));
    rerender();

    expect(result.current.report).toBe(report);
  });
});
