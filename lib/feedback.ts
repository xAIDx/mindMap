// Звуки бумаги и лёгкая вибрация.
// Если нативных модулей ещё нет в сборке — всё молча отключается, приложение не падает.
import type { AudioPlayer } from 'expo-audio';

type SoundName = 'rustle' | 'flip' | 'pencil' | 'tap' | 'attach';

/* eslint-disable @typescript-eslint/no-require-imports */
let Audio: typeof import('expo-audio') | null = null;
let Haptics: typeof import('expo-haptics') | null = null;
try {
  Audio = require('expo-audio');
} catch {
  Audio = null;
}
try {
  Haptics = require('expo-haptics');
} catch {
  Haptics = null;
}

const SOURCES: Record<SoundName, number> = {
  rustle: require('../assets/sounds/rustle.wav'),
  flip: require('../assets/sounds/flip.wav'),
  pencil: require('../assets/sounds/pencil.wav'),
  tap: require('../assets/sounds/tap.wav'),
  attach: require('../assets/sounds/attach.wav'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

const VOLUME: Record<SoundName, number> = {
  rustle: 0.6,
  flip: 0.55,
  pencil: 0.5,
  tap: 0.2,
  attach: 0.6,
};

let enabled = true;
let modeReady = false;
const players: Partial<Record<SoundName, AudioPlayer>> = {};

export function setFeedbackEnabled(value: boolean) {
  enabled = value;
}

export function isFeedbackEnabled() {
  return enabled;
}

export function playSound(name: SoundName) {
  if (!enabled || !Audio) return;
  try {
    if (!modeReady) {
      // mixWithOthers: не останавливаем музыку в других приложениях
      Audio.setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: false }).catch(
        () => {}
      );
      modeReady = true;
    }
    let player = players[name];
    if (!player) {
      player = Audio.createAudioPlayer(SOURCES[name]);
      players[name] = player;
    }
    player.volume = VOLUME[name];
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // звук — не главное, ошибки игнорируем
  }
}

export function hapticTap() {
  if (!enabled || !Haptics) return;
  Haptics.selectionAsync().catch(() => {});
}

export function hapticSoft() {
  if (!enabled || !Haptics) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
