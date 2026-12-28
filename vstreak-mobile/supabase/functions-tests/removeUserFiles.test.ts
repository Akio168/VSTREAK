import { removeUserFiles } from '../functions/delete-account/removeUserFiles';

function bucketWith(count: number) {
  let files = Array.from({ length: count }, (_, i) => ({ name: `${i}.jpg` }));
  return {
    left: () => files.length,
    list: jest.fn(async (_folder: string, { limit }: { limit: number }) => ({ data: files.slice(0, limit), error: null })),
    remove: jest.fn(async (paths: string[]) => {
      const gone = new Set(paths);
      files = files.filter((f) => !gone.has(`user/${f.name}`));
      return { data: paths, error: null };
    }),
  };
}

test('removes more files than one page holds', async () => {
  const bucket = bucketWith(1500);
  expect(await removeUserFiles(bucket, 'user')).toBe(true);
  expect(bucket.left()).toBe(0);
  expect(bucket.remove).toHaveBeenCalledTimes(2);
});

test('a user without files needs no removal', async () => {
  const bucket = bucketWith(0);
  expect(await removeUserFiles(bucket, 'user')).toBe(true);
  expect(bucket.remove).not.toHaveBeenCalled();
});

test.each([
  ['listing fails', { list: jest.fn(async () => ({ data: null, error: { message: 'x' } })) }],
  ['removing fails', { remove: jest.fn(async () => ({ data: null, error: { message: 'x' } })) }],
  ['nothing is removed', { remove: jest.fn(async () => ({ data: [], error: null })) }],
])('reports failure when %s', async (_name, broken) => {
  expect(await removeUserFiles({ ...bucketWith(1), ...broken }, 'user')).toBe(false);
});
