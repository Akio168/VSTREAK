import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/core/supabase/client';

export type EstimatedItem = { name: string; portion: string; kcal: number; proteinG: number; carbsG: number; fatG: number };
export type EstimateFailure = 'invalid_request' | 'unauthorized' | 'no_food' | 'limit_reached' | 'unavailable';
export type EstimateResult = { ok: true; items: EstimatedItem[]; remaining: number } | { ok: false; reason: EstimateFailure };

// Longer than the server's own limit of 60 seconds for the model.
const TIMEOUT_MS = 75_000;
const FAILURES: readonly string[] = ['invalid_request', 'unauthorized', 'no_food', 'limit_reached'];

/** A plain call, not a mutation: a queued one would store the photos and send them later. Never throws. */
export async function requestEstimate(photos: string[], note: string): Promise<EstimateResult> {
  try {
    const { data, error } = await supabase.functions.invoke('estimate-food', { body: { photos, note }, timeout: TIMEOUT_MS });
    if (!error && Array.isArray(data?.items)) return { ok: true, items: data.items, remaining: Number(data.remaining) || 0 };
    if (error instanceof FunctionsHttpError) {
      // The gateway refuses a bad token before the function runs, without our error code.
      if (error.context.status === 401) return { ok: false, reason: 'unauthorized' };
      const reason = (await error.context.json())?.error;
      if (FAILURES.includes(reason)) return { ok: false, reason };
    }
  } catch {
    // A lost connection or an unreadable answer.
  }
  return { ok: false, reason: 'unavailable' };
}
