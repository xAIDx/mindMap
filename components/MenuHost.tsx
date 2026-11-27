import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setMenuListener, type MenuRequest } from '../lib/menu';
import { hapticTap } from '../lib/feedback';
import { hand, PAPER, PAPER_SHADOW } from '../constants/palette';
import { PressableScale } from './PressableScale';

// Бумажная карточка-меню снизу экрана
export function MenuHost() {
  const [req, setReq] = useState<MenuRequest | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setMenuListener(setReq);
    return () => setMenuListener(null);
  }, []);

  const close = () => setReq(null);

  return (
    <Modal
      visible={req !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}>
      <Pressable
        onPress={close}
        style={{
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: 'rgba(44,44,42,0.35)',
          padding: 12,
          paddingBottom: insets.bottom + 12,
        }}>
        {req ? (
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: PAPER.bg,
              borderRadius: 22,
              padding: 18,
              width: '100%',
              maxWidth: 560,
              alignSelf: 'center',
              ...PAPER_SHADOW,
            }}>
            <Text style={{ color: PAPER.ink, ...hand(30) }} numberOfLines={2}>
              {req.title}
            </Text>
            {req.message ? (
              <Text className="mt-1 text-sm" style={{ color: PAPER.inkSoft }}>
                {req.message}
              </Text>
            ) : null}

            <View style={{ marginTop: 14, gap: 8 }}>
              {req.actions.map((a, i) => (
                <PressableScale
                  key={`${a.label}-${i}`}
                  onPress={() => {
                    hapticTap();
                    setReq(null);
                    a.onPress?.();
                  }}
                  scaleTo={0.98}
                  style={{
                    height: 50,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: a.destructive ? '#FAECE7' : PAPER.card,
                    borderWidth: 1,
                    borderColor: a.destructive ? '#F0997B' : PAPER.line,
                  }}>
                  <Text style={{ color: a.destructive ? '#993C1D' : PAPER.ink, fontSize: 16 }}>
                    {a.label}
                    {a.hint ? <Text style={{ color: PAPER.inkSoft }}> {a.hint} </Text> : null}
                  </Text>
                </PressableScale>
              ))}
              <Pressable
                onPress={close}
                style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: PAPER.inkSoft }}>Отмена</Text>
              </Pressable>
            </View>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
