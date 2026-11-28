// Separation guard for bench/. Comments are stripped before searching.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const DIR = fileURLToPath(new URL('.', import.meta.url));
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const code = (f) => strip(readFileSync(join(DIR, f), 'utf8'));
const MODULES = readdirSync(DIR).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'));
const IO_FILES = ['llm.js', 'store.js', 'run.js'];
const PURE = MODULES.filter((f) => !IO_FILES.includes(f));
const importsOf = (src) => [...src.matchAll(/from\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);

describe('bench modules', () => {
  it('has the expected modules', () => {
    for (const f of ['seed.js', 'prompts.js', 'parse.js', 'negotiate.js', 'orchestrate.js', 'rerun.js', 'cleaver.js', 'score.js', 'budget.js',
      'pacer.js', 'report.js', 'runner.js', 'llm.js', 'store.js', 'run.js']) expect(MODULES).toContain(f);
  });
  it('pure modules use no network, file system, process or console', () => {
    for (const f of PURE) {
      const src = code(f);
      expect(src, f).not.toMatch(/\bfetch\s*\(/);
      expect(importsOf(src).filter((p) => p.startsWith('node:')), f).toEqual([]);
      expect(src, f).not.toMatch(/\b(process|console|localStorage|document|window)\./);
    }
  });
  it('only llm.js calls fetch and only store.js reads files', () => {
    for (const f of MODULES) {
      if (f !== 'llm.js') expect(code(f), f).not.toMatch(/\bfetch\b/);
      if (f !== 'store.js') expect(importsOf(code(f)).filter((p) => p === 'node:fs'), f).toEqual([]);
    }
  });
  it('llm.js does no scoring, prompting or file access', () => {
    const imports = importsOf(code('llm.js'));
    expect(imports).toEqual(['./errors.js']);
  });
  it('only cleaver.js and score.js import the kit', () => {
    const users = MODULES.filter((f) => importsOf(code(f)).some((p) => p.includes('/kit/')));
    expect(users.sort()).toEqual(['cleaver.js', 'score.js']);
  });
  it('negotiation logic does not import the client, store or kit', () => {
    const imports = importsOf(code('negotiate.js'));
    expect(imports.sort()).toEqual(['./parse.js', './prompts.js']);
  });
  it('orchestrate.js imports only the parser and prompts', () => {
    expect(importsOf(code('orchestrate.js')).sort()).toEqual(['./parse.js', './prompts.js']);
  });
  it('report.js imports only the scorer', () => {
    expect(importsOf(code('report.js'))).toEqual(['./score.js']);
  });
  it('run.js is thin wiring, under 60 lines, with no kit or scoring imports', () => {
    expect(readFileSync(join(DIR, 'run.js'), 'utf8').trimEnd().split('\n').length).toBeLessThan(60);
    const imports = importsOf(code('run.js'));
    for (const p of imports) expect(p).not.toMatch(/kit|score|cleaver|negotiate|parse/);
  });
  it('nothing imports run.js', () => {
    const offenders = MODULES.filter((f) => importsOf(code(f)).some((p) => /(^|\/)run(\.js)?$/.test(p)));
    expect(offenders).toEqual([]);
  });
});

describe('banned word', () => {
  it('does not appear in bench/ or the spec', () => {
    const word = ['de', 'mo'].join('');
    const files = [];
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === 'logs') continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(js|md|json|jsonl)$/.test(e.name)) files.push(p);
      }
    };
    walk(DIR);
    walk(join(DIR, '..', '.kiro', 'specs', 'agent-bench'));
    for (const f of files) expect(readFileSync(f, 'utf8').toLowerCase(), f).not.toContain(word);
  });
});
