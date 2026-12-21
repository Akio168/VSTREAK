import { useMutation, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';

export type WriteRequest = { table: string; row: { id: string } & Record<string, unknown> };

export const WRITE_KEY = ['write'] as const;

/** A write rejected by PostgREST. Keeps the Postgres error code and HTTP status so retries can tell failures apart. */
export class PostgrestWriteError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'PostgrestWriteError';
    this.code = code;
    this.status = status;
  }
}

export function hasPostgresCode(error: unknown): boolean {
  return error instanceof PostgrestWriteError && typeof error.code === 'string' && error.code !== '';
}

// Timeouts, rate limits and gateway outages are temporary.
const TRANSIENT_STATUSES = new Set([408, 429, 502, 503, 504]);

/** Status 0 means no connection (postgrest-js reports a failed fetch that way); the listed HTTP statuses are temporary outages. */
export function isTransientWriteError(error: unknown): boolean {
  return (
    error instanceof PostgrestWriteError &&
    error.status !== undefined &&
    (error.status === 0 || TRANSIENT_STATUSES.has(error.status))
  );
}

/** Transient errors retry with backoff without limit; any other failure stops after three retries so it cannot block the queue forever. */
export function shouldRetryWrite(failureCount: number, error: unknown): boolean {
  return isTransientWriteError(error) || failureCount < 3;
}

/** Idempotent: the same id always updates the same row, so a retried write cannot duplicate it. */
export async function upsertRecord({ table, row }: WriteRequest): Promise<void> {
  const { error, status } = await supabase.from(table).upsert(row, { onConflict: 'id' });
  if (error) throw new PostgrestWriteError(error.message, error.code, status);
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
