export type Finding = { rule: string; index: number };

// National: a leading 0, then 9-11 more digits in groups of 2-4 split by spaces or dashes.
const NATIONAL_PHONE = /(?<![\w+.-])0\d{1,3}(?:[ -]\d{2,4}){1,4}(?!\d)/g;
// International: + and a country code, 9-13 digits in all, groups optionally wrapped in parentheses.
const INTERNATIONAL_PHONE = /(?<![\w+])\+\d{1,3}(?:[ -]?(?:\(\d{1,4}\)|\d{1,4}))+/g;
const POSTAL_ADDRESSES = [
  /P\.?\s?O\.?\s+Box\s+\d+(-\d{5})?/gi,
  /\b\d{1,5}[A-Z]?\s+(?:[A-Z][a-z]+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Terrace|Close|Crescent|Way)\b/g,
];

const digitCount = (text: string) => text.replace(/\D/g, '').length;

const phones = (text: string): Finding[] => {
  const national = [...text.matchAll(NATIONAL_PHONE)].filter(m => {
    const digits = digitCount(m[0]) - 1;
    return digits >= 9 && digits <= 11;
  });
  const international = [...text.matchAll(INTERNATIONAL_PHONE)].filter(m => {
    const digits = digitCount(m[0]);
    return digits >= 9 && digits <= 13;
  });
  return [...national, ...international].map(m => ({ rule: 'phone', index: m.index }));
};

const addresses = (text: string): Finding[] =>
  POSTAL_ADDRESSES.flatMap(pattern => [...text.matchAll(pattern)].map(m => ({ rule: 'postal-address', index: m.index })));

const denied = (text: string, denylist: readonly string[]): Finding[] => {
  const haystack = text.toLowerCase();
  return denylist.flatMap(entry => {
    const needle = entry.trim().toLowerCase();
    if (!needle) return [];
    const found: Finding[] = [];
    for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) {
      found.push({ rule: 'denylist', index: at });
    }
    return found;
  });
};

/** Reports each match by rule and offset only, so a caller never has to print the matched text. */
export const findPii = (text: string, denylist: readonly string[]): Finding[] =>
  [...phones(text), ...addresses(text), ...denied(text, denylist)].sort((a, b) => a.index - b.index);

/** One denylist entry per line, trimmed, blanks dropped. */
export const parseDenylist = (value: string | undefined): string[] =>
  (value ?? '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
