import { requireOptionalNativeModule } from 'expo';

// Замок на приложение: отпечаток пальца / лицо / PIN телефона.
// Включается в боковой панели, хранится в settings ('lock' = 'on')

let enabled = false;

export function setLockEnabled(on: boolean) {
  enabled = on;
}

export function isLockEnabled() {
  return enabled;
}

function auth() {
  // в старой сборке модуля нет — замок просто недоступен
  if (!requireOptionalNativeModule('ExpoLocalAuthentication')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-local-authentication') as typeof import('expo-local-authentication');
}

/** на телефоне есть отпечаток/лицо или хотя бы PIN */
export async function canLock() {
  const LA = auth();
  if (!LA) return false;
  try {
    return (await LA.hasHardwareAsync()) && (await LA.isEnrolledAsync());
  } catch {
    return false;
  }
}

/** показать системное окно «приложите палец». true — открыли */
export async function unlock() {
  const LA = auth();
  if (!LA) return true;
  try {
    const res = await LA.authenticateAsync({
      promptMessage: 'Открыть mindMap',
      cancelLabel: 'Отмена',
      // если отпечаток не сработал — можно ввести PIN телефона
      disableDeviceFallback: false,
    });
    return res.success;
  } catch {
    return false;
  }
}
