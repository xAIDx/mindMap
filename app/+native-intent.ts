// Когда в приложение что-то «поделились» (например, ссылку из TikTok),
// система открывает его со специальным адресом. Перенаправляем на экран сохранения.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.includes('expo-sharing')) {
      return '/share';
    }
    return path;
  } catch {
    return '/';
  }
}
