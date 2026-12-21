import { useMutation, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';

export type WriteRequest = { table: string; row: { id: string } & Record<string, unknown> };

export const WRITE_KEY = ['write'] as const;

/** A write rejected by PostgREST. Keeps the Postgres error code so retries can tell it from a network failure. */
export class PostgrestWriteError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'PostgrestWriteError';
    this.code = code;
  }
}

export function hasPostgresCode(error: unknown): boolean {
  return error instanceof PostgrestWriteError && typeof error.code === 'string' && error.code !== '';
}

/** Network errors carry no code and retry with backoff; coded Postgres errors (for example RLS) stop after three retries. */
export function shouldRetryWrite(failureCount: number, error: unknown): boolean {
  return !hasPostgresCode(error) || failureCount < 3;
}

/** Idempotent: the same id always updates the same row, so a retried write cannot duplicate it. */
export async function upsertRecord({ table, row }: WriteRequest): Promise<void> {
  const { error } = await supabase.from(table).upsert(row, { onConflict: 'id' });
  if (error) throw new PostgrestWriteError(error.message, error.code);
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
    retry: shouldRetryWrite,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000),
  });
}

export function useWriteRecord() {
  return useMutation<void, Error, WriteRequest>({ mutationKey: WRITE_KEY });
}
