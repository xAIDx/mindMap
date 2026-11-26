import { FlexWidget, TextWidget } from 'react-native-android-widget';

export type WidgetPage = { id: number; title: string; folder: string; color: string };

const BG = '#F6F1E6';
const CARD = '#FBF8F1';
const INK = '#2C2C2A';
const SOFT = '#5F5E5A';

// Виджет на рабочий стол: последние записи. Нажал — открылась запись.
export function RecentWidget({ pages }: { pages: WidgetPage[] }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: BG,
        borderRadius: 22,
        padding: 12,
        flexDirection: 'column',
        flexGap: 6,
      }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <TextWidget text="mindMap" style={{ fontSize: 22, fontFamily: 'Caveat_700Bold', color: INK }} />
        <TextWidget
          text="+ заметка"
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'mindmap:///?quick=1' }}
          style={{ fontSize: 13, color: SOFT }}
        />
      </FlexWidget>

      {pages.length === 0 ? (
        <TextWidget text="Здесь появятся последние записи" style={{ fontSize: 13, color: SOFT }} />
      ) : null}

      {pages.map((p) => (
        <FlexWidget
          key={p.id}
          clickAction="OPEN_URI"
          clickActionData={{ uri: `mindmap:///page/${p.id}` }}
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: CARD,
            borderRadius: 12,
            paddingVertical: 6,
            paddingHorizontal: 10,
            flexGap: 8,
          }}>
          <FlexWidget style={{ width: 6, height: 26, borderRadius: 3, backgroundColor: p.color as `#${string}` }} />
          <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
            <TextWidget
              text={p.title || 'Без названия'}
              maxLines={1}
              truncate="END"
              style={{ fontSize: 15, color: INK }}
            />
            <TextWidget text={p.folder} maxLines={1} truncate="END" style={{ fontSize: 11, color: SOFT }} />
          </FlexWidget>
        </FlexWidget>
      ))}
    </FlexWidget>
  );
}
