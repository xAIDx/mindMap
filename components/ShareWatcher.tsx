// «Сторож» для «Поделиться»: при запуске и при каждом возвращении в приложение
// проверяет, не прислали ли нам ссылку/фото/текст. Если прислали, а экран «Куда сохранить?»
// ещё не открыт, открывает его.
// Зачем, если есть +native-intent.ts: тот срабатывает один раз при открытии, и его переход
// теряется, когда экраны пересоздаются (например, при ночной теме) или приложение уже было открыто.
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { router, usePathname, useRootNavigationState } from 'expo-router';
import { getSharedPayloads } from 'expo-sharing';

// что уже открывали — чтобы после «назад» тот же самый «Поделиться» не открывался снова и снова
let handled = '';

export function ShareWatcher() {
  const pathname = usePathname();
  const navReady = !!useRootNavigationState()?.key;

  useEffect(() => {
    if (Platform.OS === 'web' || !navReady) return;
    const check = () => {
      let sig = '';
      try {
        const payloads = getSharedPayloads();
        if (!payloads.length) {
          handled = ''; // всё сохранено — ту же ссылку потом можно прислать ещё раз
          return;
        }
        sig = JSON.stringify(payloads.map((p) => [p.shareType, p.value]));
      } catch {
        return; // в старой сборке модуля может не быть
      }
      if (sig === handled || pathname === '/share') {
        handled = sig;
        return;
      }
      handled = sig;
      router.push('/share');
    };
    // даём навигации и +native-intent отработать первыми
    const t = setTimeout(check, 400);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setTimeout(check, 400);
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [navReady, pathname]);

  return null;
}
