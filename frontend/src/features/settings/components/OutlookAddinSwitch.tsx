import type { ReactNode } from 'react';

import { Notice } from '../../../shared/components/Notice';
import { QueryError } from '../../../shared/components/QueryError';
import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import { useFocusWhenHidden } from '../../../shared/hooks/useFocusWhenHidden';
import { errorMessage } from '../../../shared/logic/errors';
import {
  useOutlookAddin,
  useSwitchOutlookAddin,
} from '../hooks/useOutlookAddin';
import { otherCopyStatus } from '../logic/outlookAddinTexts';
import { MissingAddinFiles } from './MissingAddinFiles';
import styles from './OutlookAddinSwitch.module.css';

const failure = (on: boolean, error: unknown) =>
  `Turning the add-in ${on ? 'on' : 'off'} failed. ${errorMessage(error)}`;

function switchLabel(isOn: boolean, turningOn: boolean | null) {
  if (turningOn === null) return isOn ? 'Turn off' : 'Turn on';
  return turningOn ? 'Turning on…' : 'Turning off…';
}

export function OutlookAddinSwitch() {
  const addin = useOutlookAddin();
  const switchAddin = useSwitchOutlookAddin();
  const announce = useAnnounce();

  const turn = (on: boolean) =>
    switchAddin.mutate(on, {
      onSuccess: () =>
        announce(
          on
            ? 'The Outlook add-in is on. Outlook loads it at its next start.'
            : 'The Outlook add-in is off. Outlook unloads it at its next start.',
        ),
      onError: (error) => announce(failure(on, error)),
    });

  const turningOn = switchAddin.isPending ? switchAddin.variables : null;
  const ownRegistrationWithoutFiles =
    addin.data?.state === 'missingFiles' &&
    (addin.data.registeredCopy === 'thisProgram' || turningOn !== null);
  const missingFilesNote = useFocusWhenHidden<HTMLParagraphElement>(
    ownRegistrationWithoutFiles,
  );
  // A disabled button drops the focus to the page.
  const switchButton = (isOn: boolean) => (
    <button
      type="button"
      aria-disabled={switchAddin.isPending}
      onClick={() => {
        if (!switchAddin.isPending) turn(!isOn);
      }}
    >
      {switchLabel(isOn, turningOn)}
    </button>
  );
  const failed = switchAddin.isError && (
    <Notice kind="error" className={styles.failed} rescueFocus>
      {failure(switchAddin.variables, switchAddin.error)}
    </Notice>
  );

  let state: ReactNode;
  if (addin.isPending)
    state = <p className={styles.hint}>Reading the state of the add-in…</p>;
  else if (addin.isError)
    state = (
      <QueryError
        what="The state of the add-in"
        error={addin.error}
        retrying={addin.isFetching}
        onRetry={() => void addin.refetch()}
      />
    );
  else if (addin.data.state === 'missingFiles')
    state = (
      <>
        <MissingAddinFiles addin={addin.data} noteRef={missingFilesNote} />
        {ownRegistrationWithoutFiles && (
          <div className={styles.state}>
            <span>Outlook still has the add-in of Job Manager registered.</span>
            {switchButton(true)}
          </div>
        )}
        {failed}
      </>
    );
  else if (addin.data.state === 'unsupportedSystem')
    state = <p>Not available. The add-in needs classic Outlook on Windows.</p>;
  else {
    const otherCopy =
      turningOn === null && addin.data.registeredCopy === 'otherCopy';
    const isOn = turningOn ?? (addin.data.state === 'on' && !otherCopy);
    let status = isOn ? 'The add-in is on.' : 'The add-in is off.';
    if (otherCopy) status = otherCopyStatus;
    state = (
      <>
        <div className={styles.state}>
          <span>{status}</span>
          {switchButton(isOn)}
        </div>
        {otherCopy && (
          <p className={styles.hint}>
            Turn on replaces it with the add-in of Job Manager.
          </p>
        )}
        {!addin.data.supportedOutlookInstalled && (
          <p className={styles.hint}>
            Job Manager did not find 64-bit classic Outlook on this computer.
          </p>
        )}
        {failed}
        <p className={styles.hint}>
          Outlook loads or unloads the add-in at its next start.
        </p>
        <p className={styles.hint}>
          If Outlook does not show the add-in after a restart, enable Job
          Manager under File, Options, Add-ins, Manage: Disabled Items.
        </p>
      </>
    );
  }

  return (
    <>
      <p className={styles.hint}>
        The add-in works with 64-bit classic Outlook for Windows from Microsoft
        365 or Office 2016, 2019, 2021 and 2024, but not with the new Outlook.
      </p>
      {state}
    </>
  );
}
