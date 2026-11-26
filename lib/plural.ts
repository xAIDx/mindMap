// Русские окончания: plural(1, 'запись', 'записи', 'записей') → «1 запись»
export function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  let word = many;
  if (mod10 === 1 && mod100 !== 11) word = one;
  else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) word = few;
  return `${n} ${word}`;
}

export const recordsLabel = (n: number) => plural(n, 'запись', 'записи', 'записей');
export const foldersLabel = (n: number) => plural(n, 'папка', 'папки', 'папок');
