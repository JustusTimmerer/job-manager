import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useColumnMenu } from './useColumnMenu';

describe('useColumnMenu', () => {
  it('opens the menu of a column, switches columns, and closes on a second click', () => {
    const { result } = renderHook(() => useColumnMenu());
    const companyButton = document.createElement('button');
    const titleButton = document.createElement('button');

    act(() => result.current.toggleMenu('company', companyButton));
    expect(result.current.menu?.key).toBe('company');

    act(() => result.current.toggleMenu('title', titleButton));
    expect(result.current.menu).toMatchObject({
      key: 'title',
      button: titleButton,
    });

    act(() => result.current.toggleMenu('title', titleButton));
    expect(result.current.menu).toBeNull();
  });
});
