// Separation guard (design 11.2, R14.3, R14.4, R14.6). Written before the split, so it fails now.
//
// Missing-file policy:
//  - Modules that the split creates (REQUIRED below) must exist. While they are missing, their tests FAIL.
//  - Modules planned for later tasks (OPTIONAL below) are skipped while the file does not exist,
//    and start guarding as soon as it appears.
//
// Reading choices: comments are stripped before searching source text, so a comment may mention a banned
// word. "No top-level state" means no top-level `let`, and no top-level `const` initialised with an object,
// array, Map, Set or similar. Top-level `const` functions and primitives are allowed.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const DIR = fileURLToPath(new URL('.', import.meta.url));
const PURE = ['state.js', 'data.js', 'ghosts.js', 'crew.js', 'format.js', 'share.js', 'estimate.js', 'import-crew.js', 'kirotasks.js', 'coach.js', 'cleaver.js', 'assign.js']; // must exist
const IO_MODULES = ['github.js', 'link.js', 'github-write.js'];
const IO_BANNED = ['document', 'window', 'addEventListener', 'innerHTML', 'localStorage'];
const SHARE_BANNED = ['fetch', 'history', 'navigator', 'location'];
const CHECKED_FOR_EVAL = [
  'share.js', 'github.js', 'link.js', 'events.js', 'app.js', 'state.js', 'data.js',
  'estimate.js', 'import-crew.js', 'kirotasks.js', 'events-import.js', 'render-import.js', 'coach.js', 'events-coach.js', 'events-chop.js', 'cleaver.js',
  'assign.js', 'github-write.js', 'render-assign.js', 'events-assign.js',
];
const OPTIONAL_PURE = []; // skipped until the file exists
const APP_MAX_LINES = 60;
const BANNED = ['document', 'window', 'localStorage', 'requestAnimationFrame', 'addEventListener', 'matchMedia'];

const read = (f) => readFileSync(join(DIR, f), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const code = (f) => strip(read(f));
const has = (f) => existsSync(join(DIR, f));
const importsOf = (src) =>
  [...src.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);

describe('pure modules touch no browser API', () => {
  for (const f of PURE) {
    it(`${f} exists, imports in plain Node, has no browser API`, async () => {
      expect(has(f), `${f} must exist after the split`).toBe(true);
      await import(pathToFileURL(join(DIR, f)).href);
      const src = code(f);
      for (const word of BANNED) expect(src, `${f} mentions ${word}`).not.toMatch(new RegExp(`\\b${word}\\b`));
    });
  }
  for (const f of OPTIONAL_PURE) {
    it.skipIf(!has(f))(`${f} imports in plain Node, has no browser API`, async () => {
      await import(pathToFileURL(join(DIR, f)).href);
      const src = code(f);
      for (const word of BANNED) expect(src, `${f} mentions ${word}`).not.toMatch(new RegExp(`\\b${word}\\b`));
    });
  }
});

const RENDER = ['render.js', 'render-util.js', 'render-table.js', 'render-share.js', 'render-focus.js', 'render-result.js', 'render-import.js', 'render-coach.js', 'render-chop.js', 'render-assign.js'];
// Event files: listeners only, no top-level state, and the import file must not import events.js (no cycle).
const EVENT_FILES = ['events.js', 'events-import.js', 'events-coach.js', 'events-chop.js', 'events-assign.js'];

describe('render modules', () => {
  for (const f of RENDER) {
    it(`${f} exists, has no addEventListener`, () => {
      expect(has(f), `${f} must exist`).toBe(true);
      expect(code(f)).not.toMatch(/\baddEventListener\b/);
    });
    it(`${f} imports nothing from events.js`, () => {
      expect(importsOf(code(f)).filter((p) => /(^|\/)events(\.js)?$/.test(p))).toEqual([]);
    });
  }
});

describe('events.js and render modules hold no top-level state', () => {
  for (const f of [...EVENT_FILES, ...RENDER]) {
    it(`${f} has no top-level let or state object`, () => {
      const src = code(f);
      expect(src).not.toMatch(/^let\s/m);
      expect(src).not.toMatch(/^(?:export\s+)?const\s+\w+\s*=\s*(?:\{|\[|new\s|Object\.|Array\.)/m);
    });
  }
});

describe('estimate.js and kirotasks.js are pure and import only data.js', () => {
  for (const f of ['estimate.js', 'kirotasks.js']) {
    it(`${f} imports only from data.js`, () => {
      expect(importsOf(code(f))).toEqual(['./data.js']);
    });
  }
});
describe('events-assign.js', () => {
  it('imports nothing from events.js', () => {
    expect(importsOf(code('events-assign.js')).filter((p) => /(^|\/)events(\.js)?$/.test(p))).toEqual([]);
  });
});
describe('size limits', () => {
  it('render-assign.js is under 250 lines', () => {
    expect(read('render-assign.js').trimEnd().split('\n').length).toBeLessThan(250);
  });
  it('events.js is at most 364 lines', () => {
    expect(read('events.js').trimEnd().split('\n').length).toBeLessThanOrEqual(364);
  });
});
describe('assign.js has no top-level state', () => {
  it('has no top-level let or state object', () => {
    const src = code('assign.js');
    expect(src).not.toMatch(/^let\s/m);
    expect(src).not.toMatch(/^(?:export\s+)?const\s+\w+\s*=\s*(?:\{|\[|new\s|Object\.|Array\.)/m);
  });
});
describe('events-import.js', () => {
  it('imports nothing from events.js', () => {
    expect(importsOf(code('events-import.js')).filter((p) => /(^|\/)events(\.js)?$/.test(p))).toEqual([]);
  });
});
describe('app.js is thin wiring', () => {
  it(`is under ${APP_MAX_LINES} lines`, () => {
    expect(read('app.js').trimEnd().split('\n').length).toBeLessThan(APP_MAX_LINES);
  });
  it('has at most one document. call (the bootstrap)', () => {
    expect((code('app.js').match(/\bdocument\./g) || []).length).toBeLessThanOrEqual(1);
  });
});

describe('nothing imports app.js', () => {
  it('no module or test imports app.js', () => {
    const offenders = readdirSync(DIR)
      .filter((f) => f.endsWith('.js') && f !== 'separation.test.js')
      .filter((f) => importsOf(code(f)).some((p) => /(^|\/)app(\.js)?$/.test(p)));
    expect(offenders).toEqual([]);
  });
});

describe('share.js stays free of network and navigation APIs', () => {
  for (const word of SHARE_BANNED) {
    it(`share.js does not mention ${word}`, () => {
      expect(code('share.js')).not.toMatch(new RegExp(`\\b${word}\\b`));
    });
  }
});

describe('IO modules', () => {
  for (const f of IO_MODULES) {
    it(`${f} exists, imports in plain Node, has no DOM or storage API`, async () => {
      expect(has(f), `${f} must exist`).toBe(true);
      await import(pathToFileURL(join(DIR, f)).href);
      const src = code(f);
      for (const word of IO_BANNED) expect(src, `${f} mentions ${word}`).not.toMatch(new RegExp(`\\b${word}\\b`));
    });
    it(`${f} has no top-level let or state object`, () => {
      const src = code(f);
      expect(src).not.toMatch(/^let\s/m);
      expect(src).not.toMatch(/^(?:export\s+)?const\s+\w+\s*=\s*(?:\{|\[|new\s|Object\.|Array\.)/m);
    });
  }
  it('github.js does not reference the global fetch (fetchFn is allowed)', () => {
    expect(code('github.js')).not.toMatch(/\bfetch\b/);
  });
});

describe('no dynamic code or innerHTML in the share and import sources', () => {
  for (const f of CHECKED_FOR_EVAL) {
    it(`${f} uses no eval, new Function or innerHTML`, () => {
      const src = code(f);
      expect(src).not.toMatch(/\beval\s*\(/);
      expect(src).not.toMatch(/\bnew\s+Function\b/);
      expect(src).not.toMatch(/\binnerHTML\b/);
    });
  }
});
