import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { DateFilterFields } from './DateFilterFields';

describe('DateFilterFields', () => {
  it('turns the filter off when both dates are cleared', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <DateFilterFields
        filter={{ from: '2026-10-01', to: '' }}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } });

    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('keeps a filter with one date', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <DateFilterFields filter={undefined} onChange={onChange} />,
    );

    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: '2026-10-31' },
    });

    expect(onChange).toHaveBeenCalledWith({
      kind: 'date',
      from: '',
      to: '2026-10-31',
    });
  });
});
