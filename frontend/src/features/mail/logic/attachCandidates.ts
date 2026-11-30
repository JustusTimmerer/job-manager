import type { ApplicationResponse } from '../../applications/types';
import type { MailSuggestionResponse, PendingMailResponse } from '../types';

export interface SuggestedApplication {
  suggestion: MailSuggestionResponse;
  application: ApplicationResponse;
}

// The other applications come with the latest status change first.
export function attachCandidates(
  mail: PendingMailResponse,
  applications: ApplicationResponse[],
  search: string,
) {
  const applicationsById = new Map(applications.map((a) => [a.id, a]));
  const suggested: SuggestedApplication[] = mail.suggestions.flatMap(
    (suggestion) => {
      const application = applicationsById.get(suggestion.applicationId);
      return application ? [{ suggestion, application }] : [];
    },
  );
  const suggestedIds = new Set(mail.suggestions.map((s) => s.applicationId));
  const needle = search.trim().toLowerCase();
  const others = applications
    .filter((a) => !suggestedIds.has(a.id))
    .filter(
      (a) =>
        !needle ||
        `${a.company} ${a.title} ${a.location ?? ''}`
          .toLowerCase()
          .includes(needle),
    )
    .sort(
      (first, second) =>
        Date.parse(second.statusChangedAt) - Date.parse(first.statusChangedAt),
    );
  const alreadyAttached = mail.attachedTo
    .map((id) => applicationsById.get(id))
    .filter((a): a is ApplicationResponse => !!a);
  return { suggested, others, alreadyAttached };
}
