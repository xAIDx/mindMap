import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { runSync } from '../lib/sync/auto';
import { getSyncStatus, subscribeSyncStatus } from '../lib/sync/status';
import { confirmAction } from '../lib/menu';
import { hand, PAPER, PAPER_SHADOW } from '../constants/palette';
import { PaperBackground } from '../components/PaperBackground';
import { PressableScale } from '../components/PressableScale';

function formatWhen(ms: number) {
  return new Date(ms).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

// понятные сообщения вместо английских ошибок сервера
function humanError(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'Неверная почта или пароль';
  if (/already registered/i.test(msg)) return 'Такая почта уже зарегистрирована — нажми «Войти»';
  if (/at least 6/i.test(msg)) return 'Пароль — минимум 6 символов';
  if (/email not confirmed/i.test(msg)) return 'Почта не подтверждена: в Supabase выключи «Confirm email»';
  if (/network|fetch/i.test(msg)) return 'Нет связи с сервером. Проверь интернет';
  const wait = msg.match(/after (\d+) seconds/i);
  if (wait) return `Слишком часто. Подожди ${wait[1]} сек. и попробуй ещё раз`;
  if (/rate limit/i.test(msg)) return 'Слишком много попыток. Подожди пару минут';
  return msg;
}

// Синхронизация телефон ↔ ПК: вход в аккаунт и состояние
export default function SyncScreen() {
  const db = useSQLiteContext();
  const sb = supabase();
  const status = useSyncExternalStore(subscribeSyncStatus, getSyncStatus);
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  if (!sb) {
    return (
      <PaperBackground>
        <View style={{ padding: 24, gap: 12 }}>
          <CloudOff size={32} color={PAPER.inkSoft} />
          <Text style={{ color: PAPER.ink, ...hand(28) }}>Сервер ещё не настроен</Text>
          <Text style={{ color: PAPER.inkSoft, lineHeight: 20 }}>
            Нужно вписать адрес и ключ Supabase в файл constants/supabase.ts.
          </Text>
        </View>
      </PaperBackground>
    );
  }

  const auth = async (mode: 'in' | 'up') => {
    setError('');
    setBusy(true);
    try {
      const creds = { email: email.trim(), password };
      if (mode === 'in') {
        const { error: e } = await sb.auth.signInWithPassword(creds);
        if (e) setError(humanError(e.message));
      } else {
        const { data, error: e } = await sb.auth.signUp(creds);
        if (e) setError(humanError(e.message));
        // аккаунт создан, но сервер ждёт подтверждения почты — входа ещё нет
        else if (!data.session)
          setError('Аккаунт создан, но сервер просит подтвердить почту: открой письмо от Supabase и нажми ссылку, потом «Войти». Или выключи «Confirm email» в Supabase.');
      }
    } finally {
      setBusy(false);
    }
  };

  const field = {
    backgroundColor: PAPER.field,
    borderColor: PAPER.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: PAPER.ink,
    fontSize: 16,
  };

  return (
    <PaperBackground>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: PAPER.inkSoft, lineHeight: 20 }}>
          Один аккаунт на телефоне и на ПК — и записи сами появляются на обоих. Пишешь на ПК, через пару секунд
          видишь на телефоне.
        </Text>

        {session ? (
          <>
            <View
              style={{
                borderRadius: 18,
                padding: 18,
                backgroundColor: PAPER.card,
                borderWidth: 1,
                borderColor: PAPER.line,
                gap: 6,
                ...PAPER_SHADOW,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Cloud size={24} color={PAPER.ink} />
                <Text style={{ color: PAPER.ink, ...hand(26), flex: 1 }} numberOfLines={1}>
                  {session.user.email}
                </Text>
                {status.state === 'syncing' ? <ActivityIndicator color={PAPER.inkSoft} /> : null}
              </View>
              <Text style={{ color: status.state === 'error' ? '#B3261E' : PAPER.inkSoft, fontSize: 13 }}>
                {status.state === 'syncing'
                  ? 'Синхронизирую…'
                  : status.state === 'error'
                    ? `Не получилось: ${humanError(status.message ?? '')}`
                    : status.last
                      ? `Синхронизировано: ${formatWhen(status.last)}`
                      : 'Ещё не синхронизировалось'}
              </Text>
            </View>

            <PressableScale
              disabled={status.state === 'syncing'}
              onPress={() => runSync(db)}
              style={{ borderRadius: 16, padding: 16, backgroundColor: PAPER.ink, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <RefreshCw size={22} color={PAPER.bg} />
              <Text style={{ color: PAPER.bg, ...hand(24) }}>Синхронизировать сейчас</Text>
            </PressableScale>

            <PressableScale
              onPress={() =>
                confirmAction(
                  'Выйти из аккаунта?',
                  'Записи останутся на этом устройстве, но перестанут синхронизироваться.',
                  () => sb.auth.signOut(),
                  'Выйти'
                )
              }
              style={{ borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <LogOut size={20} color={PAPER.inkSoft} />
              <Text style={{ color: PAPER.inkSoft }}>Выйти из аккаунта</Text>
            </PressableScale>
          </>
        ) : (
          <>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Почта"
              placeholderTextColor={PAPER.inkSoft}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              style={field}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Пароль (от 6 символов)"
              placeholderTextColor={PAPER.inkSoft}
              secureTextEntry
              autoComplete="password"
              onSubmitEditing={() => auth('in')}
              style={field}
            />
            {error ? <Text style={{ color: '#B3261E' }}>{error}</Text> : null}
            <PressableScale
              disabled={busy || !email || !password}
              onPress={() => auth('in')}
              style={{ borderRadius: 16, padding: 16, backgroundColor: PAPER.ink, alignItems: 'center', opacity: busy ? 0.6 : 1 }}>
              <Text style={{ color: PAPER.bg, ...hand(24) }}>{busy ? 'Вхожу…' : 'Войти'}</Text>
            </PressableScale>
            <PressableScale
              disabled={busy || !email || !password}
              onPress={() => auth('up')}
              style={{ borderRadius: 16, padding: 14, borderWidth: 1, borderColor: PAPER.line, alignItems: 'center' }}>
              <Text style={{ color: PAPER.ink }}>Создать аккаунт</Text>
            </PressableScale>
            <Text style={{ color: PAPER.inkSoft, fontSize: 13, lineHeight: 19 }}>
              Первый раз: «Создать аккаунт» на одном устройстве, потом «Войти» с той же почтой и паролем на втором.
              Записи, которые уже есть на обоих, сложатся вместе — ничего не пропадёт.
            </Text>
          </>
        )}
      </ScrollView>
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../components/ScreenError';
