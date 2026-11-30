import { useQueryClient } from '@tanstack/react-query';

import { agendaKeys } from '../../features/activities/hooks/activityKeys';
import { calendarKeys } from '../../features/calendar/hooks/calendarKeys';

// The agenda and the calendar repeat the company, title and status of each
// application, so a change to an application makes both stale.
export function useRefreshSchedule() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: agendaKeys.all });
    void queryClient.invalidateQueries({ queryKey: calendarKeys.all });
  };
}
