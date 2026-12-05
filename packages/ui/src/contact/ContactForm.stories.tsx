import { Meta, StoryFn } from '@storybook/react';
import { ContactForm } from './ContactForm';

/** Answers the form's POST with `status` and `body`, for this story only. */
const answering = (status: number, body: object) => (Story: StoryFn) => {
  window.fetch = () =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  return <Story />;
};

export default {
  title: 'Contact/ContactForm',
  component: ContactForm,
} as Meta<typeof ContactForm>;

export const Idle: StoryFn<typeof ContactForm> = () => <ContactForm action="/api/contact" />;

export const FieldErrors: StoryFn<typeof ContactForm> = () => (
  <ContactForm
    action="/api/contact"
    validate={() => ({ name: 'Please enter your name.', message: 'Please enter a message.' })}
  />
);

export const Success: StoryFn<typeof ContactForm> = () => <ContactForm action="/api/contact" />;
Success.decorators = [answering(200, { ok: true })];

export const Failure: StoryFn<typeof ContactForm> = () => <ContactForm action="/api/contact" />;
Failure.decorators = [answering(502, { error: 'Unable to send the form' })];
