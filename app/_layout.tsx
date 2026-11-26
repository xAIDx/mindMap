import '../global.css';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Stack } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts, Caveat_500Medium, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { migrate } from '../db/schema';
import { getSetting } from '../db/settings';
import { setFeedbackEnabled } from '../lib/feedback';
import { SideDrawer } from '../components/SideDrawer';
import { MenuHost } from '../components/MenuHost';
import { ToastHost } from '../components/ToastHost';
import { purgeTrash, TRASH_DAYS } from '../db/pages';
import { HeaderMenuButton } from '../components/HeaderMenuButton';
import { FONT, PAPER } from '../constants/palette';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Создаём таблицы и читаем настройки (вкл/выкл звуки)
async function init(db: SQLiteDatabase) {
  await migrate(db);
  setFeedbackEnabled((await getSetting(db, 'sound')) !== 'off');
  // записи, пролежавшие в корзине дольше 30 дней, удаляем насовсем
  purgeTrash(db, TRASH_DAYS).catch(console.warn);
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Caveat_500Medium, Caveat_700Bold });
  // Страховка: если шрифт почему-то грузится дольше 2.5 с — показываем приложение без него
  const [timedOut, setTimedOut] = useState(false);
  const ready = fontsLoaded || !!fontError || timedOut;

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (fontError) console.warn('Шрифт не загрузился:', fontError);
  }, [fontError]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="mindmap.db" onInit={init} options={{ enableChangeListener: true }}>
        {/* Стек: каждый раздел/папка/запись — новый экран с плавным сдвигом, «назад» плавно возвращает */}
        <Stack
          screenOptions={{
            animation: 'slide_from_right',
            animationDuration: 280,
            gestureEnabled: true,
            headerStyle: { backgroundColor: PAPER.bg },
            headerShadowVisible: false,
            headerTintColor: PAPER.ink,
            headerTitleStyle: { fontFamily: FONT.hand, fontSize: 28 },
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: PAPER.bg },
            headerRight: () => <HeaderMenuButton />,
          }}>
          <Stack.Screen
            name="index"
            options={{ title: 'Мои полки', headerLeft: () => <HeaderMenuButton />, headerRight: () => null }}
          />
          <Stack.Screen name="section/[id]" options={{ title: '' }} />
          <Stack.Screen name="folder/[id]" options={{ title: '' }} />
          <Stack.Screen name="page/[id]" options={{ title: '' }} />
          <Stack.Screen name="share" options={{ title: 'Куда сохранить?', headerRight: () => null }} />
          <Stack.Screen name="trash" options={{ title: 'Корзина' }} />
          <Stack.Screen name="tag/[name]" options={{ title: '' }} />
          <Stack.Screen name="backup" options={{ title: 'Резервная копия' }} />
        </Stack>
        <SideDrawer />
        <ToastHost />
        <MenuHost />
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
