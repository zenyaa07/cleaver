import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from './store.js';

const fresh = () => createStore(mkdtempSync(join(tmpdir(), 'bench-')));
describe('store', () => {
  it('returns empty results when none are saved', () => {
    expect(fresh().loadResults()).toEqual({ meta: {}, runs: {}, aborted: [], replaced: [] });
  });
  it('round-trips results', () => {
    const s = fresh();
    const r = { meta: { a: 1 }, runs: { '1:cleaver': { x: 1 } }, aborted: [], replaced: [] };
    s.saveResults(r);
    expect(s.loadResults()).toEqual(r);
  });
  it('appends log lines and writes the report', () => {
    const s = fresh();
    s.appendLog('1-negotiate', { n: 1 });
    s.appendLog('1-negotiate', { n: 2 });
    expect(readFileSync(join(s.paths.logs, '1-negotiate.jsonl'), 'utf8').trim().split('\n')).toHaveLength(2);
    s.writeReport('hello');
    expect(readFileSync(s.paths.report, 'utf8')).toBe('hello');
  });
  it('reads a missing text file as empty', () => {
    expect(fresh().readText('/no/such/file')).toBe('');
  });
});
