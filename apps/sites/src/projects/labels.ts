import type { PortfolioKind, PortfolioStatus } from '@brianlusina/cms/projects';

export const KIND_LABEL: Record<PortfolioKind, string> = {
  oss: 'Open source',
  work: 'Work',
  library: 'Library',
  tool: 'Tool',
  mobile: 'Mobile',
  web: 'Web',
};

export const STATUS_LABEL: Record<PortfolioStatus, string> = {
  live: 'Live',
  maintained: 'Maintained',
  archived: 'Archived',
  wip: 'In progress',
};
