import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { errorMessage } from '../../../shared/logic/errors';
import { mailApi } from '../api';
import type { PendingMailResponse } from '../types';
import { pendingMailKeys } from './pendingMailKeys';

// A mail that no longer waits leaves the list, so a failure reads it again.
export function useOpenPendingMail(
  onOpen: (mail: PendingMailResponse) => void,
  onError: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const [opening, setOpening] = useState(false);
  const open = async (id: string) => {
    setOpening(true);
    try {
      onOpen(
        await queryClient.query({
          queryKey: pendingMailKeys.detail(id),
          queryFn: ({ signal }) => mailApi.pendingMail(id, signal),
          staleTime: 0,
        }),
      );
    } catch (failure) {
      onError(errorMessage(failure));
      await queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
    } finally {
      setOpening(false);
    }
  };
  return { open, opening };
}
