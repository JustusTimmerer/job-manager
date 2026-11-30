import {
  type QueryClient,
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query';

import { applicationsApi } from '../api';
import type {
  ApplicationDetailsResponse,
  ApplicationRequest,
  ApplicationResponse,
  Stage,
  Status,
} from '../types';
import { applicationKeys } from './applicationKeys';

export interface StatusChange {
  id: number;
  status: Status;
}

export interface StageChange {
  id: number;
  stage: Stage | null;
}

function storeDetails(
  queryClient: QueryClient,
  details: ApplicationDetailsResponse,
) {
  const { application } = details;
  queryClient.setQueryData(applicationKeys.detail(application.id), details);
  queryClient.setQueryData<ApplicationResponse[]>(
    applicationKeys.list(),
    (list) =>
      list && [
        ...list.filter((other) => other.id !== application.id),
        application,
      ],
  );
}

// Status and stage changes run one after another, so the answer that arrives
// last is the newest record.
const changesInOrder = { id: 'application-changes' };

export function useSetStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: applicationKeys.statusChanges,
    scope: changesInOrder,
    mutationFn: ({ id, status }: StatusChange) =>
      applicationsApi.setStatus(id, status),
    onSuccess: (details) => storeDetails(queryClient, details),
  });
}

export function useSetStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: applicationKeys.stageChanges,
    scope: changesInOrder,
    mutationFn: ({ id, stage }: StageChange) =>
      applicationsApi.setStage(id, stage),
    onSuccess: (details) => storeDetails(queryClient, details),
  });
}

// The callbacks belong to the mutation and not to the dialog that started it,
// so they still run when the dialog closed before the answer.
export function useSaveApplication(
  onSaved: (details: ApplicationDetailsResponse) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number | null;
      input: ApplicationRequest;
    }) =>
      id === null
        ? applicationsApi.create(input)
        : applicationsApi.update(id, input),
    onSuccess: (details) => {
      storeDetails(queryClient, details);
      onSaved(details);
    },
  });
}

export function useDeleteApplication(onDeleted: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => applicationsApi.remove(id),
    onSuccess: (_answer, id) => {
      queryClient.setQueryData<ApplicationResponse[]>(
        applicationKeys.list(),
        (list) => list?.filter((application) => application.id !== id),
      );
      queryClient.removeQueries({ queryKey: applicationKeys.detail(id) });
      onDeleted();
    },
  });
}

const isStatusChange = (value: unknown): value is StatusChange =>
  typeof value === 'object' && value !== null && 'status' in value;

const isStageChange = (value: unknown): value is StageChange =>
  typeof value === 'object' && value !== null && 'stage' in value;

// While a change is unanswered, the application shows the value it sets.
export function usePendingApplicationChanges() {
  const statuses = useMutationState({
    filters: { mutationKey: applicationKeys.statusChanges, status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }).filter(isStatusChange);
  const stages = useMutationState({
    filters: { mutationKey: applicationKeys.stageChanges, status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }).filter(isStageChange);

  return (application: ApplicationResponse): ApplicationResponse => {
    const status = statuses
      .filter((change) => change.id === application.id)
      .at(-1);
    const stage = stages
      .filter((change) => change.id === application.id)
      .at(-1);
    return {
      ...application,
      ...(status && { status: status.status }),
      ...(stage && { stage: stage.stage }),
    };
  };
}
