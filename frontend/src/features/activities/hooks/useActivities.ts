import { useQuery } from '@tanstack/react-query';

import { activitiesApi } from '../api';
import { activityKeys, agendaKeys } from './activityKeys';

const AGENDA_REFRESH_MILLISECONDS = 60_000;

export function useActivities(applicationId: number) {
  return useQuery({
    queryKey: activityKeys.forApplication(applicationId),
    queryFn: ({ signal }) => activitiesApi.activities(applicationId, signal),
  });
}

export function useActivityHtml(activityId: number, enabled: boolean) {
  return useQuery({
    queryKey: activityKeys.html(activityId),
    queryFn: ({ signal }) => activitiesApi.activityHtml(activityId, signal),
    enabled,
  });
}

export function useAgenda(day: Date) {
  return useQuery({
    queryKey: agendaKeys.from(day),
    queryFn: ({ signal }) => activitiesApi.agenda(day, signal),
    refetchInterval: AGENDA_REFRESH_MILLISECONDS,
  });
}
