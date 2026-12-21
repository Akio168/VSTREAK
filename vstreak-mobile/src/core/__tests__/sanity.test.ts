import { localAlias } from '@/core/aliasTarget';

test('jest runs and the @/ alias resolves', () => {
  expect(localAlias()).toBe('ok');
});
