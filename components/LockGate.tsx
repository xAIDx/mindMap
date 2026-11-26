import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { hand, PAPER } from '../constants/palette';
import { isLockEnabled, unlock } from '../lib/lock';

// через сколько в фоне приложение снова закрывается (выбор фото тоже уводит в фон — поэтому не сразу)
const RELOCK_MS = 60_000;

// Закрывает всё приложение листом бумаги, пока не приложат палец
export function LockGate() {
  const [locked, setLocked] = useState(isLockEnabled);
  const leftAt = useRef(0);
  const asking = useRef(false);

  const ask = useCallback(() => {
    if (asking.current) return;
    asking.current = true;
    unlock().then((ok) => {
      asking.current = false;
      if (ok) setLocked(false);
    });
  }, []);

  // при запуске сразу спрашиваем
  useEffect(() => {
    if (isLockEnabled()) ask();
  }, [ask]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!isLockEnabled()) return;
      if (state === 'background') {
        leftAt.current = Date.now();
      } else if (state === 'active' && leftAt.current && Date.now() - leftAt.current > RELOCK_MS) {
        leftAt.current = 0;
        setLocked(true);
        ask();
      }
    });
    return () => sub.remove();
  }, [ask]);

  if (!locked) return null;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: PAPER.bg, alignItems: 'center', justifyContent: 'center' }]}>
      <Lock size={40} color={PAPER.inkSoft} />
      <Text style={{ color: PAPER.ink, marginTop: 12, ...hand(34) }}>mindMap</Text>
      <Pressable
        onPress={ask}
        accessibilityRole="button"
        accessibilityLabel="Открыть приложение"
        style={{ marginTop: 18, backgroundColor: PAPER.ink, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 12 }}>
        <Text style={{ color: PAPER.bg, fontSize: 16 }}>Открыть</Text>
      </Pressable>
    </View>
  );
}
