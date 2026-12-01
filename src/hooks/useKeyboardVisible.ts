import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent } from 'react-native';

export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const showEvent = Keyboard.addListener('keyboardDidShow', (_event: KeyboardEvent) => {
      setVisible(true);
    });
    const hideEvent = Keyboard.addListener('keyboardDidHide', () => {
      setVisible(false);
    });
    return () => {
      showEvent.remove();
      hideEvent.remove();
    };
  }, []);

  return visible;
}
