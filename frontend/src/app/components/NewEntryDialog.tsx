import { useState } from 'react';

import { ActivityForm } from '../../features/activities/components/ActivityForm';
import { useCreateActivity } from '../../features/activities/hooks/useActivityChanges';
import type { ApplicationResponse } from '../../features/applications/types';
import { Dialog } from '../../shared/components/Dialog';
import { useAnnounce } from '../../shared/hooks/useAnnounce';
import { useCloseGuard } from '../../shared/hooks/useCloseGuard';

interface NewEntryDialogProps {
  date: Date;
  applications: ApplicationResponse[];
  onAdded: () => void;
  onClose: () => void;
}

export function NewEntryDialog({
  date,
  applications,
  onAdded,
  onClose,
}: NewEntryDialogProps) {
  const createActivity = useCreateActivity();
  const announce = useAnnounce();
  const [unsaved, setUnsaved] = useState(false);
  const guard = useCloseGuard(unsaved);
  const dismiss = () => guard.dismiss(onClose);
  return (
    <Dialog
      label="New calendar entry"
      heading="New entry"
      width="medium"
      onClose={onClose}
      onDismiss={dismiss}
    >
      <ActivityForm
        kind="video"
        defaultStart={date}
        applications={applications}
        appearance="plain"
        onCancel={onClose}
        onDismiss={dismiss}
        onUnsavedChange={setUnsaved}
        closeRefused={guard.refused}
        onSubmit={async (input, applicationId) => {
          if (applicationId === undefined)
            throw new Error('Choose an application.');
          await createActivity.mutateAsync({ applicationId, input });
          announce(`${input.title} added.`);
          onAdded();
          onClose();
        }}
      />
    </Dialog>
  );
}
