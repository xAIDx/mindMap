import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createFolder, deleteFolder, Folder, getSections, updateFolder } from '../db/folders';
import { useLiveQuery } from '../db/useLiveQuery';
import { getTrashCount } from '../db/pages';
import { ArchiveRestore, Cloud, Trash2, Waypoints } from 'lucide-react-native';
import { setSetting } from '../db/settings';
import { hand, PAPER, textOn } from '../constants/palette';
import { coverPattern } from '../lib/cover';
import { hapticTap, isFeedbackEnabled, playSound, setFeedbackEnabled } from '../lib/feedback';
import { confirmAction, showMenu } from '../lib/menu';
import { getThemeMode, setThemeMode, THEME_MODES, type ThemeMode } from '../lib/theme';
import { getAutoStart, isDesktopApp, setAutoStart } from '../lib/desktop';
import { canLock, isLockEnabled, setLockEnabled, unlock } from '../lib/lock';
import { showToast } from '../lib/toast';
import { FolderShape } from './FolderShape';
import { NameDialog } from './NameDialog';
import { PressableScale } from './PressableScale';

type Props = { onClose: () => void };

export const DRAWER_RADIUS = 28;

// Левая панель: разделы в виде вкладок-папок
export function SectionsDrawer({ onClose }: Props) {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const sections = useLiveQuery(getSections, [], [] as Folder[], ['folders']);

  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; folder: Folder } | null>(
    null
  );
  const [sound, setSound] = useState(isFeedbackEnabled());
  const trashCount = useLiveQuery(getTrashCount, [], 0, ['pages']);
  const [theme, setTheme] = useState(getThemeMode());
  const [lock, setLock] = useState(isLockEnabled());
  // ПК: запускать вместе с Windows (null — не программа для Windows, переключатель не показываем)
  const [autoStart, setAuto] = useState<boolean | null>(null);
  useEffect(() => {
    if (isDesktopApp()) getAutoStart().then(setAuto);
  }, []);
  const toggleAutoStart = async () => {
    hapticTap();
    setAuto(await setAutoStart(!autoStart));
  };

  const toggleLock = async () => {
    hapticTap();
    if (lock) {
      setLock(false);
      setLockEnabled(false);
      setSetting(db, 'lock', 'off');
      return;
    }
    if (!(await canLock())) {
      showToast({ message: 'На телефоне не настроен отпечаток или PIN (или нужна новая сборка)' });
      return;
    }
    // включаем, только если палец/PIN правда срабатывает — иначе можно запереть себя
    if (!(await unlock())) return;
    setLock(true);
    setLockEnabled(true);
    setSetting(db, 'lock', 'on');
  };

  const pickTheme = (m: ThemeMode) => {
    if (m === theme) return;
    hapticTap();
    setTheme(m);
    setSetting(db, 'theme', m);
    // небольшая пауза, чтобы было видно нажатие, потом экраны перерисуются в новых цветах
    setTimeout(() => setThemeMode(m), 120);
  };

  const go = (path: '/trash' | '/backup' | '/map' | '/sync') => {
    hapticTap();
    onClose();
    router.push(path);
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    setFeedbackEnabled(next);
    setSetting(db, 'sound', next ? 'on' : 'off');
    if (next) playSound('tap');
  };

  const open = (id: number) => {
    playSound('rustle');
    hapticTap();
    onClose();
    // начинаем с чистого листа: возвращаемся к началу и открываем раздел
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: '/section/[id]', params: { id: String(id) } });
  };

  const sectionMenu = (s: Folder) => {
    hapticTap();
    showMenu({
      title: s.name,
      actions: [
        { label: 'Изменить', onPress: () => setDialog({ mode: 'edit', folder: s }) },
        {
          label: 'Удалить',
          destructive: true,
          onPress: () =>
            confirmAction('Удалить раздел?', 'Все папки и записи внутри тоже удалятся.', async () => {
              playSound('rustle');
              await deleteFolder(db, s.id);
              if (router.canDismiss()) router.dismissAll();
            }),
        },
      ],
    });
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: PAPER.panel,
        paddingTop: insets.top + 16,
        borderTopRightRadius: DRAWER_RADIUS,
        borderBottomRightRadius: DRAWER_RADIUS,
        overflow: 'hidden',
      }}>
      <Text className="mb-2 ml-5" style={{ color: PAPER.ink, ...hand(36) }}>
        Разделы
      </Text>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}>
        {sections.map((s) => (
          <PressableScale
            key={s.id}
            onPress={() => open(s.id)}
            onLongPress={() => sectionMenu(s)}
            delayLongPress={300}
            style={{ marginBottom: 12 }}>
            <FolderShape
              color={s.color}
              tab={9}
              tabRatio={0.6}
              radius={12}
              pattern={coverPattern(s.cover)}
              patternColor={textOn(s.color)}>
              <View style={{ height: 46, justifyContent: 'center', paddingHorizontal: 16 }}>
                <Text
                  style={{
                    color: textOn(s.color),
                    ...hand(23, true),
                    textAlign: 'right',
                  }}
                  numberOfLines={1}>
                  {s.name}
                </Text>
              </View>
            </FolderShape>
          </PressableScale>
        ))}

        <PressableScale
          onPress={() => setDialog({ mode: 'create' })}
          style={{
            marginTop: 6,
            height: 52,
            borderRadius: 14,
            justifyContent: 'center',
            alignItems: 'center',
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: PAPER.inkSoft,
          }}>
          <Text style={{ color: PAPER.inkSoft, ...hand(22, true) }}>
            + Новый раздел
          </Text>
        </PressableScale>

        {sections.length > 0 ? (
          <Text className="ml-1 mt-3 text-xs" style={{ color: PAPER.inkSoft }}>
            {Platform.OS === 'web' ? 'Правый клик по вкладке — изменить или удалить' : 'Удерживай вкладку, чтобы изменить или удалить'}
          </Text>
        ) : null}
      </ScrollView>

      <Pressable onPress={() => go('/trash')} className="mx-5 flex-row items-center border-t py-3" style={{ borderColor: PAPER.line, gap: 12 }}>
        <Trash2 size={20} color={PAPER.inkSoft} />
        <Text style={{ color: PAPER.inkSoft, flex: 1 }}>Корзина</Text>
        {trashCount ? <Text style={{ color: PAPER.inkSoft, fontSize: 13 }}>{trashCount}</Text> : null}
      </Pressable>
      <Pressable onPress={() => go('/map')} className="mx-5 flex-row items-center py-3" style={{ gap: 12 }}>
        <Waypoints size={20} color={PAPER.inkSoft} />
        <Text style={{ color: PAPER.inkSoft, flex: 1 }}>Карта связей</Text>
      </Pressable>
      <Pressable onPress={() => go('/sync')} className="mx-5 flex-row items-center py-3" style={{ gap: 12 }}>
        <Cloud size={20} color={PAPER.inkSoft} />
        <Text style={{ color: PAPER.inkSoft, flex: 1 }}>Синхронизация</Text>
      </Pressable>
      {/* резервная копия в файл — только на телефоне (на ПК записи и так на сервере) */}
      {Platform.OS !== 'web' ? (
        <Pressable onPress={() => go('/backup')} className="mx-5 flex-row items-center py-3" style={{ gap: 12 }}>
          <ArchiveRestore size={20} color={PAPER.inkSoft} />
          <Text style={{ color: PAPER.inkSoft, flex: 1 }}>Резервная копия</Text>
        </Pressable>
      ) : null}

      <View className="mx-5 flex-row items-center border-t py-3" style={{ borderColor: PAPER.line, gap: 12 }}>
        <Text style={{ color: PAPER.inkSoft, flex: 1 }}>Тема</Text>
        <View className="flex-row rounded-full p-0.5" style={{ backgroundColor: PAPER.line }}>
          {THEME_MODES.map(({ mode, label }) => (
            <Pressable
              key={mode}
              onPress={() => pickTheme(mode)}
              hitSlop={4}
              className="rounded-full px-2.5 py-1"
              style={{ backgroundColor: theme === mode ? PAPER.bg : 'transparent' }}>
              <Text style={{ color: theme === mode ? PAPER.ink : PAPER.inkSoft, fontSize: 12 }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* замок по отпечатку — только на телефоне */}
      {Platform.OS !== 'web' ? (
        <Pressable
          onPress={toggleLock}
          accessibilityRole="switch"
          accessibilityState={{ checked: lock }}
          className="mx-5 flex-row items-center justify-between py-3">
          <Text style={{ color: PAPER.inkSoft }}>Замок (отпечаток)</Text>
          <View
            className="h-6 w-11 justify-center rounded-full px-0.5"
            style={{ backgroundColor: lock ? PAPER.ink : PAPER.line }}>
            <View
              className="h-5 w-5 rounded-full"
              style={{ backgroundColor: PAPER.bg, alignSelf: lock ? 'flex-end' : 'flex-start' }}
            />
          </View>
        </Pressable>
      ) : null}

      {autoStart !== null ? (
        <Pressable
          onPress={toggleAutoStart}
          accessibilityRole="switch"
          accessibilityState={{ checked: autoStart }}
          className="mx-5 flex-row items-center justify-between py-3">
          <Text style={{ color: PAPER.inkSoft }}>Запускать вместе с Windows</Text>
          <View
            className="h-6 w-11 justify-center rounded-full px-0.5"
            style={{ backgroundColor: autoStart ? PAPER.ink : PAPER.line }}>
            <View
              className="h-5 w-5 rounded-full"
              style={{ backgroundColor: PAPER.bg, alignSelf: autoStart ? 'flex-end' : 'flex-start' }}
            />
          </View>
        </Pressable>
      ) : null}

      <Pressable
        onPress={toggleSound}
        accessibilityRole="switch"
        accessibilityState={{ checked: sound }}
        className="mx-5 flex-row items-center justify-between py-3"
        style={{ borderColor: PAPER.line, marginBottom: insets.bottom + 8 }}>
        <Text style={{ color: PAPER.inkSoft }}>Звуки и вибрация</Text>
        <View
          className="h-6 w-11 justify-center rounded-full px-0.5"
          style={{ backgroundColor: sound ? PAPER.ink : PAPER.line }}>
          <View
            className="h-5 w-5 rounded-full"
            style={{ backgroundColor: PAPER.bg, alignSelf: sound ? 'flex-end' : 'flex-start' }}
          />
        </View>
      </Pressable>

      <NameDialog
        visible={dialog !== null}
        title={dialog?.mode === 'edit' ? 'Изменить раздел' : 'Новый раздел'}
        placeholder="Название раздела"
        initialName={dialog?.mode === 'edit' ? dialog.folder.name : ''}
        initialColor={dialog?.mode === 'edit' ? dialog.folder.color : undefined}
        initialCover={dialog?.mode === 'edit' ? dialog.folder.cover : null}
        onCancel={() => setDialog(null)}
        onSave={async (name, color, cover) => {
          if (dialog?.mode === 'edit') {
            await updateFolder(db, dialog.folder.id, name, color, cover);
            setDialog(null);
          } else {
            const id = await createFolder(db, name, null, color, null, cover);
            playSound('pencil');
            setDialog(null);
            open(id);
          }
        }}
      />
    </View>
  );
}
