// Разрезать абзац там, где стоит курсор — чтобы новый блок (таблица, фото, список…)
// встал посередине текста, а не после всего абзаца.
// Каждый текстовый блок регистрирует здесь свою функцию «отрежь текст после курсора».
export const splitters = new Map<number, () => string | null>();

/** Отрезать у абзаца текст после курсора и вернуть его. null — резать нечего (курсор в начале/конце). */
export function splitAtCaret(blockId: number): string | null {
  return splitters.get(blockId)?.() ?? null;
}

/** Разделить текст на «до» и «после» курсора; null — если одна из частей пустая */
export function cutAt(text: string, pos: number | null): { before: string; after: string } | null {
  if (pos == null || pos <= 0 || pos >= text.length) return null;
  const before = text.slice(0, pos).replace(/\s+$/, '');
  const after = text.slice(pos).replace(/^\s+/, '');
  return before && after ? { before, after } : null;
}
