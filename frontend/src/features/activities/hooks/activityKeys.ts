export const activityKeys = {
  forApplication: (applicationId: number) =>
    ['activities', 'application', applicationId] as const,
  html: (activityId: number) => ['activities', 'html', activityId] as const,
  doneChanges: ['activities', 'done'] as const,
};

export const agendaKeys = {
  all: ['agenda'] as const,
  from: (day: Date) => ['agenda', day.toISOString()] as const,
};
