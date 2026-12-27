import { useMutation, type QueryClient } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { PostgrestWriteError, WRITE_KEY } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';

/** Holds names only, never file contents: queued requests are saved to device storage. */
export type UploadRequest = { bucket: string; path: string; localName: string };

// Starts with WRITE_KEY, so these requests are persisted and counted by the sync indicator like every other write.
export const FILE_WRITE_KEY = [...WRITE_KEY, 'file'] as const;

const pendingFolder = () => new Directory(Paths.document, 'pending-uploads');
const pendingFile = (localName: string) => new File(pendingFolder(), localName);

/** Copies a file to where it survives until it is uploaded. The system may empty the cache folder at any time. */
export async function stageUpload(sourceUri: string, localName: string): Promise<void> {
  pendingFolder().create({ intermediates: true, idempotent: true });
  await new File(sourceUri).copy(pendingFile(localName), { overwrite: true });
}

/** Where a file that is still waiting can be shown from, or null once it has been uploaded. */
export function pendingUploadUri(localName: string): string | null {
  const file = pendingFile(localName);
  return file.exists ? file.uri : null;
}

/** An upload whose file is gone is skipped. */
export function discardPendingUpload(localName: string): void {
  const file = pendingFile(localName);
  if (file.exists) file.delete();
}

/** On sign-out, together with the queue itself. */
export function clearPendingUploads(): void {
  const folder = pendingFolder();
  if (folder.exists) folder.delete();
}

type StorageFailure = { message: string; status?: number; statusCode?: string };

// Storage may answer with HTTP 400 and put the real status in `statusCode`. No status at all is a lost connection.
const failure = (error: StorageFailure) =>
  new PostgrestWriteError(error.message, undefined, Number(error.statusCode) || error.status || 0);

/** Safe to repeat: files that are already gone count as removed. */
export async function removeFiles(bucket: string, paths: string[]): Promise<void> {
  const { error } = await supabase.storage.from(bucket).remove(paths);
  if (error) throw failure(error);
}

/** Safe to repeat: a file that is already there counts as uploaded. */
export async function runUpload({ bucket, path, localName }: UploadRequest): Promise<void> {
  const file = pendingFile(localName);
  // Deleted after its upload or with its meal, so there is nothing left to do.
  if (!file.exists) return;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, await file.arrayBuffer(), { contentType: 'image/jpeg', upsert: false });
  if (error) {
    const problem = failure(error);
    if (problem.status !== 409) throw problem;
  }
  discardPendingUpload(localName);
}

/** Call after `registerWriteDefaults`, whose retry rules it builds on. */
export function registerFileWriteDefaults(client: QueryClient): void {
  client.setMutationDefaults(FILE_WRITE_KEY, {
    mutationFn: (request: UploadRequest) => runUpload(request),
    // A queue of their own, so a slow photo never holds back other writes.
    scope: { id: 'files' },
  });
}

export function useUpload() {
  return useMutation<void, Error, UploadRequest>({ mutationKey: FILE_WRITE_KEY });
}
