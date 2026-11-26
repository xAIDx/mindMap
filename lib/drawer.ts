// Открыть/закрыть боковую панель из любого места (кнопка ☰ в шапке и т.д.)
let listener: ((open: boolean) => void) | null = null;

export function setDrawerListener(fn: ((open: boolean) => void) | null) {
  listener = fn;
}

export function openDrawer() {
  listener?.(true);
}

export function closeDrawer() {
  listener?.(false);
}
