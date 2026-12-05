import { contactSchema, subscribeSchema } from '../../schemas';
import { createFormHandler, resend } from '../forms/handler';

/** The sites a contact form can be mounted on. */
export type ContactSite = 'blog' | 'home' | 'folio';

/** Collapses each line break to one space, so a reader's text can't add an email header. */
const oneLine = (text: string) => text.replace(/[\r\n]+/g, ' ');

/**
 * Emails a contact form message to the owner through Resend. Replies go to the reader. The site is
 * the one the handler is mounted on, never one named in the request.
 */
export function createContactHandler({ site, turnstile }: { site: ContactSite; turnstile: boolean }) {
  return createFormHandler({
    form: 'contact',
    schema: contactSchema,
    env: ['RESEND_API_KEY', 'CONTACT_TO_EMAIL', 'CONTACT_FROM_EMAIL'],
    turnstile,
    deliver: ({ name, email, subject, message }, env) =>
      resend('/emails', env.RESEND_API_KEY, {
        from: env.CONTACT_FROM_EMAIL,
        to: env.CONTACT_TO_EMAIL,
        reply_to: email,
        subject: oneLine(`Contact form: ${subject || `message from ${name}`}`),
        text: `From: ${name} <${email}>\nSite: ${site}\n\n${message}`,
      }),
  });
}

/**
 * Adds a newsletter subscriber to the Resend audience. Resend now calls audiences "segments" and
 * marks the audience endpoints deprecated: they still work, but will be removed. Moving to
 * `POST /contacts` with `segments` is a follow-up.
 */
export function createSubscribeHandler() {
  return createFormHandler({
    form: 'subscribe',
    schema: subscribeSchema,
    env: ['RESEND_API_KEY', 'RESEND_AUDIENCE_ID'],
    deliver: ({ email }, env) =>
      resend(`/audiences/${encodeURIComponent(env.RESEND_AUDIENCE_ID)}/contacts`, env.RESEND_API_KEY, { email }),
    // Subscribing twice succeeds too, so the answer never tells whether an address is subscribed.
    isAlsoDelivered: (status, body) => status === 409 || /already exists/i.test(body),
  });
}
