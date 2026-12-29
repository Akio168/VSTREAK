import type { WriteRequest } from '@/core/offline/writes';

/** What a module's action gives back: the writes to queue and the ones that undo them, or why it was refused. */
export type ActionResult<T> = { ok: true; value: T; writes: WriteRequest[]; undo: WriteRequest[] } | { ok: false; message: string };
