import { useEffect, useRef } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Block } from '../db/blocks';
import { PAPER } from '../constants/palette';

import { focusers, TextBlock } from './blocks/TextBlock';
import { ChecklistBlock, HeadingBlock, LinkBlock, StickerBlock } from './blocks/SimpleBlocks';
import { ImageBlock, VideoBlock } from './blocks/MediaBlocks';
import { TableBlock } from './blocks/TableBlock';
import { CodeBlock } from './blocks/CodeBlock';
type Props = {
  block: Block;
  autoFocus?: boolean;
  onChange: (data: unknown) => void;
  onMenu: () => void;
  /** блок получил фокус — новые блоки из «+» вставятся после него */
  onFocus?: () => void;
  /** в текст вставили ссылку — превратить её в карточку */
  onPasteLink?: (url: string) => void;
  /** абзац остался пустым, когда из него ушли */
  onEmptyBlur?: () => void;
  /** последний абзац записи — растягивается вниз, чтобы можно было нажать куда угодно и писать */
  isLast?: boolean;
  /** где на экране сейчас курсор (y) — чтобы страница прокрутилась и его было видно над клавиатурой */
  onCaret?: (screenY: number) => void;
};
// Открыть абзац для письма по id (например, из «Enter» в названии)
export function focusBlock(id: number) {
  focusers.get(id)?.();
}

// Один блок на странице: слева содержимое, справа ⋮ для меню
export function BlockView({
  block,
  autoFocus,
  onChange,
  onMenu,
  onFocus,
  onPasteLink,
  onEmptyBlur,
  isLast,
  onCaret,
}: Props) {
  const p = { block, autoFocus, onChange, onFocus };

  // ПК: правый клик по блоку (фото, ссылка, стикер…) — то же меню, что ⋮.
  // По полю ввода внутри блока — обычное меню браузера «Копировать / Вставить»
  const boxRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef(onMenu);
  useEffect(() => {
    menuRef.current = onMenu;
  });
  useEffect(() => {
    const el = boxRef.current;
    if (Platform.OS !== 'web' || block.type === 'text' || !el?.addEventListener) return;
    const onContext = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('textarea, input')) return;
      e.preventDefault();
      menuRef.current();
    };
    el.addEventListener('contextmenu', onContext);
    return () => el.removeEventListener('contextmenu', onContext);
  }, [block.type]);

  return (
    <View ref={boxRef as never} className="flex-row items-start">
      <View className="flex-1">
        {block.type === 'text' && (
          <TextBlock {...p} onPasteLink={onPasteLink} onEmptyBlur={onEmptyBlur} isLast={isLast} onCaret={onCaret} />
        )}
        {block.type === 'heading' && <HeadingBlock {...p} />}
        {block.type === 'sticker' && <StickerBlock {...p} />}
        {block.type === 'checklist' && <ChecklistBlock {...p} />}
        {block.type === 'link' && <LinkBlock block={block} />}
        {block.type === 'image' && <ImageBlock block={block} onChange={onChange} />}
        {block.type === 'video' && <VideoBlock block={block} />}
        {block.type === 'code' && <CodeBlock {...p} />}
        {block.type === 'table' && <TableBlock {...p} />}
      </View>
      {/* у текста нет меню — это просто страница, а не отдельный блок */}
      {block.type !== 'text' ? (
        <Pressable onPress={onMenu} hitSlop={10} className="ml-1 px-1.5 py-2" accessibilityRole="button" accessibilityLabel="Меню блока">
          <Text style={{ color: PAPER.inkSoft, fontSize: 18 }}>⋮</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

