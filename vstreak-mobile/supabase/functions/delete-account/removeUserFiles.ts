type Failure = { message: string } | null;
/** The part of a storage bucket that is needed here. */
export type Bucket = {
  list(folder: string, options: { limit: number }): PromiseLike<{ data: { name: string }[] | null; error: Failure }>;
  remove(paths: string[]): PromiseLike<{ data: unknown[] | null; error: Failure }>;
};

const PAGE = 1000;

/** Removes every file directly in the user's folder. Resolves to false when anything may be left. */
export async function removeUserFiles(bucket: Bucket, userId: string): Promise<boolean> {
  for (;;) {
    // Always the first page: the files of the page before are gone.
    const { data: files, error } = await bucket.list(userId, { limit: PAGE });
    if (error || !files) return false;
    if (files.length === 0) return true;
    const { data: removed, error: removeError } = await bucket.remove(files.map((f) => `${userId}/${f.name}`));
    // Removing nothing without an error would repeat forever.
    if (removeError || !removed || removed.length === 0) return false;
  }
}
