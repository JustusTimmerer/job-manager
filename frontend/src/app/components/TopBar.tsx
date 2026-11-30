import type { UseQueryResult } from '@tanstack/react-query';
import { useId } from 'react';

import { useOpenPendingMail } from '../../features/mail/hooks/useOpenPendingMail';
import type {
  PendingMailResponse,
  PendingMailSummaryResponse,
} from '../../features/mail/types';
import { Spacer } from '../../shared/components/Spacer';
import { TabList } from '../../shared/components/TabList';
import { SettingsIcon } from './SettingsIcon';
import styles from './TopBar.module.css';

export type View = 'list' | 'calendar';

export const VIEW_PANEL = 'view-panel';

const VIEWS = [
  { value: 'list', label: 'Applications' },
  { value: 'calendar', label: 'Calendar' },
] as const;

interface TopBarProps {
  view: View;
  pendingMails: UseQueryResult<PendingMailSummaryResponse[]>;
  settingsUnavailable: string | null;
  search: string;
  onViewChange: (view: View) => void;
  onOpenPendingMail: (mail: PendingMailResponse) => void;
  onError: (message: string) => void;
  onSearchChange: (search: string) => void;
  onOpenSettings: () => void;
  onNewApplication: () => void;
}

export function TopBar({
  view,
  pendingMails,
  settingsUnavailable,
  search,
  onViewChange,
  onOpenPendingMail,
  onError,
  onSearchChange,
  onOpenSettings,
  onNewApplication,
}: TopBarProps) {
  const pendingMail = useOpenPendingMail(onOpenPendingMail, (message) =>
    onError(`The waiting mail could not be opened. ${message}`),
  );
  const mails = pendingMails.data ?? [];
  const settingsHint = useId();
  const nextPendingMail = mails[0];
  return (
    <header className={styles.topbar}>
      <h1>Job Manager</h1>
      <TabList
        label="View"
        tabs={VIEWS}
        selected={view}
        idPrefix="view"
        panelId={VIEW_PANEL}
        onSelect={onViewChange}
      />
      <Spacer />
      {nextPendingMail && (
        <button
          className={styles.pendingMailButton}
          onClick={() => void pendingMail.open(nextPendingMail.id)}
          disabled={pendingMail.opening}
          title={mails.map((mail) => mail.subject).join(', ')}
        >
          {mails.length === 1
            ? '1 mail to attach'
            : `${mails.length} mails to attach`}
        </button>
      )}
      {view === 'list' && (
        <input
          className={styles.search}
          type="search"
          aria-label="Search applications"
          placeholder="Search company, title, notes…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      )}
      {settingsUnavailable && (
        <span id={settingsHint} className={styles.settingsHint}>
          {settingsUnavailable}
        </span>
      )}
      <button
        className={styles.settingsButton}
        onClick={() => {
          if (settingsUnavailable === null) onOpenSettings();
        }}
        aria-disabled={settingsUnavailable !== null}
        aria-describedby={settingsUnavailable ? settingsHint : undefined}
        title="Settings"
        aria-label="Settings"
      >
        <SettingsIcon />
      </button>
      <button className={styles.newButton} onClick={onNewApplication}>
        + New application
      </button>
    </header>
  );
}
