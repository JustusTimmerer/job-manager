import { useState } from 'react';

import { Dialog } from '../../../shared/components/Dialog';
import { Notice } from '../../../shared/components/Notice';
import { errorMessage } from '../../../shared/logic/errors';
import type { ApplicationResponse } from '../../applications/types';
import { useMailAttach } from '../hooks/useMailAttach';
import { attachCandidates } from '../logic/attachCandidates';
import type { PendingMailResponse } from '../types';
import { ApplicationChoice } from './ApplicationChoice';
import { AttachFooter } from './AttachFooter';
import { AttachSettings } from './AttachSettings';
import styles from './MailAttachDialog.module.css';
import { MailPreview } from './MailPreview';

interface MailAttachDialogProps {
  mail: PendingMailResponse;
  applications: ApplicationResponse[];
  onAttached: (applicationId: number) => void;
  onDiscarded: () => void;
  onClose: () => void;
}

export function MailAttachDialog({
  mail,
  applications,
  onAttached,
  onDiscarded,
  onClose,
}: MailAttachDialogProps) {
  const [search, setSearch] = useState('');
  const form = useMailAttach(mail, onAttached, onDiscarded);

  const { suggested, others, alreadyAttached } = attachCandidates(
    mail,
    applications,
    search,
  );

  return (
    <Dialog
      label="Attach mail"
      heading="Attach mail to an application"
      description="The mail stays in your mailbox. Job Manager keeps a copy."
      notices={
        <>
          {form.failure && (
            <Notice kind="error" rescueFocus>
              {errorMessage(form.failure)}
            </Notice>
          )}
          {alreadyAttached.length > 0 && (
            <Notice>
              Already attached to:{' '}
              {alreadyAttached
                .map(
                  (application) =>
                    `${application.company} – ${application.title}`,
                )
                .join(', ')}
            </Notice>
          )}
        </>
      }
      footer={
        <AttachFooter
          attachUnavailable={form.attachUnavailable}
          attaching={form.attaching}
          discarding={form.discarding}
          onDiscard={form.discard}
          onLater={onClose}
          onAttach={form.attach}
        />
      }
      onClose={onClose}
    >
      <div className={styles.body}>
        <MailPreview mail={mail} />
        <ApplicationChoice
          suggested={suggested}
          others={others}
          choice={form.choice}
          onChoose={form.setChoice}
          search={search}
          onSearch={setSearch}
          newCompany={form.newCompany}
          onNewCompany={form.setNewCompany}
          newTitle={form.newTitle}
          onNewTitle={form.setNewTitle}
        >
          <AttachSettings
            forNewApplication={form.choice?.type === 'new'}
            direction={form.direction}
            onDirection={form.setDirection}
            status={form.status}
            onStatus={form.setStatus}
            stage={form.stage}
            onStage={form.setStage}
          />
        </ApplicationChoice>
      </div>
    </Dialog>
  );
}
