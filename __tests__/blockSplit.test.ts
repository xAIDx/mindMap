import { expect, test } from '@jest/globals';
import { cutAt } from '../lib/blockSplit';

test('режет посередине и убирает пустые строки на стыке', () => {
  expect(cutAt('первый абзац\n\nвторой абзац', 13)).toEqual({ before: 'первый абзац', after: 'второй абзац' });
});

test('в начале, в конце и без курсора — не режет', () => {
  expect(cutAt('текст', 0)).toBeNull();
  expect(cutAt('текст', 5)).toBeNull();
  expect(cutAt('текст', null)).toBeNull();
  expect(cutAt('текст\n\n', 5)).toBeNull();
});
