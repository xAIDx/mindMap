import { describe, expect, it } from '@jest/globals';
import { foldersLabel, plural, recordsLabel } from '../lib/plural';

describe('plural — русские окончания', () => {
  it.each([
    [1, '1 запись'],
    [2, '2 записи'],
    [4, '4 записи'],
    [5, '5 записей'],
    [11, '11 записей'],
    [12, '12 записей'],
    [21, '21 запись'],
    [22, '22 записи'],
    [25, '25 записей'],
    [111, '111 записей'],
    [0, '0 записей'],
  ])('%i → %s', (n, expected) => {
    expect(recordsLabel(n)).toBe(expected);
  });

  it('папки', () => {
    expect(foldersLabel(1)).toBe('1 папка');
    expect(foldersLabel(3)).toBe('3 папки');
    expect(foldersLabel(7)).toBe('7 папок');
  });

  it('любые слова', () => {
    expect(plural(2, 'день', 'дня', 'дней')).toBe('2 дня');
  });
});
