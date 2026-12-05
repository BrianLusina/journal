import { Meta, StoryFn } from '@storybook/react';
import { NotFound } from './NotFound';

export default {
  title: 'Site chrome/NotFound',
  component: NotFound,
} as Meta<typeof NotFound>;

export const Default: StoryFn<typeof NotFound> = () => <NotFound homeHref="#home" />;
