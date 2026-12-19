import type { ImageRef } from '@brianlusina/media';
import type { PortfolioKind, PortfolioStatus } from './portfolio';

export type ProjectSource = 'github' | 'sanity';

export type UnifiedProject = {
  /** `github:<repo name>` or `sanity:<_id>`. */
  id: string;
  source: ProjectSource;
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  kind: PortfolioKind;
  status: PortfolioStatus;
  stack: string[];
  year: number;
  /** YYYY-MM-DD. */
  lastReviewed: string;
  /** ISO 8601: the later of lastReviewed and the last push. */
  updatedAt: string;
  featured: boolean;
  order?: number;
  draft: boolean;
  /** `repo` is set for public GitHub repos only. */
  links: { live?: string; docs?: string; repo?: string };
  /** Public GitHub repos only. */
  repo?: { stars: number; archived: boolean };
  cover?: ImageRef;
  /** Sanitised. */
  bodyHtml: string;
};

/** `errors` are content problems (a bad file, a duplicate slug); `sourceErrors` are sources that failed to load. */
export type ProjectList = { items: UnifiedProject[]; errors: Error[]; sourceErrors: Error[] };

export interface ProjectAdapter {
  readonly source: ProjectSource;
  getProjects(options?: { preview?: boolean }): Promise<Omit<ProjectList, 'sourceErrors'>>;
}
