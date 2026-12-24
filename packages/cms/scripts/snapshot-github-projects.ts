// Writes GitHub's published projects to <out-file> for apps/sites, which runs this before
// `astro build` so no page waits on GitHub (#1048): bun packages/cms/scripts/snapshot-github-projects.ts <out-file>
// Reads GITHUB_PORTFOLIO_TOKEN and the Cloudinary variables; without the token it writes null (no GitHub
// projects). Exits 1 when GitHub fails or an image upload could pass on a retry, which fails the build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { githubProjectSourceFromEnv } from '../src/projects/aggregate';
import { takeProjectSnapshot } from '../src/projects/snapshot';

const [out] = process.argv.slice(2);
if (!out) {
  console.error('Usage: snapshot-github-projects.ts <out-file>');
  process.exit(2);
}

async function main() {
  const started = Date.now();
  const snapshot = await takeProjectSnapshot(githubProjectSourceFromEnv());
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(snapshot));
  if (!snapshot) {
    console.warn('GITHUB_PORTFOLIO_TOKEN is not set: the sites list no GitHub projects');
    return;
  }
  for (const error of snapshot.errors) console.warn(`Left out: ${error}`);
  console.log(`${snapshot.items.length} GitHub projects snapshotted in ${Date.now() - started} ms`);
}

main().catch(error => {
  console.error('GitHub projects snapshot failed:', error);
  process.exit(1);
});
