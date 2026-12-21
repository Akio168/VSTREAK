import { fetchAll } from '@/core/supabase/fetchAll';

const ok = (data: number[]) => Promise.resolve({ data, error: null });

test('returns one short page as is', async () => {
  const page = jest.fn().mockReturnValue(ok([1, 2, 3]));
  expect(await fetchAll<number>(page, 5)).toEqual([1, 2, 3]);
  expect(page).toHaveBeenCalledTimes(1);
  expect(page).toHaveBeenCalledWith(0, 4);
});

test('keeps asking until a page comes back short', async () => {
  const page = jest
    .fn()
    .mockReturnValueOnce(ok([1, 2]))
    .mockReturnValueOnce(ok([3, 4]))
    .mockReturnValueOnce(ok([5]));
  expect(await fetchAll<number>(page, 2)).toEqual([1, 2, 3, 4, 5]);
  expect(page.mock.calls).toEqual([[0, 1], [2, 3], [4, 5]]);
});

test('an exactly full last page costs one extra empty request', async () => {
  const page = jest.fn().mockReturnValueOnce(ok([1, 2])).mockReturnValueOnce(ok([]));
  expect(await fetchAll<number>(page, 2)).toEqual([1, 2]);
  expect(page).toHaveBeenCalledTimes(2);
});

test('throws the error message when a page fails', async () => {
  const page = jest.fn().mockReturnValue(Promise.resolve({ data: null, error: { message: 'boom' } }));
  await expect(fetchAll<number>(page, 2)).rejects.toThrow('boom');
});

test('treats null data without an error as an empty page', async () => {
  const page = jest.fn().mockReturnValue(Promise.resolve({ data: null, error: null }));
  expect(await fetchAll<number>(page, 2)).toEqual([]);
});
