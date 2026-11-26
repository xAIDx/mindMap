import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArchiveRestore, Share2 } from 'lucide-react-native';
import { getSetting, setSetting } from '../db/settings';
import { useScreenQuery } from '../db/useLiveQuery';
import { createBackup, formatSize, pickBackupFile, restoreBackup, shareBackup } from '../lib/backup';
import { confirmAction, showMenu } from '../lib/menu';
import { hapticSoft, playSound } from '../lib/feedback';
import { showToast } from '../lib/toast';
import { plural, recordsLabel } from '../lib/plural';
import { hand, PAPER, PAPER_SHADOW } from '../constants/palette';
import { PaperBackground } from '../components/PaperBackground';
import { PressableScale } from '../components/PressableScale';

function formatWhen(ms: number) {
  return new Date(ms).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

// Резервная копия: сохранить всё в файл / восстановить из файла
export default function BackupScreen() {
  const db = useSQLiteContext();
  const [busy, setBusy] = useState<'save' | 'restore' | null>(null);
  const last = useScreenQuery((d) => getSetting(d, 'last_backup'), [], null as string | null, ['settings']);

  const save = async () => {
    setBusy('save');
    try {
      const { uri, size, mediaCount } = await createBackup(db);
      await setSetting(db, 'last_backup', String(Date.now()));
      hapticSoft();
      showToast({ message: `Копия готова: ${formatSize(size)}, ${plural(mediaCount, 'файл', 'файла', 'файлов')}` });
      await shareBackup(uri);
    } catch (e) {
      showMenu({ title: 'Не получилось', message: String(e instanceof Error ? e.message : e), actions: [] });
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    let uri: string | null = null;
    try {
      uri = await pickBackupFile();
    } catch (e) {
      showMenu({ title: 'Не получилось', message: String(e instanceof Error ? e.message : e), actions: [] });
      return;
    }
    if (!uri) return;
    const file = uri;
    confirmAction(
      'Восстановить из копии?',
      'Всё, что сейчас есть в приложении, заменится содержимым копии. Сначала лучше сохранить текущую копию.',
      async () => {
        setBusy('restore');
        try {
          const r = await restoreBackup(db, file);
          playSound('flip');
          showToast({ message: `Готово: ${recordsLabel(r.pages)}, ${plural(r.folders, 'папка', 'папки', 'папок')}` });
          if (router.canDismiss()) router.dismissAll();
        } catch (e) {
          showMenu({ title: 'Не получилось', message: String(e instanceof Error ? e.message : e), actions: [] });
        } finally {
          setBusy(null);
        }
      },
      'Восстановить'
    );
  };

  return (
    <PaperBackground dots>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Text style={{ color: PAPER.inkSoft, fontSize: 15, lineHeight: 22 }}>
          Всё хранится только в телефоне. Сохрани копию — в ней все разделы, записи, фото и видео — и отправь её
          себе в Telegram или на Google Диск. Если телефон сломается или приложение переустановится, всё можно
          будет вернуть.
        </Text>

        <PressableScale
          disabled={busy !== null}
          onPress={save}
          style={{
            borderRadius: 18,
            padding: 18,
            backgroundColor: PAPER.ink,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            opacity: busy && busy !== 'save' ? 0.5 : 1,
            ...PAPER_SHADOW,
          }}>
          <Share2 size={26} color={PAPER.bg} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: PAPER.bg, ...hand(26) }}>{busy === 'save' ? 'Собираю копию…' : 'Сохранить копию'}</Text>
            <Text style={{ color: '#D3D1C7', fontSize: 13 }}>
              {last ? `Последняя: ${formatWhen(Number(last))}` : 'Копий ещё не было'}
            </Text>
          </View>
        </PressableScale>

        <PressableScale
          disabled={busy !== null}
          onPress={restore}
          style={{
            borderRadius: 18,
            padding: 18,
            backgroundColor: PAPER.card,
            borderWidth: 1,
            borderColor: PAPER.line,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            opacity: busy && busy !== 'restore' ? 0.5 : 1,
          }}>
          <ArchiveRestore size={26} color={PAPER.ink} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: PAPER.ink, ...hand(26) }}>
              {busy === 'restore' ? 'Восстанавливаю…' : 'Восстановить из копии'}
            </Text>
            <Text style={{ color: PAPER.inkSoft, fontSize: 13 }}>Выбрать файл mindmap-….zip</Text>
          </View>
        </PressableScale>

        <Text style={{ color: PAPER.inkSoft, fontSize: 13, lineHeight: 19 }}>
          Совет: если много видео, копия может весить сотни мегабайт — для Telegram это не проблема (до 2 ГБ).
        </Text>
      </ScrollView>
    </PaperBackground>
  );
}
