import { fireEvent, render, screen } from '@testing-library/react';
import { CookieSettingsButton } from './CookieSettingsButton';

describe('CookieSettingsButton', () => {
  it('opens the consent settings', () => {
    const listener = vi.fn();
    window.addEventListener('consent:open-settings', listener);
    try {
      render(<CookieSettingsButton />);
      fireEvent.click(screen.getByRole('button', { name: 'Cookie settings' }));
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('consent:open-settings', listener);
    }
  });
});
