import { createDictation } from '@/core/assistant/dictation';
import type { Recognizer, RecognizerHandlers } from '@/core/assistant/recognizer';
import { MAX_TEXT } from '@/core/assistant/turn';
import type { Permission } from '@/core/usePermission';

jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/core/supabase/client', () => ({ supabase: {} }));

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function setup(over: Partial<Recognizer> = {}) {
  let handlers: RecognizerHandlers | undefined;
  const recognizer = {
    available: jest.fn(() => true),
    permission: jest.fn(async (): Promise<Permission> => 'granted'),
    ask: jest.fn(async (): Promise<Permission> => 'granted'),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    listen: jest.fn((next: RecognizerHandlers) => {
      handlers = next;
      return () => {
        if (handlers === next) handlers = undefined;
      };
    }),
    ...over,
  } satisfies Recognizer;
  const dictation = createDictation(recognizer);
  const words = jest.fn();
  /** What the phone would send. Nothing arrives once nobody listens. */
  const phone = {
    start: () => handlers?.start(),
    hear: (transcript: string, isFinal = false) => handlers?.result(transcript, isFinal),
    fail: (code: string) => handlers?.error(code),
    end: () => handlers?.end(),
  };
  const begin = async (draft = '') => {
    await dictation.start(draft, words);
    phone.start();
  };
  return { dictation, recognizer, words, phone, begin, status: () => dictation.getState() };
}

test('listens in English (Singapore) and adds the live words to what is typed', async () => {
  const { recognizer, words, phone, begin, status } = setup();
  await begin('Add ');
  expect(recognizer.start).toHaveBeenCalledWith('en-SG');
  expect(status()).toBe('listening');
  phone.hear('5.50');
  expect(words).toHaveBeenLastCalledWith('Add 5.50');
  phone.hear('5.50 for lunch', true);
  phone.hear('and coffee');
  expect(words).toHaveBeenLastCalledWith('Add 5.50 for lunch and coffee');
  phone.end();
  expect(status()).toBe('idle');
});

test('the words are cut to what can be sent', async () => {
  const { words, phone, begin } = setup();
  await begin('a'.repeat(MAX_TEXT - 2));
  phone.hear('lunch', true);
  expect(words.mock.calls.at(-1)![0]).toHaveLength(MAX_TEXT);
});

test('tapping again finishes, and the last words are still taken', async () => {
  const { dictation, recognizer, words, phone, begin, status } = setup();
  await begin();
  dictation.finish();
  expect(recognizer.stop).toHaveBeenCalled();
  phone.hear('lunch', true);
  expect(words).toHaveBeenLastCalledWith('lunch');
  phone.end();
  expect(status()).toBe('idle');
});

test('finishing before the phone is ready gives up', async () => {
  const { dictation, recognizer, status } = setup();
  await dictation.start('', jest.fn());
  dictation.finish();
  expect(recognizer.abort).toHaveBeenCalled();
  expect(status()).toBe('idle');
});

test('abort stops at once, and nothing that comes later is taken', async () => {
  const { dictation, recognizer, words, phone, begin, status } = setup();
  await begin();
  dictation.abort();
  expect(recognizer.abort).toHaveBeenCalled();
  phone.hear('lunch', true);
  expect(words).not.toHaveBeenCalled();
  expect(status()).toBe('idle');
});

test('abort while nothing is heard leaves the phone alone', () => {
  const { dictation, recognizer } = setup();
  dictation.abort();
  expect(recognizer.abort).not.toHaveBeenCalled();
});

test('what is left of the session before does not end the next one', async () => {
  const { dictation, words, phone, begin, status } = setup();
  await begin();
  dictation.abort();
  await dictation.start('', words);
  // The phone sends these late, before this session has started.
  phone.fail('aborted');
  phone.end();
  phone.hear('old');
  expect(status()).toBe('listening');
  expect(words).not.toHaveBeenCalled();
});

test('closed while the phone asks: it does not start afterwards', async () => {
  let answer!: (p: Permission) => void;
  const { dictation, recognizer, status } = setup({ ask: () => new Promise((resolve) => (answer = resolve)) });
  void dictation.start('', jest.fn());
  dictation.abort();
  answer('granted');
  await settle();
  expect(recognizer.start).not.toHaveBeenCalled();
  expect(status()).toBe('idle');
});

test('a second tap while the phone asks does nothing', async () => {
  const ask = jest.fn(() => new Promise<Permission>(() => {}));
  const { dictation } = setup({ ask });
  void dictation.start('', jest.fn());
  void dictation.start('', jest.fn());
  expect(ask).toHaveBeenCalledTimes(1);
});

test('going to the background stops a recording, but not the phone’s own question', async () => {
  let answer!: (p: Permission) => void;
  const { dictation, recognizer, phone, status } = setup({ ask: () => new Promise((resolve) => (answer = resolve)) });
  const started = dictation.start('', jest.fn());
  dictation.background();
  answer('granted');
  await started;
  expect(recognizer.start).toHaveBeenCalled();
  phone.start();
  dictation.background();
  expect(recognizer.abort).toHaveBeenCalled();
  expect(status()).toBe('idle');
});

test.each(['askable', 'denied'] as const)('not allowed (%s): says so and does not start', async (permission) => {
  const { dictation, recognizer, status } = setup({ ask: async () => permission });
  await dictation.start('', jest.fn());
  expect(status()).toBe(permission);
  expect(recognizer.start).not.toHaveBeenCalled();
});

test('allowed in the phone’s settings: the message goes when the app is back', async () => {
  const { dictation, status } = setup({ ask: async () => 'denied' });
  await dictation.start('', jest.fn());
  await dictation.recheck();
  expect(status()).toBe('idle');
});

test('a phone without speech recognition says so on tap', async () => {
  const { dictation, recognizer, status } = setup({ available: () => false });
  expect(status()).toBe('idle');
  await dictation.start('', jest.fn());
  expect(status()).toBe('unavailable');
  expect(recognizer.ask).not.toHaveBeenCalled();
});

test('a phone that cannot be asked, or cannot start, counts as not available', async () => {
  const first = setup({ ask: () => Promise.reject(new Error('no')) });
  await first.dictation.start('', jest.fn());
  expect(first.status()).toBe('unavailable');
  const second = setup({
    start: () => {
      throw new Error('no');
    },
  });
  await second.dictation.start('', jest.fn());
  expect(second.status()).toBe('unavailable');
});

test.each(['no-speech', 'speech-timeout', 'network', 'busy'])('%s with no words: nothing heard', async (code) => {
  const { phone, begin, status } = setup();
  await begin();
  phone.fail(code);
  phone.end();
  expect(status()).toBe('nothing');
});

test('ending with no words: nothing heard, until the message is cleared', async () => {
  const { dictation, phone, begin, status } = setup();
  await begin();
  phone.end();
  expect(status()).toBe('nothing');
  dictation.abort();
  expect(status()).toBe('idle');
});

test('an error after words were heard keeps them', async () => {
  const { words, phone, begin, status } = setup();
  await begin();
  phone.hear('lunch');
  phone.fail('network');
  phone.end();
  expect(status()).toBe('idle');
  expect(words).toHaveBeenLastCalledWith('lunch');
});

test('without English (Singapore) another English is used', async () => {
  const { recognizer, phone, dictation, status } = setup();
  await dictation.start('', jest.fn());
  for (const lang of ['en-GB', 'en-US']) {
    phone.fail('language-not-supported');
    phone.end();
    expect(recognizer.start).toHaveBeenLastCalledWith(lang);
    expect(status()).toBe('listening');
  }
  phone.fail('language-not-supported');
  phone.end();
  expect(status()).toBe('unavailable');
  expect(recognizer.start).toHaveBeenCalledTimes(3);
});

test('a service that is not allowed is not available', async () => {
  const { phone, begin, status } = setup();
  await begin();
  phone.fail('service-not-allowed');
  phone.end();
  expect(status()).toBe('unavailable');
});

test('refused while starting: says which way to allow it', async () => {
  const { phone, begin, status } = setup({ permission: async () => 'denied' });
  await begin();
  phone.fail('not-allowed');
  phone.end();
  await settle();
  expect(status()).toBe('denied');
});
