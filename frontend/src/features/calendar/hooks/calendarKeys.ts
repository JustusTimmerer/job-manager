export const calendarKeys = {
  all: ['calendar'] as const,
  month: (month: Date) => ['calendar', month.toISOString()] as const,
};
