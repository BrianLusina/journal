import type { FC } from 'react';
import { openConsentSettings } from '../consent/ConsentBanner';

/** Shows the consent banner again, so a reader can change or withdraw their choice. */
export const CookieSettingsButton: FC = () => (
  <button
    type="button"
    onClick={openConsentSettings}
    className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
  >
    Cookie settings
  </button>
);
