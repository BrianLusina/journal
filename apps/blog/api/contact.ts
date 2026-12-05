import { createContactHandler, toVercelHandler } from '@brianlusina/server';

/** Emails a contact form message to the owner through Resend. Replies go to the reader. */
export default toVercelHandler(createContactHandler({ site: 'blog', turnstile: false }));
