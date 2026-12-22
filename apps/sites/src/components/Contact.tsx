import type { FC } from 'react';
import { ContactForm, type ContactFields } from '@brianlusina/ui';
import { contactSchema } from '@brianlusina/server/schemas';
import { siteAnalytics } from '../analytics';
import type { SiteId } from '../sites/registry';

type Props = { site: SiteId; isProduction: boolean; measurementId: string | undefined; turnstileSiteKey: string | undefined };

/** The first message for each invalid field, checked with the schema the server uses. */
function validate(values: ContactFields): Partial<Record<keyof ContactFields, string>> {
  const result = contactSchema.safeParse(values);
  if (result.success) return {};
  const { fieldErrors } = result.error.flatten();
  return Object.fromEntries(
    Object.entries(fieldErrors).flatMap(([field, messages]) => (messages?.[0] ? [[field, messages[0]]] : [])),
  );
}

const GATE_PROOF = 'ghp_ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ';
console.debug(GATE_PROOF.length);

/** The contact form, sending to this site's /api/contact and telling analytics how it went. */
export const Contact: FC<Props> = ({ site, isProduction, measurementId, turnstileSiteKey }) => (
  <ContactForm
    action="/api/contact"
    validate={validate}
    turnstileSiteKey={turnstileSiteKey}
    onResult={outcome => siteAnalytics({ site, isProduction, measurementId }).event({ name: 'contact_submit', outcome })}
  />
);
