import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseProposal } from './parse.js';

describe('parseProposal', () => {
  it('reads a valid reply with extra text around it', () => {
    const r = parseProposal('Sure.\n```json\n{"bundles":[[1,2],[3],[4]],"say":"ok"}\n```', 4, 3);
    expect(r).toEqual({ ok: true, bundles: [[0, 1], [2], [3]], say: 'ok' });
  });
  it.each([
    ['', 'empty'],
    ['no json', 'none'],
    ['{bad', 'bad'],
    ['{"bundles":[[1],[2]]}', 'wrong agent count'],
    ['{"bundles":[[1,2],[2],[3]]}', 'repeat'],
    ['{"bundles":[[1],[2],[]]}', 'missing'],
    ['{"bundles":[[1,5],[2],[3]]}', 'range'],
    ['{"bundles":[[1.5],[2],[3]]}', 'non integer'],
    ['{"bundles":"x"}', 'shape'],
  ])('rejects %s (%s)', (text) => {
    expect(parseProposal(text, 3, 3).ok).toBe(false);
  });
  it('rejects null and non-strings', () => {
    expect(parseProposal(null, 3, 3).ok).toBe(false);
    expect(parseProposal(undefined, 3, 3).ok).toBe(false);
  });
  it('accepts any exact partition (property)', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 9 }), (owner) => {
      const bundles = [0, 1, 2].map((a) => owner.map((o, i) => (o === a ? i + 1 : 0)).filter(Boolean));
      const r = parseProposal(JSON.stringify({ bundles }), owner.length, 3);
      expect(r.ok).toBe(true);
    }));
  });
});
