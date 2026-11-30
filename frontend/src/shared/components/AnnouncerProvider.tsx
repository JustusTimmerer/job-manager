import { type ReactNode, useCallback, useState } from 'react';

import { AnnounceContext } from '../hooks/useAnnounce';
import styles from './AnnouncerProvider.module.css';

interface AnnouncerProviderProps {
  children: ReactNode;
}

// A new element for each message, so a repeated message is announced again.
export function AnnouncerProvider({ children }: AnnouncerProviderProps) {
  const [announcement, setAnnouncement] = useState({ id: 0, message: '' });
  // Stable, so an announcement does not re-render every consumer.
  const announce = useCallback((message: string) => {
    setAnnouncement((current) => ({ id: current.id + 1, message }));
  }, []);

  return (
    <AnnounceContext value={announce}>
      {children}
      <div
        role="status"
        aria-label="Announcements"
        className={styles.visuallyHidden}
      >
        <p key={announcement.id}>{announcement.message}</p>
      </div>
    </AnnounceContext>
  );
}
