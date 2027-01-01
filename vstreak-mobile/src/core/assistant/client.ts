import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { onlineManager } from '@tanstack/react-query';
import type { AssistantClient } from '@/core/assistant/types';
import { supabase } from '@/core/supabase/client';

// Longer than the server's own limit of 45 seconds for the model.
const TIMEOUT_MS = 60_000;

/** Calls the `assistant` function as the signed-in person. Never throws. */
export const assistantClient: AssistantClient = async (request, signal) => {
  try {
    const { data, error } = await supabase.functions.invoke('assistant', { body: request, signal, timeout: TIMEOUT_MS });
    // The conversation checks the shape of the reply.
    if (!error) return { ok: true, reply: data };
    if (error instanceof FunctionsHttpError && (await error.context.json())?.error === 'limit_reached') {
      return { ok: false, reason: 'limit' };
    }
    // Also thrown when time runs out, which is not being offline.
    if (error instanceof FunctionsFetchError && !onlineManager.isOnline()) return { ok: false, reason: 'offline' };
  } catch {
    // An error that cannot be read.
  }
  return { ok: false, reason: 'failed' };
};
