// Плавающее окно предпросмотра кода: одно на всё приложение.
// Блок кода просит «открой», а рисует окно PreviewHost поверх всех экранов.

export type PreviewState = {
  code: string;
  lang: string;
  /** id блока кода, который запустил окно */
  owner: number;
  /** растёт при каждом запуске — чтобы перезапускать анимацию */
  runId: number;
  full: boolean;
} | null;

let state: PreviewState = null;
let runs = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openPreview(code: string, lang: string, owner: number) {
  state = { code, lang, owner, runId: ++runs, full: state?.full ?? false };
  emit();
}

export function closePreview(owner?: number) {
  if (!state || (owner !== undefined && state.owner !== owner)) return;
  state = null;
  emit();
}

export function setPreviewFull(full: boolean) {
  if (!state) return;
  state = { ...state, full };
  emit();
}

export function getPreview() {
  return state;
}

export function subscribePreview(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
