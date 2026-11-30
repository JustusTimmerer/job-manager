import { useQueryClient } from '@tanstack/react-query';

import { activityKeys } from '../../features/activities/hooks/activityKeys';
import { applicationKeys } from '../../features/applications/hooks/applicationKeys';
import type { ApplicationResponse } from '../../features/applications/types';
import { useAnnounce } from '../../shared/hooks/useAnnounce';
import { useRefreshSchedule } from './useRefreshSchedule';

// After an attach: say where the mail went, and read again what it changed.
export function useMailAttached(
  applications: ApplicationResponse[],
  onNotice: (message: string) => void,
) {
  const queryClient = useQueryClient();
  const announce = useAnnounce();
  const refreshSchedule = useRefreshSchedule();
  return (applicationId: number) => {
    const application = applications.find(
      (candidate) => candidate.id === applicationId,
    );
    const message = application
      ? `Mail attached to ${application.company} – ${application.title}.`
      : 'Mail attached to the new application.';
    onNotice(message);
    announce(message);
    void queryClient.invalidateQueries({ queryKey: applicationKeys.list() });
    void queryClient.invalidateQueries({
      queryKey: applicationKeys.detail(applicationId),
    });
    void queryClient.invalidateQueries({
      queryKey: activityKeys.forApplication(applicationId),
    });
    refreshSchedule();
  };
}
