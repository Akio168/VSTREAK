type Incoming = {
  headers: { get: (name: string) => string | null };
  body: ReadableStream<Uint8Array> | null;
};

/**
 * The body as text, or null when it is missing, breaks off or is larger than `maxBytes`.
 * Content-Length can be absent or wrong, so the bytes are counted as they arrive.
 */
export async function readBody({ headers, body }: Incoming, maxBytes: number): Promise<string | null> {
  // A shortcut: a body that says it is too large is not read at all.
  if (Number(headers.get('Content-Length')) > maxBytes || !body) return null;

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        // Not awaited: the refusal must not depend on how the sender takes it.
        reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }

  // Joined before decoding, so a character split between two chunks stays whole.
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
