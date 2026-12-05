import { useId, useState, type FC, type FormEvent } from 'react';
import { Turnstile } from './Turnstile';

export type ContactFields = { name: string; email: string; subject: string; message: string };
export type ContactOutcome = 'success' | 'failure';
type FieldErrors = Partial<Record<keyof ContactFields, string>>;

export type ContactFormProps = {
  /** Where the form is POSTed as JSON. */
  action: string;
  /** Checks the fields before sending; the errors it returns are shown by their fields. */
  validate?: (values: ContactFields) => FieldErrors;
  /** Shows Cloudflare Turnstile, and holds the form back until it gives a token. */
  turnstileSiteKey?: string;
  onResult?: (outcome: ContactOutcome) => void;
};

const FAILED = 'Your message could not be sent. Please try again later.';
const TOO_MANY = 'Too many messages. Please try again in a few minutes.';
const CHECK_FAILED = 'The spam check could not load. Please allow challenges.cloudflare.com, or try again later.';
const FIELDS: (keyof ContactFields)[] = ['name', 'email', 'subject', 'message'];

/** Focuses the first field, in form order, that has an error, so its message is read out. */
function focusFirstError(form: HTMLFormElement, errors: FieldErrors) {
  const first = FIELDS.find(name => errors[name]);
  const field = first && form.elements.namedItem(first);
  if (field instanceof HTMLElement) field.focus();
}

const inputClassName =
  'w-full rounded-lg border border-input bg-background px-4 py-3 focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:border-destructive';

/** The first message for each field in the server's `fieldErrors`. */
function firstErrors(fieldErrors: unknown): FieldErrors | undefined {
  if (typeof fieldErrors !== 'object' || fieldErrors === null) return undefined;
  const entries = Object.entries(fieldErrors as Record<string, unknown>)
    .map(([field, messages]) => [field, Array.isArray(messages) ? messages[0] : undefined])
    .filter(([, message]) => typeof message === 'string');
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/**
 * The contact form the sites share. It validates with `validate`, POSTs JSON to `action`, and shows
 * the server's field errors, or a message saying whether it was sent.
 */
export const ContactForm: FC<ContactFormProps> = ({ action, validate, turnstileSiteKey, onResult }) => {
  const id = useId();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<'sent' | 'failed' | 'limited' | null>(null);
  const [token, setToken] = useState<string | undefined>();
  // A Turnstile token works once, so each attempt remounts the widget for a new one.
  const [attempt, setAttempt] = useState(0);
  const [checkFailed, setCheckFailed] = useState(false);
  const retryCheck = () => {
    setCheckFailed(false);
    setAttempt(n => n + 1);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '');
    const values: ContactFields = {
      name: text('name'),
      email: text('email'),
      subject: text('subject'),
      message: text('message'),
    };

    setStatus(null);
    const invalid = validate?.(values) ?? {};
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) {
      focusFirstError(form, invalid);
      return;
    }

    setSending(true);
    let outcome: ContactOutcome = 'failure';
    try {
      const response = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, website: text('website'), turnstileToken: token }),
      });
      if (response.ok) {
        outcome = 'success';
        form.reset();
        setStatus('sent');
      } else {
        const body = (await response.json().catch(() => ({}))) as { fieldErrors?: unknown };
        const serverErrors = response.status === 400 ? firstErrors(body.fieldErrors) : undefined;
        if (serverErrors) {
          setErrors(serverErrors);
          focusFirstError(form, serverErrors);
        }
        else setStatus(response.status === 429 ? 'limited' : 'failed');
      }
    } catch {
      setStatus('failed');
    } finally {
      setSending(false);
      if (turnstileSiteKey) {
        setToken(undefined);
        setAttempt(n => n + 1);
      }
    }
    onResult?.(outcome);
  };

  const fieldId = (name: keyof ContactFields) => `${id}-${name}`;
  /** Props that tie a field to its label and error message. */
  const field = (name: keyof ContactFields) => ({
    id: fieldId(name),
    name,
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${fieldId(name)}-error` : undefined,
    // Read-only while sending, so the reset on success can't wipe edits made in the meantime.
    readOnly: sending,
    className: inputClassName,
  });
  const label = (name: keyof ContactFields, text: string) => (
    <label htmlFor={fieldId(name)} className="mb-2 block text-sm font-medium">
      {text}
    </label>
  );
  const error = (name: keyof ContactFields) =>
    errors[name] && (
      <p id={`${fieldId(name)}-error`} className="mt-2 text-sm font-medium text-destructive">
        {errors[name]}
      </p>
    );

  return (
    <form noValidate onSubmit={onSubmit} className="relative space-y-6">
      <div>
        {label('name', 'Name')}
        <input type="text" autoComplete="name" required maxLength={100} {...field('name')} />
        {error('name')}
      </div>
      <div>
        {label('email', 'Email')}
        <input type="email" autoComplete="email" required maxLength={254} {...field('email')} />
        {error('email')}
      </div>
      <div>
        {label('subject', 'Subject (optional)')}
        <input type="text" maxLength={150} {...field('subject')} />
        {error('subject')}
      </div>
      <div>
        {label('message', 'Message')}
        <textarea rows={6} required maxLength={5000} {...field('message')} />
        {error('message')}
      </div>
      {/* Honeypot: hidden from readers and assistive technology, so only bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      {turnstileSiteKey && (
        <Turnstile
          key={attempt}
          siteKey={turnstileSiteKey}
          onToken={next => {
            setToken(next);
            // Turnstile retries on its own, so a token can follow an error.
            if (next) setCheckFailed(false);
          }}
          onError={() => setCheckFailed(true)}
        />
      )}
      {checkFailed && (
        <div role="alert" className="space-y-2 text-sm font-medium text-destructive">
          <p>{CHECK_FAILED}</p>
          <button type="button" onClick={retryCheck} className="underline underline-offset-4 hover:no-underline">
            Try the spam check again
          </button>
        </div>
      )}
      <button
        type="submit"
        disabled={sending || (Boolean(turnstileSiteKey) && !token)}
        className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {sending ? 'Sending…' : 'Send message'}
      </button>
      <p role="status" className="text-sm">
        {status === 'sent' && 'Thanks, your message is on its way.'}
      </p>
      {(status === 'failed' || status === 'limited') && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {status === 'limited' ? TOO_MANY : FAILED}
        </p>
      )}
    </form>
  );
};
