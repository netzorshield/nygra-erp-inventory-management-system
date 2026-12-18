import { QueryClient } from '@tanstack/react-query';

// Server state lives in ONE cache owned by the signed-in session. Every query is stale
// immediately (the server is the single source of truth), refetches when the window regains
// focus or the network returns, and the whole cache is cleared on sign-out (App.jsx).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      gcTime: 5 * 60 * 1000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: (failureCount, error) => failureCount < 2 && ![401, 403].includes(error?.status)
    },
    mutations: { retry: false }
  }
});
