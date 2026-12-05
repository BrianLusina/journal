import { Meta, StoryFn } from '@storybook/react';
import { CookieSettingsButton } from './CookieSettingsButton';

export default {
  title: 'Site chrome/CookieSettingsButton',
  component: CookieSettingsButton,
} as Meta<typeof CookieSettingsButton>;

export const Default: StoryFn<typeof CookieSettingsButton> = () => <CookieSettingsButton />;
