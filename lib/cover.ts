// Обложки папок: узор, нарисованный прямо на папке, или своё фото-«наклейка»
export type CoverPattern = 'grid' | 'lines' | 'dots' | 'stripes';

export const COVER_PATTERNS: { kind: CoverPattern; label: string }[] = [
  { kind: 'grid', label: 'Клетка' },
  { kind: 'lines', label: 'Линейка' },
  { kind: 'dots', label: 'Точки' },
  { kind: 'stripes', label: 'Полоски' },
];

const PREFIX = 'pattern:';

export function patternCover(kind: CoverPattern) {
  return PREFIX + kind;
}

/** узор из значения обложки или null, если это не узор */
export function coverPattern(cover: string | null | undefined): CoverPattern | null {
  if (!cover?.startsWith(PREFIX)) return null;
  const kind = cover.slice(PREFIX.length);
  return COVER_PATTERNS.some((p) => p.kind === kind) ? (kind as CoverPattern) : null;
}

/** обложка — это файл фото (а не узор) */
export function isPhotoCover(cover: string | null | undefined): cover is string {
  return !!cover && !cover.startsWith(PREFIX);
}
