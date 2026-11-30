export const pendingMailKeys = {
  list: ['pending-mails', 'list'] as const,
  detail: (id: string) => ['pending-mails', 'detail', id] as const,
};
