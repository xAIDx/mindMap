import '../global.css';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StatusBar } from 'expo-status-bar';
import { AppState, Platform, Text } from 'react-native';
import { refreshWidget } from '../widget/refresh';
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
import { PreviewHost } from '../components/PreviewHost';
import { ToastHost } from '../components/ToastHost';
import { purgeTrash, TRASH_DAYS } from '../db/pages';
import { autoBackupIfDue } from '../lib/autoBackup';
import { startAutoSync } from '../lib/sync/auto';
import { HeaderMenuButton } from '../components/HeaderMenuButton';
import { FONT, hand, PAPER } from '../constants/palette';
import { getThemeVersion, parseThemeMode, setThemeMode, subscribeTheme } from '../lib/theme';
import { setLockEnabled } from '../lib/lock';
import { LockGate } from '../components/LockGate';
import { ShareWatcher } from '../components/ShareWatcher';
import * as Sentry from '@sentry/react-native';

Sentry.init({
  // DSN публичный, его можно хранить в коде
  dsn: 'https://f5b01da42db618c139043d1604f75419@o4512498756419584.ingest.de.sentry.io/4512498761072720',
  // в dev ошибки и так видны в терминале — шлём только из собранного APK
  enabled: !__DEV__,
  // личные заметки: без IP/пользователя и без записи экрана
  sendDefaultPii: false,
});

SplashScreen.preventAutoHideAsync().catch(() => {});

// Создаём таблицы и читаем настройки (вкл/выкл звуки)
async function init(db: SQLiteDatabase) {
  await migrate(db);
  setFeedbackEnabled((await getSetting(db, 'sound')) !== 'off');
  // тему ставим до первого кадра, чтобы не мигнуло светлым
  setThemeMode(parseThemeMode(await getSetting(db, 'theme')));
  setLockEnabled((await getSetting(db, 'lock')) === 'on');
  // записи, пролежавшие в корзине дольше 30 дней, удаляем насовсем
  purgeTrash(db, TRASH_DAYS).catch(console.warn);
  // автокопия раз в неделю — чуть позже, чтобы не тормозить запуск
  setTimeout(() => autoBackupIfDue(db).catch(console.warn), 8000);
  // синхронизация с ПК/телефоном (если вошёл в аккаунт)
  startAutoSync(db);
}

export default Sentry.wrap(function RootLayout() {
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

  // ушли из приложения — обновляем виджет на рабочем столе свежими записями
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') refreshWidget();
    });
    return () => sub.remove();
  }, []);

  // сменилась тема — пересоздаём экраны, чтобы они взяли новые цвета
  const themeVersion = useSyncExternalStore(subscribeTheme, getThemeVersion);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="mindmap.db" onInit={init} options={{ enableChangeListener: true }}>
        <AppShell key={themeVersion} />
        {/* замок поверх всего — вне AppShell, чтобы смена темы не закрывала приложение заново */}
        <LockGate />
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
});

// Всё, что зависит от цветов темы. При смене темы монтируется заново (key в RootLayout)
function AppShell() {
  return (
    <>
      <StatusBar style={PAPER.dark ? 'light' : 'dark'} />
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
          // ПК: свой заголовок с запасом под хвостики букв (иначе «mindMap» без хвоста у «p»)
          ...(Platform.OS === 'web'
            ? {
                headerTitle: ({ children }: { children: string }) => (
                  <Text numberOfLines={1} style={{ color: PAPER.ink, ...hand(28) }}>
                    {children}
                  </Text>
                ),
              }
            : null),
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: PAPER.bg },
          headerRight: () => <HeaderMenuButton />,
        }}>
        <Stack.Screen
          name="index"
          options={{ title: 'mindMap', headerLeft: () => <HeaderMenuButton />, headerRight: () => null }}
        />
        <Stack.Screen name="section/[id]" options={{ title: '' }} />
        <Stack.Screen name="folder/[id]" options={{ title: '' }} />
        <Stack.Screen name="page/[id]" options={{ title: '' }} />
        <Stack.Screen name="share" options={{ title: 'Куда сохранить?', headerRight: () => null }} />
        <Stack.Screen name="trash" options={{ title: 'Корзина' }} />
        <Stack.Screen name="tag/[name]" options={{ title: '' }} />
        <Stack.Screen name="backup" options={{ title: 'Резервная копия' }} />
        <Stack.Screen name="map" options={{ title: 'Карта связей' }} />
        <Stack.Screen name="sync" options={{ title: 'Синхронизация' }} />
      </Stack>
      <SideDrawer />
      {/* «Поделиться» из других приложений: открыть «Куда сохранить?» */}
      <ShareWatcher />
      <ToastHost />
      <MenuHost />
      {/* плавающее окно «▶ Запустить» из блоков кода */}
      <PreviewHost />
    </>
  );
}
