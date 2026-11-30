import { QueryClient } from '@tanstack/react-query';

// The server runs on this computer. A failed request does not get better by
// itself, so the user retries. Switching windows or a network change reads
// nothing again.
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
      mutations: { retry: false },
    },
  });
}
