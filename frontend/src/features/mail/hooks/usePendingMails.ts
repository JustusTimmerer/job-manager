import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { mailApi } from '../api';
import type { AttachMailRequest } from '../types';
import { pendingMailKeys } from './pendingMailKeys';

export function usePendingMails() {
  return useQuery({
    queryKey: pendingMailKeys.list,
    queryFn: ({ signal }) => mailApi.pendingMails(signal),
  });
}

// The callback belongs to the mutation and not to the dialog that started it,
// so it still runs when the dialog closed before the answer.
export function useAttachMail(onAttached: (applicationId: number) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AttachMailRequest }) =>
      mailApi.attachPendingMail(id, input),
    onSuccess: (answer, { id }) => {
      queryClient.removeQueries({ queryKey: pendingMailKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
      onAttached(answer.applicationId);
    },
  });
}

export function useDiscardMail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mailApi.discardPendingMail(id),
    onSuccess: async (_answer, id) => {
      queryClient.removeQueries({ queryKey: pendingMailKeys.detail(id) });
      await queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
    },
  });
}
