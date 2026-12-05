import { useLayoutEffect, type ReactNode } from 'react';
import { Meta, StoryFn } from '@storybook/react';
import { ContactForm } from './ContactForm';

const ACTION = '/api/contact';

/** Answers POSTs to ACTION with `status` and `body` while mounted, and passes every other request on. */
const Answering = ({ status, body, children }: { status: number; body: object; children: ReactNode }) => {
  useLayoutEffect(() => {
    const original = window.fetch;
    window.fetch = (input, init) =>
      String(input) === ACTION && init?.method === 'POST'
        ? Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
        : original(input, init);
    return () => {
      window.fetch = original;
    };
  }, [status, body]);
  return <>{children}</>;
};

/** Answers the form's POST with `status` and `body`, for this story only. */
const answering = (status: number, body: object) => (Story: StoryFn) => (
  <Answering status={status} body={body}>
    <Story />
  </Answering>
);

export default {
  title: 'Contact/ContactForm',
  component: ContactForm,
} as Meta<typeof ContactForm>;

export const Idle: StoryFn<typeof ContactForm> = () => <ContactForm action={ACTION} />;

export const FieldErrors: StoryFn<typeof ContactForm> = () => (
  <ContactForm
    action={ACTION}
    validate={() => ({ name: 'Please enter your name.', message: 'Please enter a message.' })}
  />
);

export const Success: StoryFn<typeof ContactForm> = () => <ContactForm action={ACTION} />;
Success.decorators = [answering(200, { ok: true })];

export const Failure: StoryFn<typeof ContactForm> = () => <ContactForm action={ACTION} />;
Failure.decorators = [answering(502, { error: 'Unable to send the form' })];
