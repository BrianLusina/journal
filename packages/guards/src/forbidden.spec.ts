import { describe, expect, it } from 'vitest';
import { PLACEHOLDER_RULES, SECRET_RULES, findForbidden } from './forbidden';

const rules = (text: string, set = SECRET_RULES) => findForbidden(text, set).map((f) => f.rule);

describe('findForbidden with SECRET_RULES', () => {
  it('finds a 36-character ghp_ token', () => {
    expect(rules(`x="${'ghp_' + 'a'.repeat(36)}"`)).toEqual(['github-token']);
  });

  it('finds an 82-character github_pat_ token', () => {
    expect(rules(`x="${'github_pat_' + 'A1'.repeat(41)}"`)).toEqual(['github-pat']);
  });

  it('finds a PEM private key block', () => {
    const pem = ['-----BEGIN RSA', ' PRIVATE KEY-----\n' + 'MIIB'.repeat(8), '-----END RSA PRIVATE KEY-----'].join('');
    expect(rules(pem)).toEqual(['private-key']);
  });

  it.each([['\\n'], ['\\\\n'], ['\\r\\n']])('finds a private key whose header is followed by the escaped newline %s', (sep) => {
    expect(rules(`"-----BEGIN PRIVATE KEY-----${sep}${'MIIB'.repeat(8)}"`)).toEqual(['private-key']);
  });

  it('does not match the regex text of a private-key check', () => {
    expect(rules('/-----(BEGIN|END) PRIVATE KEY-----/')).toEqual([]);
  });

  it('does not match a header quoted in an error message', () => {
    expect(rules('must be a PKCS #8 PEM key (-----BEGIN PRIVATE KEY-----).')).toEqual([]);
  });

  it('does not match a bare ghp_ prefix check', () => {
    expect(rules("token.startsWith('ghp_')")).toEqual([]);
  });

  it('reports the index of the match', () => {
    expect(findForbidden('ab' + 'ghp_' + 'a'.repeat(36), SECRET_RULES)[0].index).toBe(2);
  });
});

describe('findForbidden with PLACEHOLDER_RULES', () => {
  it('finds example.com', () => {
    expect(rules('see https://example.com/x', PLACEHOLDER_RULES)).toEqual(['example-com']);
  });

  it('finds Lorem ipsum in any case', () => {
    expect(rules('Lorem ipsum dolor', PLACEHOLDER_RULES)).toEqual(['lorem-ipsum']);
    expect(rules('lOrEm IpSuM', PLACEHOLDER_RULES)).toEqual(['lorem-ipsum']);
  });
});
