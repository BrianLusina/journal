import { Meta, StoryFn } from '@storybook/react';
import { ChipList } from './ChipList';

export default {
  title: 'Components/ChipList',
  component: ChipList,
} as Meta<typeof ChipList>;

export const Default: StoryFn<typeof ChipList> = () => <ChipList label="Stack" items={['TypeScript', 'Astro', 'Sanity']} />;

export const Small: StoryFn<typeof ChipList> = () => (
  <ChipList label="Working with" items={['Distributed systems', 'Platform engineering']} size="sm" />
);
