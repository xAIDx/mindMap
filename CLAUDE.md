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
- `app/index.tsx` — главный экран: поиск, недавние записи, разделы.
  Дальше `app/section/[id].tsx` (папки раздела) → `app/folder/[id].tsx` (записи) → `app/page/[id].tsx` (страница из блоков).
- `app/trash.tsx` — корзина (записи удаляются мягко: `pages.deleted_at`, насовсем через 30 дней).
- `app/backup.tsx` + `lib/backup.ts` — резервная копия в .zip (база через `serializeAsync` + папка media, fflate),
  восстановление через ATTACH и перенос таблиц.
- `app/share.tsx` + `app/+native-intent.ts` — экран «Куда сохранить?» после «Поделиться» из других приложений.
- `db/` — схема и запросы. Разделы и папки — одна таблица `folders` (у раздела `parent_id = NULL`).
  `pages` — записи, `blocks` — блоки записи (`type` + JSON в `content`), `tags`/`page_tags`, `settings`.
- `db/useLiveQuery.ts` — `useScreenQuery` (для экранов: слушает только указанные таблицы, на скрытых экранах
  не обновляется) и `useLiveQuery` (для панели/модалок). Всегда передавать список таблиц.
- `db/search.ts` — поиск в JS (SQLite LIKE не понимает регистр кириллицы), все слова запроса должны совпасть.
- Миграции схемы — в `db/schema.ts` через `PRAGMA user_version`. Все запросы к записям фильтруют `deleted_at IS NULL`.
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
- Удаление записей и блоков — с кнопкой «Вернуть» через `showToast` из `lib/toast.ts`, а не с подтверждением.
- Файлы фото/видео удалять вместе с блоками/записями/папками (`removeMediaOfBlocks`), иначе копятся мусорные файлы.
- Shared values Reanimated менять через `.set(...)`, а не `.value =` (иначе ругается линтер React Compiler).
- Новые нативные пакеты требуют пересборки dev-клиента через EAS; JS-пакеты — нет.
- Перед сдачей: `npx tsc --noEmit` и `npx eslint app components lib db hooks constants` — должны быть чистыми.
- Дизайн: тёплая «бумага» (кремовый фон, зерно, точечная сетка), стикеры с лёгким наклоном и тенью,
  рукописные заголовки, мягкие короткие анимации без пружинного дёрганья.

## Планы
- Финальная сборка APK: `eas build -p android --profile preview`, иконка и сплэш в бумажном стиле.
- Потом: живой предпросмотр JS-анимаций (WebView), бэкап/экспорт, автопрокрутка при перетаскивании,
  режим «чертогов» (заметки узлами по меткам).

## Тема (светлая / «ночная бумага»)
- Цвета только из `PAPER` (constants/palette.ts), без захардкоженных `#fff` и т.п.
- Не сохранять `PAPER.*` в константы на уровне модуля — читать внутри компонента (иначе не поменяется при смене темы).
- Смена темы: `lib/theme.ts` → `applyPalette` → `AppShell` в `_layout` монтируется заново по `key`.
- Настройка `theme` в settings: `light` | `dark` | `system`. Для «Авто» нужен `expo-system-ui` и `userInterfaceStyle: automatic`.

## Версия 1.1 (добавлено)
- Блоки разнесены: `components/blocks/{TextBlock,SimpleBlocks,MediaBlocks,CodeBlock}.tsx`, `BlockView.tsx` — только диспетчер.
- Поиск: FTS5 (`db/search.ts`: `setupFts`, `searchAll`), миграция v4. Триггеры пишут в `search_dirty`.
- Обложки папок: `folders.cover` (миграция v3), `lib/cover.ts`.
- Фото: `thumb` (миниатюра, `makeThumb` в lib/media.ts), `marks` (отметки, `lib/marks.ts`, `MarkupEditor`).
- Код: `lib/highlight.ts` (подсветка), `LivePreview` (WebView).
- Замок: `lib/lock.ts` + `LockGate` (вне AppShell). Error Boundary: `ScreenError`, экспорт в каждом экране.
- Нативные модули проверять через `requireOptionalNativeModule` перед `require`, чтобы старая сборка не падала.
- Тесты: `__tests__/*.test.ts(x)`, RNTL 14 — `render`/`fireEvent` асинхронные (`await`). Иконки lucide замоканы в `jest/lucide-mock.js`.
- Кнопкам-иконкам — `accessibilityRole` + `accessibilityLabel` (по ним же находят элементы сценарии Maestro).
