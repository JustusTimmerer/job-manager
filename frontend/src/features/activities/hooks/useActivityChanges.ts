import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query';

import { activitiesApi } from '../api';
import type {
  ActivityResponse,
  CreateActivityRequest,
  UpdateActivityRequest,
} from '../types';
import { activityKeys, agendaKeys } from './activityKeys';

interface DoneChange {
  id: number;
  done: boolean;
}

// The server owns the order of a timeline, so a new or moved entry makes the
// list stale instead of being placed here.
function useTimelineCache() {
  const queryClient = useQueryClient();
  return {
    timeline: (applicationId: number) =>
      queryClient.invalidateQueries({
        queryKey: activityKeys.forApplication(applicationId),
      }),
    agenda: () => queryClient.invalidateQueries({ queryKey: agendaKeys.all }),
    replace: (activity: ActivityResponse) =>
      queryClient.setQueryData<ActivityResponse[]>(
        activityKeys.forApplication(activity.applicationId),
        (list) =>
          list?.map((other) => (other.id === activity.id ? activity : other)),
      ),
    remove: (applicationId: number, activityId: number) =>
      queryClient.setQueryData<ActivityResponse[]>(
        activityKeys.forApplication(applicationId),
        (list) => list?.filter((other) => other.id !== activityId),
      ),
  };
}

export function useCreateActivity() {
  const cache = useTimelineCache();
  return useMutation({
    mutationFn: ({
      applicationId,
      input,
    }: {
      applicationId: number;
      input: CreateActivityRequest;
    }) => activitiesApi.createActivity(applicationId, input),
    onSuccess: async (activity) => {
      await Promise.all([
        cache.timeline(activity.applicationId),
        cache.agenda(),
      ]);
    },
  });
}

export function useUpdateActivity() {
  const cache = useTimelineCache();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateActivityRequest }) =>
      activitiesApi.updateActivity(id, input),
    onSuccess: async (activity) => {
      await Promise.all([
        cache.timeline(activity.applicationId),
        cache.agenda(),
      ]);
    },
  });
}

export function useSetActivityDone() {
  const cache = useTimelineCache();
  return useMutation({
    mutationKey: activityKeys.doneChanges,
    // One after another, so the answer that arrives last is the newest entry.
    scope: { id: 'activity-done' },
    mutationFn: ({ id, done }: DoneChange) =>
      activitiesApi.setActivityDone(id, done),
    onSuccess: async (activity) => {
      cache.replace(activity);
      await cache.agenda();
    },
  });
}

export function useDeleteActivity() {
  const cache = useTimelineCache();
  return useMutation({
    mutationFn: (activity: ActivityResponse) =>
      activitiesApi.deleteActivity(activity.id),
    onSuccess: async (_answer, activity) => {
      cache.remove(activity.applicationId, activity.id);
      await cache.agenda();
    },
  });
}

export function useImportMail() {
  const cache = useTimelineCache();
  return useMutation({
    mutationFn: ({
      file,
      applicationId,
    }: {
      file: File;
      applicationId?: number;
    }) => activitiesApi.importMail(file, applicationId),
    onSuccess: async (_answer, { applicationId }) => {
      if (applicationId !== undefined) await cache.timeline(applicationId);
    },
  });
}

export function useOpenActivityFile() {
  return useMutation({
    mutationFn: (fileId: number) => activitiesApi.openFile(fileId),
  });
}

const isDoneChange = (value: unknown): value is DoneChange =>
  typeof value === 'object' && value !== null && 'done' in value;

// While a change is unanswered, the entry shows the value it sets.
export function usePendingDone() {
  const changes = useMutationState({
    filters: { mutationKey: activityKeys.doneChanges, status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }).filter(isDoneChange);
  return <Entry extends { id: number; done: boolean }>(entry: Entry): Entry => {
    const change = changes
      .filter((candidate) => candidate.id === entry.id)
      .at(-1);
    return change ? { ...entry, done: change.done } : entry;
  };
}
