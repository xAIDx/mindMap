// Короткое сообщение внизу экрана с кнопкой «Вернуть»
export type ToastRequest = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** вызывается, если кнопку не нажали и сообщение исчезло */
  onExpire?: () => void;
};

let listener: ((t: ToastRequest) => void) | null = null;

export function setToastListener(fn: ((t: ToastRequest) => void) | null) {
  listener = fn;
}

export function showToast(t: ToastRequest) {
  if (listener) listener(t);
  else t.onExpire?.();
}
