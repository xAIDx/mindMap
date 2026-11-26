// Кнопка «↶» в шапке записи: отменяет последнее изменение в абзаце, который сейчас редактируется
let current: (() => void) | null = null;
let listener: ((active: boolean) => void) | null = null;

export function setUndoListener(fn: ((active: boolean) => void) | null) {
  listener = fn;
}

export function setUndoTarget(fn: () => void) {
  current = fn;
  listener?.(true);
}

export function clearUndoTarget(fn: () => void) {
  if (current !== fn) return;
  current = null;
  listener?.(false);
}

export function runUndo() {
  current?.();
}
