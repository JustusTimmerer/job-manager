import { useQuery } from '@tanstack/react-query';

import { addDays } from '../../../shared/logic/dates';
import { calendarApi } from '../api';
import { GRID_DAYS, gridStart } from '../logic/monthGrid';
import { calendarKeys } from './calendarKeys';

export function useCalendar(month: Date) {
  return useQuery({
    queryKey: calendarKeys.month(month),
    queryFn: ({ signal }) => {
      const from = gridStart(month);
      return calendarApi.calendar(from, addDays(from, GRID_DAYS), signal);
    },
  });
}
