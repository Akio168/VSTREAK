import { readBody } from '../functions/estimate-food/body';

const CAP = 10;

/** A request whose body arrives in the given chunks. With `endless` the last chunk repeats and the body never ends. */
function request(chunks: (string | number[])[], { length, endless = false }: { length?: string; endless?: boolean } = {}) {
  let next = 0;
  const source = {
    pull: jest.fn((controller: ReadableStreamDefaultController<Uint8Array>) => {
      const chunk = endless ? chunks[Math.min(next, chunks.length - 1)] : chunks[next];
      next += 1;
      if (chunk === undefined) return controller.close();
      controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk));
    }),
    cancel: jest.fn(),
  };
  const headers = new Map(length === undefined ? [] : [['Content-Length', length]]);
  return {
    source,
    req: {
      headers: { get: (name: string) => headers.get(name) ?? null },
      body: new ReadableStream<Uint8Array>(source, { highWaterMark: 0 }),
    },
  };
}

test.each([
  ['no Content-Length', undefined],
  ['a falsely low Content-Length', '3'],
])('a body over the cap with %s is cancelled without being read to its end', async (_name, length) => {
  const { req, source } = request(['aaaa'], { length, endless: true });
  expect(await readBody(req, CAP)).toBeNull();
  expect(source.cancel).toHaveBeenCalledTimes(1);
  expect(source.pull).toHaveBeenCalledTimes(3);
});

test('a body of exactly the cap is returned whole', async () => {
  const { req, source } = request(['aaaa', 'bbbb', 'cc']);
  expect(await readBody(req, CAP)).toBe('aaaabbbbcc');
  expect(source.cancel).not.toHaveBeenCalled();
});

test('one byte over the cap is refused', async () => {
  expect(await readBody(request(['aaaaa', 'bbbbbb']).req, CAP)).toBeNull();
});

test('a Content-Length over the cap is refused before anything is read', async () => {
  const { req, source } = request(['a'], { length: '11' });
  expect(await readBody(req, CAP)).toBeNull();
  expect(source.pull).not.toHaveBeenCalled();
});

test('the cap counts bytes, not characters', async () => {
  expect(await readBody(request(['é'.repeat(6)]).req, CAP)).toBeNull();
});

test('a character split between two chunks survives', async () => {
  expect(await readBody(request([[0xc3], [0xa9]]).req, CAP)).toBe('é');
});

test('a request without a body is refused', async () => {
  expect(await readBody({ headers: { get: () => null }, body: null }, CAP)).toBeNull();
});

test('a body that breaks off is refused', async () => {
  const body = new ReadableStream<Uint8Array>({ pull: (controller) => controller.error(new Error('gone')) });
  expect(await readBody({ headers: { get: () => null }, body }, CAP)).toBeNull();
});
