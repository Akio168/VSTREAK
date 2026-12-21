import { MutationObserver, QueryClient } from '@tanstack/react-query';
import {
  PostgrestWriteError,
  WRITE_KEY,
  type WriteRequest,
  isTransientWriteError,
  registerWriteDefaults,
  shouldRetryWrite,
  upsertRecord,
} from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

const mockUpsert = jest.fn();
const from = supabase.from as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockUpsert.mockResolvedValue({ error: null, status: 201 });
  from.mockReturnValue({ upsert: mockUpsert });
});

const err = (status?: number, code?: string) => new PostgrestWriteError('x', code, status);

describe('isTransientWriteError', () => {
  test.each([0, 408, 429, 502, 503, 504])('status %i is transient', (status) => {
    expect(isTransientWriteError(err(status))).toBe(true);
  });

  test.each([200, 201, 204, 299])('success status %i with an error body (proxy page) is transient', (status) => {
    expect(isTransientWriteError(err(status))).toBe(true);
  });

  test.each([199, 300])('status %i is not transient', (status) => {
    expect(isTransientWriteError(err(status))).toBe(false);
  });

  test.each([400, 401, 403, 404, 409, 500])('status %i is not transient', (status) => {
    expect(isTransientWriteError(err(status))).toBe(false);
  });

  test('unknown status, coded errors, JS errors and non-errors are not transient', () => {
    expect(isTransientWriteError(err(undefined))).toBe(false);
    expect(isTransientWriteError(err(403, '42501'))).toBe(false);
    expect(isTransientWriteError(new Error('boom'))).toBe(false);
    expect(isTransientWriteError('nope')).toBe(false);
    expect(isTransientWriteError(null)).toBe(false);
  });
});

describe('shouldRetryWrite', () => {
  test.each([0, 3, 50, 1000])('retries a no-connection error at failure %i', (n) => {
    expect(shouldRetryWrite(n, err(0))).toBe(true);
  });

  test.each([0, 3, 50, 1000])('retries a 503 at failure %i', (n) => {
    expect(shouldRetryWrite(n, err(503))).toBe(true);
  });

  test.each([0, 3, 50])('retries a status-200 error at failure %i', (n) => {
    expect(shouldRetryWrite(n, err(200))).toBe(true);
  });

  const permanent: [string, unknown][] = [
    ['a coded error', err(403, '42501')],
    ['a code-less 500', err(500)],
    ['a code-less error with unknown status', err(undefined)],
    ['a plain JS error', new Error('boom')],
  ];

  test.each(permanent)('%s retries three times, then stops', (_name, error) => {
    for (const n of [0, 1, 2]) expect(shouldRetryWrite(n, error)).toBe(true);
    for (const n of [3, 4, 100]) expect(shouldRetryWrite(n, error)).toBe(false);
  });
});

describe('upsertRecord errors', () => {
  test('carries code and status from a rejected response', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'x', code: '42501' }, status: 403 });
    const error = await upsertRecord({ table: 't', row: { id: '1' } }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PostgrestWriteError);
    expect((error as PostgrestWriteError).code).toBe('42501');
    expect((error as PostgrestWriteError).status).toBe(403);
  });

  test('carries status 0 from a fetch failure', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'Failed to fetch', code: '' }, status: 0 });
    const error = await upsertRecord({ table: 't', row: { id: '1' } }).catch((e: unknown) => e);
    expect((error as PostgrestWriteError).status).toBe(0);
    expect(isTransientWriteError(error)).toBe(true);
  });

  test('a 2xx response with a non-JSON error body throws a code-less retryable error', async () => {
    mockUpsert.mockResolvedValue({ error: { message: '<html>login</html>' }, status: 200 });
    const error = await upsertRecord({ table: 't', row: { id: '1' } }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PostgrestWriteError);
    expect((error as PostgrestWriteError).status).toBe(200);
    expect((error as PostgrestWriteError).code).toBeUndefined();
    expect(shouldRetryWrite(5, error)).toBe(true);
  });

  test('resolves on success', async () => {
    mockUpsert.mockResolvedValue({ error: null, status: 201 });
    await expect(upsertRecord({ table: 't', row: { id: '1' } })).resolves.toBeUndefined();
  });
});

describe('write queue', () => {
  test('a permanently failing code-less 500 stops after 4 attempts and does not block the next write', async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
    registerWriteDefaults(client);
    client.setMutationDefaults(WRITE_KEY, { ...client.getMutationDefaults(WRITE_KEY), retryDelay: () => 0 });
    mockUpsert.mockImplementation(async (row: { id: string }) =>
      row.id === 'bad' ? { error: { message: '<html>oops</html>' }, status: 500 } : { error: null, status: 201 },
    );

    const bad = new MutationObserver<void, Error, WriteRequest>(client, { mutationKey: WRITE_KEY });
    const good = new MutationObserver<void, Error, WriteRequest>(client, { mutationKey: WRITE_KEY });
    const badResult = bad.mutate({ table: 't', row: { id: 'bad' } }).catch((e: unknown) => e);
    const goodResult = good.mutate({ table: 't', row: { id: 'good' } });

    expect(await badResult).toBeInstanceOf(PostgrestWriteError);
    await expect(goodResult).resolves.toBeUndefined();
    const ids = mockUpsert.mock.calls.map((c) => c[0].id);
    expect(ids).toEqual(['bad', 'bad', 'bad', 'bad', 'good']);
  });
});
