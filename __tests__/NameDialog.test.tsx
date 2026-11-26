import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { NameDialog } from '../components/NameDialog';

describe('NameDialog', () => {
  it('не даёт сохранить пустое название', async () => {
    const onSave = jest.fn();
    await render(<NameDialog visible title="Новая папка" onCancel={() => {}} onSave={onSave} />);
    await fireEvent.press(screen.getByText('Сохранить'));
    expect(screen.getByText('Введи название')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('сохраняет название без лишних пробелов, цвет и обложку', async () => {
    const onSave = jest.fn();
    await render(<NameDialog visible title="Новая папка" placeholder="Название папки" onCancel={() => {}} onSave={onSave} />);
    await fireEvent.changeText(screen.getByPlaceholderText('Название папки'), '  Ascent  ');
    await fireEvent.press(screen.getByText('Клетка'));
    await fireEvent.press(screen.getByText('Сохранить'));
    expect(onSave).toHaveBeenCalledWith('Ascent', '#FAC775', 'pattern:grid');
  });

  it('«Отмена» закрывает окно', async () => {
    const onCancel = jest.fn();
    await render(<NameDialog visible title="Новая папка" onCancel={onCancel} onSave={() => {}} />);
    await fireEvent.press(screen.getByText('Отмена'));
    expect(onCancel).toHaveBeenCalled();
  });
});
