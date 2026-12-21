import { validateCredentials } from '@/core/auth/validate';

test('accepts a valid email and password', () => {
  expect(validateCredentials('a@b.co', 'longenough')).toBeNull();
});

test('rejects a malformed email', () => {
  expect(validateCredentials('not-an-email', 'longenough')).toBe('Enter a valid email address.');
  expect(validateCredentials('', 'longenough')).toBe('Enter a valid email address.');
});

test('trims whitespace around the email', () => {
  expect(validateCredentials('  a@b.co  ', 'longenough')).toBeNull();
});

test('rejects a short password', () => {
  expect(validateCredentials('a@b.co', 'short')).toBe('Password must be at least 8 characters.');
});
