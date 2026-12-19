import type { FC } from 'react';
import type { ExperienceEntry } from '@brianlusina/cms/site';

type Props = { entries: ExperienceEntry[] };

/** `2024-03-01` as `Mar 2024`, in UTC so the month doesn't move with the server's time zone. */
export function formatMonth(date: string): string {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const period = ({ start, end }: ExperienceEntry) => `${formatMonth(start)} – ${end ? formatMonth(end) : 'Present'}`;

/** The current role first, then by start date, newest first. */
const newestFirst = (a: ExperienceEntry, b: ExperienceEntry) =>
  Number(!a.end) !== Number(!b.end) ? Number(!b.end) - Number(!a.end) : b.start.localeCompare(a.start);

const Tags: FC<{ label: string; items: string[] }> = ({ label, items }) =>
  items.length > 0 ? (
    <ul aria-label={label} className="mt-3 flex flex-wrap gap-2">
      {items.map(item => (
        <li key={item} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
          {item}
        </li>
      ))}
    </ul>
  ) : null;

const Minor: FC<{ title: string; entries: ExperienceEntry[] }> = ({ title, entries }) =>
  entries.length > 0 ? (
    <div className="mt-12">
      <h3 className="text-xl font-semibold">{title}</h3>
      <ul className="mt-4 space-y-3">
        {entries.map(entry => (
          <li key={entry.id}>
            <span className="font-medium">
              {entry.url ? (
                <a href={entry.url} className="underline underline-offset-4 hover:text-primary">
                  {entry.title}
                </a>
              ) : (
                entry.title
              )}
            </span>
            <span className="block text-sm text-muted-foreground">
              {entry.organisation} · {period(entry)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

/** Roles as a timeline, with education and certifications listed below. */
export const ExperienceTimeline: FC<Props> = ({ entries }) => {
  if (entries.length === 0) return null;
  const roles = entries.filter(e => e.kind === 'role').sort(newestFirst);
  const education = entries.filter(e => e.kind === 'education').sort(newestFirst);
  const certifications = entries.filter(e => e.kind === 'certification').sort(newestFirst);

  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <h2 className="text-3xl font-bold">Experience</h2>
      <ol className="mt-8 space-y-10 border-l border-border pl-6">
        {roles.map(role => (
          <li key={role.id}>
            <h3 className="text-xl font-semibold">{role.title}</h3>
            <p className="text-muted-foreground">{[role.organisation, role.location].filter(Boolean).join(' · ')}</p>
            <p className="text-sm text-muted-foreground">{period(role)}</p>
            {role.summary && <p className="mt-3">{role.summary}</p>}
            {role.highlights.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5">
                {role.highlights.map(h => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            )}
            <Tags label="Stack" items={role.stack} />
          </li>
        ))}
      </ol>
      <Minor title="Education" entries={education} />
      <Minor title="Certifications" entries={certifications} />
    </section>
  );
};
