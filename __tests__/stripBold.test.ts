import { expect, test } from '@jest/globals';
import { stripBold } from '../lib/richText';

test('убирает жирный', () => {
  expect(stripBold('**npm run** делает **сборку**')).toBe('npm run делает сборку');
  expect(stripBold('1. **Заголовок:** текст')).toBe('1. Заголовок: текст');
  expect(stripBold('__жирный__ и snake_case_name')).toBe('жирный и snake_case_name');
});

test('обычный текст не трогает', () => {
  expect(stripBold('2 * 3 = 6')).toBe('2 * 3 = 6');
  expect(stripBold('')).toBe('');
});
