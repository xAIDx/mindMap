// В тестах иконки не нужны: любая иконка lucide превращается в пустой компонент
module.exports = new Proxy(
  { __esModule: true },
  { get: (target, name) => (name in target ? target[name] : () => null) }
);
