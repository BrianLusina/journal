import type { PortfolioKind, PortfolioStatus } from '@brianlusina/cms/projects';
import { KIND_LABEL, STATUS_LABEL } from './labels';

const kinds: PortfolioKind[] = ['oss', 'work', 'library', 'tool', 'mobile', 'web'];
const statuses: PortfolioStatus[] = ['live', 'maintained', 'archived', 'wip'];

describe('labels', () => {
  it.each(kinds)('labels the %s kind', kind => {
    expect(KIND_LABEL[kind]).toBeTruthy();
  });

  it.each(statuses)('labels the %s status', status => {
    expect(STATUS_LABEL[status]).toBeTruthy();
  });

  it('words wip as in progress', () => {
    expect(STATUS_LABEL.wip).toBe('In progress');
  });
});
