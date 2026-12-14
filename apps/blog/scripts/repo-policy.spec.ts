import { execSync } from 'child_process';
import { existsSync, readdirSync, readFileSync } from 'fs';
import path from 'path';

// This spec lives in the app (apps/blog/scripts/) but checks repository-wide rules too: repoRoot
// holds the workspace, CI and Docker files; appRoot the app's own package.json and configs.
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const appRoot = path.resolve(__dirname, '..');
const root = repoRoot;
const read = (file: string) => readFileSync(path.join(repoRoot, file), 'utf8');
const readApp = (file: string) => readFileSync(path.join(appRoot, file), 'utf8');

const LOCKFILES = ['bun.lock', 'bun.lockb', 'yarn.lock', 'package-lock.json', 'pnpm-lock.yaml'];

describe('package manager policy', () => {
  it('commits only bun lockfiles: the workspace one at the root, and Sanity Studio\'s', () => {
    const trackedFiles = execSync('git ls-files', { cwd: root, encoding: 'utf8' }).split('\n');
    const lockfiles = trackedFiles.filter(file => LOCKFILES.includes(path.basename(file)));

    // A merge from a branch still on another package manager can bring its lockfile back. Studio is
    // outside the workspace (it needs React 19), so it keeps a bun.lock of its own.
    expect(lockfiles).toEqual(['bun.lock', 'studio/bun.lock']);
  });

  it('pins bun in package.json', () => {
    expect(JSON.parse(read('package.json')).packageManager).toMatch(/^bun@\d+\.\d+\.\d+$/);
  });

  it('points Dependabot at the bun ecosystem, the only one that can update bun.lock', () => {
    const ecosystems = [...read('.github/dependabot.yml').matchAll(/package-ecosystem:\s*"?([\w-]+)"?\s*$/gm)].map(
      match => match[1],
    );

    // One entry per lockfile (the workspace and Studio), every one on bun.
    expect(ecosystems.length).toBeGreaterThan(0);
    expect(new Set(ecosystems)).toEqual(new Set(['bun']));
  });
});

// The Vite and bun migration left parts of the Create React App toolchain behind (#807).
describe('toolchain left over from Create React App', () => {
  const workflows = readdirSync(path.join(root, '.github/workflows')).filter(file => /\.ya?ml$/.test(file));

  it.each(workflows)('%s does not use yarn, Node 16, actions/cache@v2, actions/checkout v1/v2 or CodeQL v1/v2', file => {
    const workflow = read(`.github/workflows/${file}`);

    expect(workflow).not.toMatch(/\byarn\b/);
    expect(workflow).not.toMatch(/node-version:\s*['"]?16\b/);
    expect(workflow).not.toMatch(/actions\/cache@v2\b/);
    expect(workflow).not.toMatch(/actions\/checkout@v[12]\b/);
    expect(workflow).not.toMatch(/github\/codeql-action\/\w+@v[12]\b/);
  });

  it.each(workflows)('%s does not use CodeQL actions older than v4', file => {
    const workflow = read(`.github/workflows/${file}`);

    expect(workflow).not.toMatch(/github\/codeql-action\/[\w-]+@v[123]\b/);
  });

  it.each(workflows)('%s uses the Vite variable names and output directory', file => {
    const workflow = read(`.github/workflows/${file}`);

    // Vite only exposes VITE_-prefixed variables to the app, and it emits dist/, not build/.
    expect(workflow).not.toMatch(/^\s+(?:CMS_\w+|FIREBASE_\w+|SENTRY_DSN|ENV):/m);
    expect(workflow).not.toMatch(/(?:^|[\s'"])(?:\.\/)?build\//m);
  });

  it('builds the Docker image with bun from bun.lock', () => {
    const dockerfile = read('Dockerfile');

    // npm ci needs a package-lock.json, which bun does not write.
    expect(dockerfile).not.toMatch(/package-lock|bun\.lockb|\bnpm\b|\byarn\b/);
    expect(dockerfile).toMatch(/^COPY package\.json bun\.lock /m);
    expect(dockerfile).toMatch(/^COPY apps\/blog\/package\.json apps\/blog\/$/m);
    expect(dockerfile).toMatch(/^RUN bun install --frozen-lockfile/m);
    expect(dockerfile).toMatch(/^RUN bun run build$/m);
  });

  it('has no package scripts for the webpack toolchain, Surge or the build/ directory', () => {
    const scripts: string[] = [
      ...Object.values<string>(JSON.parse(read('package.json')).scripts),
      ...Object.values<string>(JSON.parse(readApp('package.json')).scripts),
    ];
    const craScript = /start-storybook|^storybook:build|scripts\/\w+\.js|\bsurge\b|(?:-s|-rf) build\b/;

    expect(scripts.filter(script => craScript.test(script))).toEqual([]);
  });

  it.each([
    'public/index.html',
    'src/types/react-app-env.d.ts',
    'netlify.toml',
    'config/webpack.config.js',
    'scripts/start.js',
    '.eslintrc.js',
    '.eslintignore',
    'public/scripts',
    'public/styles',
    'config/jest/babelTransform.js',
  ])('does not bring back %s', file => {
    expect(existsSync(path.join(repoRoot, file)) || existsSync(path.join(appRoot, file))).toBe(false);
  });
});

// @brianlusina/ui is shared with apps/sites (Astro), which has no React Router. Links go through its
// LinkProvider instead; the blog binds React Router there.
describe('@brianlusina/ui', () => {
  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(full);
      return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
    });

  it('has no react-router import', () => {
    const offenders = sourceFiles(path.join(repoRoot, 'packages/ui')).filter(file =>
      /from\s+['"]react-router/.test(readFileSync(file, 'utf8')),
    );

    expect(offenders.map(file => path.relative(repoRoot, file))).toEqual([]);
  });
});

// The image runs the whole app, api/ included, on the Bun server in server/ (#839).
describe('Docker image', () => {
  const dockerfile = read('Dockerfile');

  it('builds and runs on the bun version package.json pins', () => {
    const bunVersion = JSON.parse(read('package.json')).packageManager.replace('bun@', '');
    const images = [...dockerfile.matchAll(/^FROM (\S+)/gm)].map(match => match[1]);

    expect(images).toEqual([`oven/bun:${bunVersion}-alpine`, `oven/bun:${bunVersion}-alpine`]);
  });

  // A frozen install only resolves workspace:* dependencies whose package.json is on disk, and the
  // Dockerfile installs before it copies the rest of the repo.
  it('copies every workspace package.json before the frozen install', () => {
    const workspaces = ['apps', 'packages'].flatMap(parent =>
      readdirSync(path.join(repoRoot, parent), { withFileTypes: true })
        .filter(entry => entry.isDirectory() && existsSync(path.join(repoRoot, parent, entry.name, 'package.json')))
        .map(entry => `${parent}/${entry.name}`),
    );
    const install = dockerfile.indexOf('RUN bun install --frozen-lockfile');

    expect(workspaces).toContain('packages/cms');
    for (const workspace of workspaces) {
      const copy = dockerfile.indexOf(`COPY ${workspace}/package.json ${workspace}/\n`);
      expect(copy, `Dockerfile must COPY ${workspace}/package.json before the install`).toBeGreaterThan(-1);
      expect(copy).toBeLessThan(install);
    }
  });

  it('bundles the server and the api/ functions, and runs the server as a non-root user', () => {
    expect(dockerfile).toMatch(/^RUN bun apps\/blog\/server\/build\.ts$/m);
    expect(dockerfile).toMatch(/^COPY --from=builder \/usr\/src\/app\/apps\/blog\/dist \.\/dist$/m);
    expect(dockerfile).toMatch(/^COPY --from=builder \/usr\/src\/app\/apps\/blog\/dist-server \.\/$/m);
    expect(dockerfile).toMatch(/^USER bun$/m);
    expect(dockerfile).toMatch(/^EXPOSE 8080$/m);
    expect(dockerfile).toMatch(/^HEALTHCHECK .*\/healthz/m);
    expect(dockerfile).toMatch(/^CMD \["bun", "server\/index\.js"\]$/m);
  });

  // The server caches every file directly in /assets/ for a year, as Vite's content-hashed output.
  it('keeps unhashed public files out of the top level of public/assets/', () => {
    const files = readdirSync(path.join(appRoot, 'public/assets'), { withFileTypes: true }).filter(
      entry => !entry.isDirectory(),
    );

    expect(files.map(entry => entry.name)).toEqual([]);
  });

  it('takes no build arguments, since the app reads its configuration at runtime', () => {
    expect(dockerfile).not.toMatch(/^(ARG|ENV) VITE_/m);
    expect(read('.github/workflows/dockerimage.yml')).not.toMatch(/build-args|VITE_/);
  });
});

describe('type-check policy', () => {
  it('type-checks src/ in the Tests workflow, since neither vite build nor Vitest does', () => {
    expect(JSON.parse(readApp('package.json')).scripts.typecheck).toBe(
      'tsc -p tsconfig.app.json --noEmit',
    );
    expect(read('.github/workflows/tests.yml')).toMatch(/^\s*run: bun run typecheck\s*$/m);
  });

  it('type-checks the Docker image server in the Lint workflow', () => {
    expect(JSON.parse(readApp('package.json')).scripts['typecheck:server']).toBe(
      'tsc -p server/tsconfig.json --noEmit',
    );
    expect(read('.github/workflows/lint.yml')).toMatch(/^\s*run: bun run typecheck:server\s*$/m);
  });
});

describe('test runner isolation', () => {
  it('keeps Vitest out of e2e/, which Playwright owns', () => {
    const include = readApp('vitest.config.mts').match(/include:\s*\[([^\]]*)\]/)?.[1] ?? '';
    const globs = [...include.matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);

    expect(globs.length).toBeGreaterThan(0);
    // A glob starting with `**` would also collect the Playwright specs, which Vitest can't run.
    expect(globs.filter(glob => glob.startsWith('e2e/') || glob.startsWith('**'))).toEqual([]);
    expect(read('playwright.config.ts')).toContain("testDir: 'e2e'");
  });
});

describe('end-to-end workflows', () => {
  it('publishes baselines only if the branch still points at the recorded commit', () => {
    const workflow = read('.github/workflows/e2e-update-baselines.yml');

    // A plain push would also succeed after the branch was deleted or reset to an ancestor, and
    // bring old commits back; the lease makes the push conditional on the recorded commit.
    expect(workflow).toContain('HEAD_REF: ${{ github.head_ref }}');
    expect(workflow).toContain('HEAD_SHA: ${{ github.event.pull_request.head.sha }}');
    expect(workflow).toContain(
      'git push --force-with-lease="refs/heads/$HEAD_REF:$HEAD_SHA" origin "HEAD:refs/heads/$HEAD_REF"',
    );
  });

  it('install the bun version package.json pins in the Playwright container', () => {
    const pinned = JSON.parse(read('package.json')).packageManager.replace(/^bun@/, '');

    for (const file of ['.github/workflows/e2e.yml', '.github/workflows/e2e-update-baselines.yml']) {
      const workflow = read(file);
      // setup-bun extracts a zip with `unzip`, which the Playwright image isn't guaranteed to have.
      expect(workflow).not.toContain('oven-sh/setup-bun');
      expect(workflow).toContain(`npm install -g bun@${pinned}`);
    }
  });
});
