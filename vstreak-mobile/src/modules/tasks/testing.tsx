// Shared by the tests of this module's hooks. Nothing in the app imports it.
import type { ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createAppQueryClient } from '@/core/offline/OfflineProvider';

export const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function setup(): { client: QueryClient; wrapper: (props: { children: ReactNode }) => ReactNode } {
  const client = createAppQueryClient();
  client.setDefaultOptions({ queries: { gcTime: Infinity, retry: false, networkMode: 'offlineFirst' }, mutations: { gcTime: Infinity } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}
