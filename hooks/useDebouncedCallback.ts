import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

// Сохраняет не на каждую букву, а через паузу в наборе.
// Если экран закрывается раньше — сохраняет сразу, чтобы ничего не потерялось.
export function useDebouncedCallback<T>(fn: (value: T) => void, delay = 400) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ value: T } | null>(null);
  const fnRef = useRef(fn);
  useLayoutEffect(() => {
    fnRef.current = fn;
  });

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current) {
      const { value } = pending.current;
      pending.current = null;
      fnRef.current(value);
    }
  }, []);

  useEffect(() => flush, [flush]);

  return useCallback(
    (value: T) => {
      pending.current = { value };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [flush, delay]
  );
}
