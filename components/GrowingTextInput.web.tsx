import { forwardRef, useEffect, useLayoutEffect, useRef, type ComponentRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

type Input = ComponentRef<typeof TextInput>;

// ближайший родитель с прокруткой (сама страница записи)
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

// подогнать высоту <textarea> под текст: без своей полосы прокрутки, листается вся страница
function fit(el: HTMLTextAreaElement) {
  const sp = scrollParent(el);
  const top = sp?.scrollTop ?? 0; // на миг поле становится ниже — не даём странице прыгнуть
  el.style.overflowY = 'hidden';
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
  if (!sp) return;
  sp.scrollTop = top;
  // пишешь в самом конце и текст ушёл за нижний край окна — подкручиваем страницу за курсором
  if (document.activeElement === el && el.selectionEnd === el.value.length) {
    const bottom = el.getBoundingClientRect().bottom;
    const edge = sp.getBoundingClientRect().bottom - 60;
    if (bottom > edge) sp.scrollTop += bottom - edge;
  }
}

// ПК: в браузере многострочное поле — <textarea> фиксированной высоты со своей прокруткой.
// Здесь оно растёт вместе с текстом, как на телефоне и как страница в Word
export const GrowingTextInput = forwardRef<Input, TextInputProps>(function GrowingTextInput(props, ref) {
  const inner = useRef<Input | null>(null);
  const el = () => inner.current as unknown as HTMLTextAreaElement | null;

  // после каждой перерисовки (текст поменялся) — подогнать высоту
  useLayoutEffect(() => {
    const t = el();
    if (t?.style) fit(t);
  });

  // поменялась ширина окна — строки переносятся иначе
  useEffect(() => {
    const onResize = () => {
      const t = el();
      if (t?.style) fit(t);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <TextInput
      // по умолчанию браузер делает поле высотой в 2 строки — начинаем с одной, дальше растёт само
      numberOfLines={1}
      {...props}
      ref={(node) => {
        inner.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
    />
  );
});
