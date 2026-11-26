import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, type ErrorBoundaryProps } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { hand, PAPER } from '../constants/palette';

// Если экран упал — показываем аккуратную страничку вместо вылета всего приложения.
// Подключается в каждом экране строкой `export { ScreenError as ErrorBoundary }`
export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    // отчёт в Sentry (в собранном APK)
    Sentry.captureException(error);
  }, [error]);

  return (
    <View style={{ flex: 1, backgroundColor: PAPER.bg, padding: 28, justifyContent: 'center' }}>
      <Text style={{ color: PAPER.ink, ...hand(32) }}>Страница порвалась</Text>
      <Text style={{ color: PAPER.inkSoft, fontSize: 15, lineHeight: 21, marginTop: 6 }}>
        Что-то пошло не так при открытии. Записи в безопасности — попробуй ещё раз или вернись назад.
      </Text>
      <Text style={{ color: PAPER.inkSoft, fontSize: 12, marginTop: 12, fontFamily: 'monospace' }} numberOfLines={3}>
        {error.message}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
        <Pressable
          onPress={retry}
          accessibilityRole="button"
          style={{ backgroundColor: PAPER.ink, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 }}>
          <Text style={{ color: PAPER.bg }}>Ещё раз</Text>
        </Pressable>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          style={{ borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10, borderWidth: 1, borderColor: PAPER.line }}>
          <Text style={{ color: PAPER.inkSoft }}>Назад</Text>
        </Pressable>
      </View>
    </View>
  );
}
