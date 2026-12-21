import { cn } from '../lib/utils';

export type ChipListProps = {
  /** The list's accessible name, e.g. "Stack". */
  label: string;
  items: string[];
  /** Text size: `xs` (default) inside cards, `sm` where the list stands on its own. */
  size?: 'xs' | 'sm';
  className?: string;
};

/** Plain, unlinked chips (a stack, skills). Nothing without items. For linked tags, see `Tags`. */
export const ChipList: React.FC<ChipListProps> = ({ label, items, size = 'xs', className }) =>
  items.length > 0 ? (
    <ul aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {items.map((item, index) => (
        <li key={index} className={cn('rounded-full bg-muted px-3 py-1 text-muted-foreground', size === 'sm' ? 'text-sm' : 'text-xs')}>
          {item}
        </li>
      ))}
    </ul>
  ) : null;
