# mindMap — личный блокнот-коллекция

Android-приложение (APK) для раскладывания полезного по полочкам: лайнапы Совы из Valorant по картам,
JS-анимации, ссылки из TikTok, фото, видео, заметки. Автор — Дильяр (junior frontend, React/JS).
Общаться и писать комментарии в коде — **на русском**.

## Стек
- Expo SDK 58, React Native 0.88, TypeScript, Expo Router (Stack), development build через EAS
  (`eas build -p android --profile development`), не Expo Go.
- NativeWind v4 (Tailwind) — версия зафиксирована `^4.2.7`, на v5 не обновлять без проверки.
- expo-sqlite (локальная база), Reanimated 4 + react-native-worklets, react-native-gesture-handler v3
  (новый API на хуках: `usePanGesture`, `usePinchGesture`, `useSimultaneousGestures`, `GestureDetector`),
  react-native-svg, lucide-react-native (иконки), expo-image, expo-video, expo-image-picker,
  expo-file-system (новый API `File`/`Directory`/`Paths`), expo-audio, expo-haptics, expo-sharing
  (приём «Поделиться», экспериментальный), @expo-google-fonts/caveat.
- В проекте есть `.npmrc` с `legacy-peer-deps=true` — без него npm падает на конфликтах peer-зависимостей.

## Структура
- `app/_layout.tsx` — Stack, шрифты, SQLiteProvider (`enableChangeListener: true`), `SideDrawer`, `MenuHost`.
- `app/index.tsx` → `app/section/[id].tsx` (папки раздела) → `app/folder/[id].tsx` (записи) → `app/page/[id].tsx` (страница из блоков).
- `app/share.tsx` + `app/+native-intent.ts` — экран «Куда сохранить?» после «Поделиться» из других приложений.
- `db/` — схема и запросы. Разделы и папки — одна таблица `folders` (у раздела `parent_id = NULL`).
  `pages` — записи, `blocks` — блоки записи (`type` + JSON в `content`), `tags`/`page_tags`, `settings`.
- `db/useLiveQuery.ts` — хук: грузит данные и сам перезагружает при изменении базы; при смене параметров не показывает старые данные.
- `components/` — `SideDrawer` (своя боковая панель на Reanimated), `SectionsDrawer` (её содержимое),
  `FolderShape` (SVG-контур папки с «ушком»), `FolderCard`, `PageCard`, `BlockView` (все типы блоков),
  `SortableBlocks` (перетаскивание блоков долгим нажатием), `AddBlockMenu` (кнопка «+» и меню блоков),
  `ColorPopover`, `MediaViewer` (фото/видео на весь экран, зум), `MenuHost` (своё меню вместо Alert),
  `NameDialog`, `PromptDialog`, `PaperBackground`, `PressableScale`.
- `lib/` — `feedback.ts` (звуки + вибрация, безопасно отключаются без нативных модулей), `menu.ts`
  (`showMenu`, `confirmAction`), `drawer.ts` (`openDrawer`/`closeDrawer`), `linkPreview.ts`
  (oEmbed TikTok/YouTube, разворачивание коротких vt.tiktok.com), `media.ts`, `plural.ts`.
- `constants/palette.ts` — бумажная палитра `PAPER`, цвета папок, `hand(size)` для рукописного шрифта, `PAPER_SHADOW`.
- `assets/sounds` (rustle, flip, pencil, attach, tap), `assets/paper` (текстуры зерна и точек).

## Правила и подводные камни
- **Не задавать `style` у `Pressable` функцией** (`style={({pressed}) => ...}`) — NativeWind это ломает,
  стили пропадают. Для кнопок с анимацией нажатия использовать `PressableScale`.
- **Рукописный шрифт только через `hand(size, medium?)`** — у Caveat длинные хвосты букв, без увеличенной
  высоты строки Android их обрезает.
- Вместо `Alert.alert` — `showMenu` / `confirmAction` из `lib/menu.ts` (бумажный стиль).
- Shared values Reanimated менять через `.set(...)`, а не `.value =` (иначе ругается линтер React Compiler).
- Новые нативные пакеты требуют пересборки dev-клиента через EAS; JS-пакеты — нет.
- Перед сдачей: `npx tsc --noEmit` и `npx eslint app components lib db hooks constants` — должны быть чистыми.
- Дизайн: тёплая «бумага» (кремовый фон, зерно, точечная сетка), стикеры с лёгким наклоном и тенью,
  рукописные заголовки, мягкие короткие анимации без пружинного дёрганья.

## Планы
- Финальная сборка APK: `eas build -p android --profile preview`, иконка и сплэш в бумажном стиле.
- Потом: живой предпросмотр JS-анимаций (WebView), бэкап/экспорт, автопрокрутка при перетаскивании,
  режим «чертогов» (заметки узлами по меткам).
