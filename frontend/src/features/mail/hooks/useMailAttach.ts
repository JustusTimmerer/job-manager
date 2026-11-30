import { useState } from 'react';

import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import type { Direction } from '../../activities/types';
import type { Stage, Status } from '../../applications/types';
import { guessCompany } from '../logic/guessCompany';
import type { PendingMailResponse } from '../types';
import { useAttachMail, useDiscardMail } from './usePendingMails';

export type Choice = { type: 'existing'; id: number } | { type: 'new' } | null;

const SUGGESTION_THRESHOLD = 40;

export function useMailAttach(
  mail: PendingMailResponse,
  onAttached: (applicationId: number) => void,
  onDiscarded: () => void,
) {
  const strongest = mail.suggestions.find(
    (suggestion) => !mail.attachedTo.includes(suggestion.applicationId),
  );
  const [choice, setChoice] = useState<Choice>(
    strongest && strongest.score >= SUGGESTION_THRESHOLD
      ? { type: 'existing', id: strongest.applicationId }
      : null,
  );
  const [newCompany, setNewCompany] = useState(() => guessCompany(mail));
  const [newTitle, setNewTitle] = useState(mail.subject);
  const [status, setStatus] = useState<Status | ''>('');
  const [stage, setStage] = useState<Stage | ''>('');
  const [direction, setDirection] = useState<Direction>(mail.direction);
  const attachMail = useAttachMail(onAttached);
  const discardMail = useDiscardMail();
  const announce = useAnnounce();

  const missingName =
    choice?.type === 'new' && (!newCompany.trim() || !newTitle.trim());
  const attachUnavailable =
    choice === null
      ? 'Choose an application.'
      : missingName
        ? 'Enter a company and a job title.'
        : choice.type === 'existing' && mail.attachedTo.includes(choice.id)
          ? 'The mail is already attached to this application.'
          : discardMail.isPending
            ? 'The mail is being discarded.'
            : null;

  return {
    choice,
    setChoice,
    newCompany,
    setNewCompany,
    newTitle,
    setNewTitle,
    status,
    setStatus,
    stage,
    setStage,
    direction,
    setDirection,
    failure: attachMail.error ?? discardMail.error,
    attaching: attachMail.isPending,
    discarding: discardMail.isPending,
    attachUnavailable,
    attach: () => {
      if (!choice) return;
      attachMail.mutate({
        id: mail.id,
        input: {
          ...(choice.type === 'existing'
            ? { applicationId: choice.id }
            : { newCompany, newTitle }),
          status: status || undefined,
          stage: stage || undefined,
          direction,
        },
      });
    },
    discard: () =>
      discardMail.mutate(mail.id, {
        onSuccess: () => {
          announce(`${mail.subject}: mail discarded.`);
          onDiscarded();
        },
      }),
  };
}
