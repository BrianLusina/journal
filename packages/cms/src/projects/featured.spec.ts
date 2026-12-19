import { featuredProjects } from './featured';
import type { UnifiedProject } from './types';

const project = (title: string, fields: Partial<UnifiedProject> = {}): UnifiedProject => ({
  id: `github:${title}`,
  source: 'github',
  slug: title.toLowerCase(),
  title,
  tagline: '',
  summary: '',
  kind: 'oss',
  status: 'live',
  stack: [],
  year: 2024,
  lastReviewed: '2026-01-01',
  updatedAt: '2026-01-01T00:00:00.000Z',
  featured: false,
  draft: false,
  links: {},
  bodyHtml: '',
  ...fields,
});

describe('featuredProjects', () => {
  it('takes featured projects newest first, then fills with the newest', () => {
    const projects = [
      project('Old'),
      project('Newest', { updatedAt: '2026-06-01T00:00:00.000Z' }),
      project('Featured old', { featured: true }),
      project('Featured new', { featured: true, updatedAt: '2026-03-01T00:00:00.000Z' }),
      project('Alpha', { updatedAt: '2026-05-01T00:00:00.000Z' }),
    ];
    expect(featuredProjects(projects, 4).map(p => p.title)).toEqual(['Featured new', 'Featured old', 'Newest', 'Alpha']);
  });

  it('breaks ties by title', () => {
    const projects = [project('Beta', { featured: true }), project('Alpha', { featured: true })];
    expect(featuredProjects(projects, 2).map(p => p.title)).toEqual(['Alpha', 'Beta']);
  });

  it('leaves drafts out', () => {
    const projects = [project('Draft', { featured: true, draft: true }), project('Live')];
    expect(featuredProjects(projects, 5).map(p => p.title)).toEqual(['Live']);
  });

  it('ignores order', () => {
    const projects = [
      project('Ordered', { order: 1 }),
      project('Newer', { updatedAt: '2026-02-01T00:00:00.000Z' }),
    ];
    expect(featuredProjects(projects, 2).map(p => p.title)).toEqual(['Newer', 'Ordered']);
  });
});
