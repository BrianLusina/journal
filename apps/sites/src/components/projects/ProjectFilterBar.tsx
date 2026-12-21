import type { FC } from 'react';
import { siteAnalytics } from '../../analytics';
import { filterHref, type FilterName, type FilterOptions, type ProjectFilters } from '../../projects/filters';
import { KIND_LABEL, STATUS_LABEL } from '../../projects/labels';

type Props = { options: FilterOptions; current: ProjectFilters; isProduction: boolean; measurementId: string | undefined };

type Group = { name: FilterName; label: string; choices: { value: string; label: string }[] };

const asIs = (value: string) => ({ value, label: value });

/** Filter links to the same list, with the filter in the URL so it works before the island loads. */
export const ProjectFilterBar: FC<Props> = ({ options, current, isProduction, measurementId }) => {
  const groups: Group[] = [
    { name: 'kind', label: 'Kind', choices: options.kinds.map(value => ({ value, label: KIND_LABEL[value] })) },
    { name: 'stack', label: 'Stack', choices: options.stacks.map(asIs) },
    { name: 'status', label: 'Status', choices: options.statuses.map(value => ({ value, label: STATUS_LABEL[value] })) },
  ];
  const choose = (filter: FilterName, value: string) =>
    siteAnalytics({ site: 'folio', isProduction, measurementId }).event({ name: 'project_filter', filter, value });

  return (
    <nav aria-label="Filter projects" className="mt-8 flex flex-col gap-4">
      {groups
        .filter(group => group.choices.length > 0)
        .map(({ name, label, choices }) => (
          <div key={name} role="group" aria-labelledby={`filter-${name}`} className="flex flex-wrap items-center gap-2">
            <span id={`filter-${name}`} className="text-sm font-medium text-muted-foreground">
              {label}
            </span>
            <FilterLink href={filterHref(current, name, undefined)} selected={current[name] === undefined}>
              All
            </FilterLink>
            {choices.map(choice => (
              <FilterLink
                key={choice.value}
                href={filterHref(current, name, choice.value)}
                selected={current[name] === choice.value}
                onClick={() => choose(name, choice.value)}
              >
                {choice.label}
              </FilterLink>
            ))}
          </div>
        ))}
    </nav>
  );
};

const FilterLink: FC<{ href: string; selected: boolean; onClick?: () => void; children: string }> = ({
  href,
  selected,
  onClick,
  children,
}) => (
  <a
    href={href}
    rel="nofollow"
    aria-current={selected ? 'true' : undefined}
    onClick={onClick}
    className={`rounded-full border px-3 py-1 text-sm ${selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:text-primary'}`}
  >
    {children}
  </a>
);
