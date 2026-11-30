import { type ReactNode, useState } from 'react';

import { QueryError } from '../../../shared/components/QueryError';
import { DropRefusalContext } from '../../../shared/hooks/useDropRefusal';
import { useApplicationDetails } from '../hooks/useApplications';
import {
  applicationToDraft,
  EMPTY_APPLICATION_DRAFT,
} from '../logic/applicationForm';
import type { ApplicationResponse } from '../types';
import { ApplicationDialog, type EditorTab } from './ApplicationDialog';

interface EditApplicationProps {
  id: number;
  initialTab: EditorTab;
  applications: ApplicationResponse[];
  renderCommunication: (
    onUnsavedChange: (unsaved: boolean) => void,
  ) => ReactNode;
  onSaved: (keepOpen: boolean) => void;
  onDeleted: () => void;
  onOpenExisting: (id: number) => void;
  onClose: () => void;
}

// The form remounts once the record arrives, so its draft starts from it.
export function EditApplication({
  id,
  initialTab,
  renderCommunication,
  ...actions
}: EditApplicationProps) {
  const [tab, setTab] = useState(initialTab);
  // Once shown, the Communication tab stays mounted, so its open entry forms
  // keep their text while Details shows.
  const [communicationShown, setCommunicationShown] = useState(
    initialTab === 'communication',
  );
  const [entryUnsaved, setEntryUnsaved] = useState(false);
  const details = useApplicationDetails(id);
  const shared = {
    ...actions,
    editId: id,
    tab,
    onTabChange: (next: EditorTab) => {
      setTab(next);
      if (next === 'communication') setCommunicationShown(true);
    },
    communication: communicationShown
      ? renderCommunication(setEntryUnsaved)
      : null,
    entryUnsaved,
  };

  const loadError = details.isError && (
    <QueryError
      what="The application"
      error={details.error}
      retrying={details.isFetching}
      onRetry={() => void details.refetch()}
    />
  );

  // A failed later read keeps the loaded dialog, so the draft stays.
  const dialog = details.data ? (
    <ApplicationDialog
      key="loaded"
      {...shared}
      initial={applicationToDraft(details.data.application)}
      history={details.data.history}
      createdAt={details.data.application.createdAt}
      loadError={loadError}
    />
  ) : (
    <ApplicationDialog
      key="loading"
      {...shared}
      initial={EMPTY_APPLICATION_DRAFT}
      loading
      loadError={loadError}
    />
  );

  // A dropped mail file belongs in the Communication tab, so a drop beside
  // its list says where to go instead of telling the user to close the dialog.
  return (
    <DropRefusalContext
      value={
        tab === 'communication'
          ? 'Drop mail files on the list of entries to attach them here.'
          : 'Open the Communication tab to attach mail files to this application.'
      }
    >
      {dialog}
    </DropRefusalContext>
  );
}
