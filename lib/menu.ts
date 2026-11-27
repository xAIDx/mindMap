// Своё меню в стиле приложения вместо серого системного Alert.
// Вызов: showMenu({ title, actions }) из любого места; рисует его MenuHost в _layout.

export type MenuAction = {
  label: string;
  hint?: string;
  onPress?: () => void;
  destructive?: boolean;
};
export type MenuRequest = { title: string; message?: string; actions: MenuAction[] };

let listener: ((req: MenuRequest) => void) | null = null;

export function setMenuListener(fn: ((req: MenuRequest) => void) | null) {
  listener = fn;
}

export function showMenu(req: MenuRequest) {
  listener?.(req);
}

export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
  label = 'Удалить'
) {
  showMenu({ title, message, actions: [{ label, destructive: true, onPress: onConfirm }] });
}
