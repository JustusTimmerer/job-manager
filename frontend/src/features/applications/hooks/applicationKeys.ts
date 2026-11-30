export const applicationKeys = {
  all: ['applications'] as const,
  list: () => ['applications', 'list'] as const,
  detail: (id: number) => ['applications', 'detail', id] as const,
  statusChanges: ['applications', 'status'] as const,
  stageChanges: ['applications', 'stage'] as const,
};
