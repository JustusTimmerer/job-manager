import type { Ref } from 'react';

import { otherCopyStatus } from '../logic/outlookAddinTexts';
import type { OutlookAddinResponse } from '../types';

interface MissingAddinFilesProps {
  addin: OutlookAddinResponse;
  noteRef: Ref<HTMLParagraphElement>;
}

export function MissingAddinFiles({ addin, noteRef }: MissingAddinFilesProps) {
  let note;
  if (addin.installedBySetup)
    note =
      'Not available. The add-in is missing from the program folder. Run ' +
      'the setup of Job Manager again to restore it.';
  else if (addin.registeredCopy === 'otherCopy')
    note =
      'Not available. This copy of Job Manager has no add-in next to the ' +
      'program.';
  else
    note = (
      <>
        Not available. This copy of Job Manager has no add-in next to the
        program. For a build from the README, install the add-in with{' '}
        <code>outlook\install.ps1</code>.
      </>
    );

  return (
    <>
      <p ref={noteRef} tabIndex={-1}>
        {note}
      </p>
      {addin.registeredCopy === 'otherCopy' && <p>{otherCopyStatus}</p>}
    </>
  );
}
