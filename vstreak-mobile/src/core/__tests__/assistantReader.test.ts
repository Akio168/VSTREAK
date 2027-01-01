import { createReader } from '@/core/assistant/reader';

function setup() {
  const done: (() => void)[] = [];
  const speaker = { speak: jest.fn((_: string, end: () => void) => void done.push(end)), stop: jest.fn() };
  const reader = createReader(speaker);
  return { reader, speaker, done, reading: () => reader.getState() };
}

test('reads until the last text is done', () => {
  const { reader, speaker, done, reading } = setup();
  reader.say('One.');
  reader.say('Two.');
  expect(speaker.speak).toHaveBeenCalledTimes(2);
  done[0]();
  expect(reading()).toBe(true);
  done[1]();
  expect(reading()).toBe(false);
});

test('stop silences, and what ends late changes nothing', () => {
  const { reader, speaker, done, reading } = setup();
  reader.say('One.');
  reader.stop();
  expect(speaker.stop).toHaveBeenCalled();
  expect(reading()).toBe(false);
  reader.say('Two.');
  done[0]();
  expect(reading()).toBe(true);
});

test('stop while silent leaves the phone alone', () => {
  const { reader, speaker } = setup();
  reader.stop();
  expect(speaker.stop).not.toHaveBeenCalled();
});
