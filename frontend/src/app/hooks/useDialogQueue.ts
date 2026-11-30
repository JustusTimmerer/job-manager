import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { applicationsApi } from '../../features/applications/api';
import type { EditorState } from '../../features/applications/components/ApplicationEditor';
import { mailApi } from '../../features/mail/api';
import { pendingMailKeys } from '../../features/mail/hooks/pendingMailKeys';
import type { PendingMailResponse } from '../../features/mail/types';
import { noteDatabaseGeneration } from '../../shared/api/databaseGeneration';
import { errorMessage } from '../../shared/logic/errors';
import { appApi } from '../api';

export type DialogRequest =
  | { type: 'editor'; state: EditorState }
  | { type: 'mail'; mail: PendingMailResponse }
  | { type: 'entry'; date: Date }
  | { type: 'day'; date: Date; month: Date }
  | { type: 'settings' };

export type OpenDialog = DialogRequest & { key: number };

// One dialog shows at a time. A request that arrives while one is open waits
// until it closes, and a close names the dialog it closes. Job ads and mails
// wait on the server while a dialog is open. One request takes them at a
// time, and a check requested meanwhile runs right after it.
export function useDialogQueue(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const current = useRef<OpenDialog | null>(null);
  const waiting = useRef<OpenDialog[]>([]);
  const lastKey = useRef(0);
  const taking = useRef(false);
  const checkRequested = useRef(false);

  // Stable, because the event stream effect and the dialogs depend on these
  // functions.
  const show = useCallback((next: OpenDialog | null) => {
    current.current = next;
    setDialog(next);
  }, []);

  const withKey = useCallback((request: DialogRequest): OpenDialog => {
    lastKey.current += 1;
    return { ...request, key: lastKey.current };
  }, []);

  const open = useCallback(
    (request: DialogRequest) => {
      const next = withKey(request);
      if (current.current) waiting.current.push(next);
      else show(next);
    },
    [show, withKey],
  );

  const replace = useCallback(
    (key: number, request: DialogRequest) => {
      if (current.current?.key === key) show(withKey(request));
    },
    [show, withKey],
  );

  const takeNext = useCallback(async () => {
    checkRequested.current = true;
    if (taking.current) return;
    taking.current = true;
    try {
      while (
        checkRequested.current &&
        !current.current &&
        waiting.current.length === 0
      ) {
        checkRequested.current = false;
        const capture = await applicationsApi.takeCapture();
        if (capture) {
          open({
            type: 'editor',
            state: { mode: 'create', initial: capture, fromExtension: true },
          });
          break;
        }
        const mail = await mailApi.takePendingMail();
        if (mail) open({ type: 'mail', mail });
      }
    } catch (failure) {
      onError(errorMessage(failure));
    } finally {
      taking.current = false;
    }
  }, [open, onError]);

  const close = useCallback(
    (key: number) => {
      if (current.current?.key !== key) return;
      const next = waiting.current.shift() ?? null;
      show(next);
      if (!next) void takeNext();
    },
    [show, takeNext],
  );

  useEffect(() => {
    void takeNext();
    const events = appApi.events();
    // The first open follows the take above. A later one is a reconnect,
    // and what arrived during the gap sent no event.
    let connected = false;
    events.addEventListener('open', () => {
      if (connected) {
        void queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
        void takeNext();
      }
      connected = true;
    });
    events.addEventListener('capture', () => void takeNext());
    events.addEventListener('mail', () => {
      void queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
      void takeNext();
    });
    events.addEventListener('database', (event: MessageEvent<string>) =>
      noteDatabaseGeneration(event.data),
    );
    return () => events.close();
  }, [takeNext, queryClient]);

  return {
    dialog,
    open,
    replace,
    close,
    isOpen: () => current.current !== null,
  };
}
