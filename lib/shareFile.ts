// Телефон: сохранить текст во временный файл и открыть «Поделиться»
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function shareTextFile(name: string, text: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: 'Поделиться записью', UTI: 'net.daringfireball.markdown' });
}
