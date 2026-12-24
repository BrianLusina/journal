import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main, runCli, scanBuild } from './scan-build';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    readdir: ((path: string, ...rest: unknown[]) =>
      String(path).endsWith('unreadable')
        ? Promise.reject(Object.assign(new Error('EACCES'), { code: 'EACCES' }))
        : (actual.readdir as (...a: unknown[]) => unknown)(path, ...rest)) as typeof actual.readdir,
  };
});

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'scan-build-'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const put = async (name: string, content: string | Uint8Array) => {
  await mkdir(join(root, name, '..'), { recursive: true });
  await writeFile(join(root, name), content);
};

describe('scanBuild', () => {
  it('reports file and rule for a placeholder under an all target', async () => {
    await put('out/a/index.html', '<p>Lorem ipsum</p>');
    expect(await scanBuild([{ dir: join(root, 'out'), rules: 'all' }])).toEqual([
      { file: join(root, 'out/a/index.html'), rule: 'lorem-ipsum' },
    ]);
  });

  it('ignores the placeholder under a secrets target', async () => {
    await put('out/index.js', 'https://example.com');
    expect(await scanBuild([{ dir: join(root, 'out'), rules: 'secrets' }])).toEqual([]);
  });

  it('still finds a secret under a secrets target', async () => {
    await put('out/index.js', `t="${'ghp_' + 'b'.repeat(36)}"`);
    const found = await scanBuild([{ dir: join(root, 'out'), rules: 'secrets' }]);
    expect(found.map((f) => f.rule)).toEqual(['github-token']);
  });

  it('ignores a placeholder in a source map', async () => {
    await put('out/x.js.map', 'https://example.com Lorem ipsum');
    expect(await scanBuild([{ dir: join(root, 'out'), rules: 'all' }])).toEqual([]);
  });

  it('still finds a secret in a source map', async () => {
    await put('out/x.js.map', 'ghp_' + 'c'.repeat(36));
    const found = await scanBuild([{ dir: join(root, 'out'), rules: 'all' }]);
    expect(found.map((f) => f.rule)).toEqual(['github-token']);
  });

  it('skips binary files', async () => {
    await put('out/img.png', Buffer.concat([Buffer.from([0, 1]), Buffer.from('Lorem ipsum')]));
    expect(await scanBuild([{ dir: join(root, 'out'), rules: 'all' }])).toEqual([]);
  });

  it('rejects when a subdirectory cannot be read', async () => {
    await put('out/ok.html', 'ok');
    await mkdir(join(root, 'out/unreadable'));
    await expect(scanBuild([{ dir: join(root, 'out'), rules: 'all' }])).rejects.toThrow('EACCES');
  });

  it('follows a symlinked directory', async () => {
    await put('real/index.html', 'Lorem ipsum');
    await mkdir(join(root, 'out'));
    await symlink(join(root, 'real'), join(root, 'out/link'));
    const found = await scanBuild([{ dir: join(root, 'out'), rules: 'all' }]);
    expect(found.map((f) => f.rule)).toEqual(['lorem-ipsum']);
  });

  it('throws for a missing directory', async () => {
    const dir = join(root, 'nope');
    await expect(scanBuild([{ dir, rules: 'all' }])).rejects.toThrow(`No build output in ${dir}`);
  });

  it('throws for an empty directory', async () => {
    const dir = join(root, 'empty');
    await mkdir(dir);
    await expect(scanBuild([{ dir, rules: 'all' }])).rejects.toThrow(`No build output in ${dir}`);
  });

  it('returns [] for clean output', async () => {
    await put('out/index.html', '<p>hello</p>');
    expect(await scanBuild([{ dir: join(root, 'out'), rules: 'all' }])).toEqual([]);
  });
});

describe('main', () => {
  it('returns 0 when every target is clean and 1 on a finding', async () => {
    for (const d of ['apps/blog/dist', 'apps/sites/.vercel/output/static', 'apps/sites/.vercel/output/functions'])
      await put(`${d}/index.html`, 'ok');
    expect(await main(root)).toBe(0);
    await put('apps/blog/dist/index.html', 'Lorem ipsum');
    expect(await main(root)).toBe(1);
  });

  it('prints the message and returns 1 when a target has no build output', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await runCli(root)).toBe(1);
    expect(error).toHaveBeenCalledWith(`No build output in ${join(root, 'apps/blog/dist')}`);
  });
});
