import { useMutation, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';

export type WriteRequest = { table: string; row: { id: string } & Record<string, unknown> };

export const WRITE_KEY = ['write'] as const;

/** Idempotent: the same id always updates the same row, so a retried write cannot duplicate it. */
export async function upsertRecord({ table, row }: WriteRequest): Promise<void> {
  const { error } = await supabase.from(table).upsert(row, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

/**
 * A default mutation function is required so paused mutations restored from
 * storage after an app restart know how to run.
 */
export function registerWriteDefaults(client: QueryClient): void {
  client.setMutationDefaults(WRITE_KEY, {
    mutationFn: (req: WriteRequest) => upsertRecord(req),
    // One shared scope makes resumed writes replay serially, in the order they were queued.
    scope: { id: 'writes' },
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000),
  });
}

export function useWriteRecord() {
  return useMutation<void, Error, WriteRequest>({ mutationKey: WRITE_KEY });
}
