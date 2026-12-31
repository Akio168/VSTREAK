import type { AssistantClient } from '@/core/assistant/types';

/** Null until there is a backend. Connecting it means replacing this value. */
export const assistantClient: AssistantClient | null = null;
