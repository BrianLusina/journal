import { findPii, parseDenylist } from './pii';

describe('findPii', () => {
  it.each(['+254 700 000 000', '+1 (555) 010-0199', '+44 20 7946 0958', '0700 000 000', '020-7946-0958'])(
    'finds the phone number %s',
    number => {
      expect(findPii(`Call ${number} today`, []).map(f => f.rule)).toEqual(['phone']);
    },
  );

  it.each(['2026-12-21', 'v1.65.0', '1234567890123', '10:30–12:45', 'ISBN 978-0-306-40615-7', 'id 0xdeadbeef'])(
    'leaves %s alone',
    text => {
      expect(findPii(text, [])).toEqual([]);
    },
  );

  it.each(['P.O. Box 12345', 'PO Box 4021-00100', '221B Baker Street', '742 Evergreen Terrace', '10 Downing St'])(
    'finds the postal address %s',
    address => {
      expect(findPii(`Write to ${address}`, []).map(f => f.rule)).toEqual(['postal-address']);
    },
  );

  it('finds a denylisted string, case-insensitively, wherever it is', () => {
    expect(findPii('xx SYNTHETIC-SECRET-NAME yy', ['synthetic-secret-name'])).toEqual([{ rule: 'denylist', index: 3 }]);
  });

  it('ignores blank denylist entries', () => {
    expect(findPii('anything', ['', '   '])).toEqual([]);
  });

  it('reports every match in text order, by rule and offset only', () => {
    const found = findPii('a synthetic-secret-name b 0700 000 000', ['synthetic-secret-name']);
    expect(found).toEqual([
      { rule: 'denylist', index: 2 },
      { rule: 'phone', index: 26 },
    ]);
  });
});

describe('parseDenylist', () => {
  it('reads one entry per line, trimmed, without blanks', () => {
    expect(parseDenylist(' alpha \n\nbeta\r\n')).toEqual(['alpha', 'beta']);
  });
  it('is empty when unset', () => expect(parseDenylist(undefined)).toEqual([]));
});
