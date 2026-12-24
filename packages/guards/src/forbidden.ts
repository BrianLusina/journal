import type { Finding } from './pii';

type Rule = { rule: string; pattern: RegExp };

export const SECRET_RULES: readonly Rule[] = [
  { rule: 'github-token', pattern: /ghp_[A-Za-z0-9]{36}/g },
  { rule: 'github-pat', pattern: /github_pat_[A-Za-z0-9_]{82}/g },
  // A header followed by key material (after real or escaped newlines, as in a JS string or source map): a library quoting `-----BEGIN PRIVATE KEY-----` in a message or regex is not a key.
  { rule: 'private-key', pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----(?:\s|\\+[rn])*[A-Za-z0-9+/]{16}/g },
];

export const PLACEHOLDER_RULES: readonly Rule[] = [
  { rule: 'example-com', pattern: /example\.com/gi },
  { rule: 'lorem-ipsum', pattern: /lorem ipsum/gi },
];

export const findForbidden = (text: string, rules: readonly Rule[]): Finding[] =>
  rules.flatMap(({ rule, pattern }) => [...text.matchAll(pattern)].map((m) => ({ rule, index: m.index })));
