import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

import { createQueryClient } from '../api/queryClient';
import { AnnouncerProvider } from '../components/AnnouncerProvider';

export function createWrapper(queryClient = createQueryClient()) {
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AnnouncerProvider>{children}</AnnouncerProvider>
      </QueryClientProvider>
    );
  };
}

export function renderWithProviders(ui: ReactElement) {
  const queryClient = createQueryClient();
  return {
    queryClient,
    ...render(ui, { wrapper: createWrapper(queryClient) }),
  };
}
