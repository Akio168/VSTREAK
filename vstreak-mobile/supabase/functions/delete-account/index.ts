import { json, serveUser } from '../_shared/auth.ts';
import { removeUserFiles } from './removeUserFiles.ts';

// Every bucket in which users own files. A new bucket must be added here.
const USER_BUCKETS = ['food-photos'];

serveUser(async (_req, admin, userId) => {
  // Files first: they do not cascade, and a user who still owns files cannot be deleted.
  for (const name of USER_BUCKETS) {
    if (!(await removeUserFiles(admin.storage.from(name), userId))) return json(500, { error: 'Delete failed' });
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return json(500, { error: 'Delete failed' });
  return json(200, { ok: true });
});
