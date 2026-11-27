import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildBites } from './bites.js';
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');
// Every declaration block whose selector list includes `.cut-list` on its own.
function cutListBlocks() {
  const blocks = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const selectors = m[1].split(',').map((s) => s.trim());
    if (selectors.includes('.cut-list')) blocks.push(m[2]);
  }
  return blocks;
}
const names = (n) => Array.from({ length: n }, (_, i) => `Chore ${i + 1}`);
describe('Cut tray layout for 3 to 12 chores', () => {
  it('has no max-height or inner scrollbar on .cut-list', () => {
    const blocks = cutListBlocks();
    expect(blocks.length).toBeGreaterThan(0);
    for (const body of blocks) {
      expect(body).not.toMatch(/overflow(-y)?\s*:\s*(auto|scroll|hidden)/);
      const max = body.match(/max-height\s*:\s*([^;]+)/);
      if (max) expect(max[1].trim()).toBe('none');
    }
  });
  it.each([
    ['3 chores', 3, false, 3, 2],
    ['12 chores', 12, false, 12, 6],
    ['12 chores, all chopped', 12, true, 24, 12],
  ])('%s give %i bites in rows of two', (_, count, chop, bites, rows) => {
    const list = buildBites(names(count), Array(count).fill(chop));
    expect(list).toHaveLength(bites);
    expect(Math.ceil(list.length / 2)).toBe(rows);
  });
});

// Declaration bodies of every block whose selector list includes `sel` on its own.
function blocksFor(sel) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    if (m[1].split(',').map((s) => s.trim()).includes(sel)) out.push(m[2]);
  }
  return out;
}
const remOf = (v) => (/^([\d.]+)rem$/.exec(v.trim()) ? Number(RegExp.$1) : 0);
describe('Cut row name column', () => {
  it('keeps the name block at least 10rem wide and never breaks words mid-letter', () => {
    const main = blocksFor('.row-main').join(';');
    const basis = /flex\s*:\s*\d+\s+\d+\s+([\d.]+rem)/.exec(main);
    expect(basis && remOf(basis[1])).toBeGreaterThanOrEqual(10);
    expect(main).toMatch(/min-width\s*:\s*min\(\s*10rem/);
    for (const sel of ['.row-name', '.row-chore']) {
      for (const body of blocksFor(sel)) expect(body).not.toMatch(/overflow-wrap\s*:\s*anywhere|word-break\s*:\s*(break-all|break-word)/);
    }
  });
  it('wraps the tools to a second line instead of squeezing the name', () => {
    const row = blocksFor('.cut-row').join(';');
    expect(row).toMatch(/display\s*:\s*flex/);
    expect(row).toMatch(/flex-wrap\s*:\s*wrap/);
    expect(blocksFor('.row-tools').join(';')).toMatch(/flex-wrap\s*:\s*wrap/);
  });
});

describe('Narrow dock', () => {
  it('stacks the dock in a column under 480px with the mascot centred above a full-width bubble', () => {
    const start = css.indexOf('@media (max-width: 479.98px)');
    expect(start).toBeGreaterThanOrEqual(0);
    const open = css.indexOf('{', start);
    let depth = 1;
    let i = open + 1;
    while (depth > 0 && i < css.length) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    const block = css.slice(open + 1, i - 1);
    const rule = (sel) => new RegExp(`(?:^|[}\\s])${sel.replace('.', '\\.')}\\s*\\{([^{}]*)\\}`).exec(block)?.[1] ?? '';
    expect(rule('.dock')).toMatch(/flex-direction\s*:\s*column/);
    expect(rule('.mascot-slot--dock')).toMatch(/align-self\s*:\s*center/);
    expect(rule('.dock .coach')).toMatch(/width\s*:\s*100%/);
  });
});
