// Tests for kirotasks.js (Kiro_Parser). Pure: no DOM, no Kit.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseKiroTasks } from './kirotasks.js';
import { TASK_MAX, KIRO_NAME_MAX, KIRO_INPUT_MAX } from './data.js';
const all = { onlyUnfinished: false };
const open = { onlyUnfinished: true };
// A real snippet from .kiro/specs/ghostcrew-custom/tasks.md (long lines shortened after the title).
const REAL = [
  '## Tasks',
  '- [x] 1. Kit: add `totalCost(items, costsPerAgent, bundles)` to `kit/fair.js`',
  '  - [x] 1.1 Implement `totalCost` returning `{ perAgent, total }` per the design section "totalCost signature".',
  '  - [x] 1.3 Property 1: totalCost sums agent costs per bundle _Requirements: 11.2_',
  '- [ ] 2. MCP decision: inspect `mcp/server.js` and `mcp/server.test.js`',
  '  - [ ] 2.1 Read how `round_robin` and `auto_fill_plates` are registered',
  '    _Requirements: 3.1, 3.2_',
  '',
].join('\n');
describe('parseKiroTasks examples', () => {
  it('reads a real snippet: tasks and nested tasks, skipping headings and Requirements lines', () => {
    const tasks = parseKiroTasks(REAL, all);
    expect(tasks.map((t) => t.number)).toEqual(['1.', '1.1', '1.3', '2.', '2.1']);
    expect(tasks[0].checked).toBe(true);
    expect(tasks[3].checked).toBe(false);
    expect(tasks[0].title).toBe('Kit: add `totalCost(items, costsPerAgent, bundles)` to `kit/fair.js`');
  });
  it('reads checked, unchecked, upper-case X and optional "*" tasks', () => {
    const text = ['- [ ] 1. A task', '- [x] 2. B task', '- [X] 3. C task', '- [ ]* 4. D task', '- [x]* 5.1 E task'].join('\n');
    const tasks = parseKiroTasks(text, all);
    expect(tasks.map((t) => [t.number, t.checked])).toEqual([['1.', false], ['2.', true], ['3.', true], ['4.', false], ['5.1', true]]);
    expect(tasks[3].title).toBe('D task');
  });
  it('accepts any indent and deeper numbers', () => {
    const tasks = parseKiroTasks('\t\t- [ ] 10.2.3 Deep task\n      - [ ] 3.1 Nested', all);
    expect(tasks.map((t) => t.name)).toEqual(['10.2.3 Deep task', '3.1 Nested']);
  });
  it('skips lines that are not task lines', () => {
    const text = ['# Title', 'Requirements: 1.1, 2.2', '- plain bullet', '- [ ] no number here', '  - [ ] 1.1', '1. numbered', '', '- [ ] 7. Real'].join('\n');
    expect(parseKiroTasks(text, all).map((t) => t.name)).toEqual(['7. Real']);
  });
  it('accepts Windows and Unix line endings', () => {
    const unix = '- [ ] 1. One\n- [x] 2. Two';
    expect(parseKiroTasks(unix.replace(/\n/g, '\r\n'), all)).toEqual(parseKiroTasks(unix, all));
    expect(parseKiroTasks(unix, all)).toHaveLength(2);
  });
  it('skips checked tasks only when onlyUnfinished is on', () => {
    const text = '- [x] 1. Done\n- [ ] 2. Open\n- [x] 3. Done too\n- [ ] 4. Open too';
    expect(parseKiroTasks(text, open).map((t) => t.number)).toEqual(['2.', '4.']);
    expect(parseKiroTasks(text, all)).toHaveLength(4);
  });
  it('trims the name to the limit, exactly', () => {
    const at = (n) => parseKiroTasks(`- [ ] 1. ${'x'.repeat(n)}`, all)[0].name;
    expect(at(KIRO_NAME_MAX - 3)).toHaveLength(KIRO_NAME_MAX); // "1. " + 37 = 40
    expect(at(KIRO_NAME_MAX - 3)).toBe(`1. ${'x'.repeat(37)}`);
    expect(at(KIRO_NAME_MAX - 2)).toHaveLength(KIRO_NAME_MAX); // 41 cut to 40
    expect(at(200)).toHaveLength(KIRO_NAME_MAX);
  });
  it('does not end a name on half a surrogate pair', () => {
    const name = parseKiroTasks(`- [ ] 1. ${'x'.repeat(36)}\u{1F600}`, all)[0].name;
    expect(name).toBe(`1. ${'x'.repeat(36)}`);
  });
  it('returns at most TASK_MAX tasks, counted after skipping', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `- [${i < 5 ? 'x' : ' '}] ${i + 1}. Task ${i + 1}`).join('\n');
    expect(parseKiroTasks(lines, all)).toHaveLength(TASK_MAX);
    const unfinished = parseKiroTasks(lines, open);
    expect(unfinished).toHaveLength(TASK_MAX);
    expect(unfinished[0].number).toBe('6.');
  });
  it('gives fewer than 2 tasks for empty text and for text with one task', () => {
    expect(parseKiroTasks('', all)).toEqual([]);
    expect(parseKiroTasks('- [ ] 1. Only one', all)).toHaveLength(1);
  });
  it('parses input longer than KIRO_INPUT_MAX without throwing', () => {
    const huge = '- [ ] 1. Task\n'.repeat(Math.ceil(KIRO_INPUT_MAX / 10));
    expect(huge.length).toBeGreaterThan(KIRO_INPUT_MAX);
    expect(parseKiroTasks(huge, all)).toHaveLength(TASK_MAX);
  });
  it('treats non-string input as no tasks', () => {
    for (const bad of [undefined, null, 5, {}, []]) expect(parseKiroTasks(bad, all)).toEqual([]);
  });
});
describe('parseKiroTasks properties', () => {
  const titleArb = fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ,.`'-]{0,30}$/).map((t) => t.trim()).filter((t) => t.length > 0);
  const numberArb = fc.array(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 3 }).map((parts) => parts.join('.'));
  const lineArb = fc.record({
    indent: fc.constantFrom('', '  ', '\t', '    '),
    mark: fc.constantFrom(' ', 'x', 'X'),
    star: fc.constantFrom('', '*'),
    number: numberArb,
    dot: fc.constantFrom('', '.'),
    title: titleArb,
  });
  const render = (l) => `${l.indent}- [${l.mark}]${l.star} ${l.number}${l.dot} ${l.title}`;
  // Feature: ghostcrew-strengths, Property 13
  it('reads every constructed valid task line', () => {
    fc.assert(
      fc.property(lineArb, (l) => {
        const [task] = parseKiroTasks(render(l), all);
        expect(task.number).toBe(l.number + l.dot);
        expect(task.title).toBe(l.title);
        expect(task.checked).toBe(l.mark !== ' ');
        expect(task.name).toBe(`${l.number}${l.dot} ${l.title}`.slice(0, KIRO_NAME_MAX).trimEnd());
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 14
  it('skips lines that are not task lines', () => {
    const noise = fc.oneof(
      fc.constantFrom('# Heading', 'Requirements: 1.1', '- plain bullet', '  _Requirements: 2.3_', '', '1. numbered'),
      fc.stringMatching(/^[A-Za-z ]{0,20}$/),
    );
    fc.assert(
      fc.property(fc.array(noise, { maxLength: 10 }), lineArb, (lines, l) => {
        const text = [...lines, render(l), ...lines].join('\n');
        expect(parseKiroTasks(text, all)).toHaveLength(1);
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 15
  it('applies the unfinished filter and the cap exactly', () => {
    fc.assert(
      fc.property(fc.array(lineArb, { maxLength: 30 }), fc.boolean(), (lines, onlyUnfinished) => {
        const text = lines.map(render).join('\n');
        const expected = lines.filter((l) => !(onlyUnfinished && l.mark !== ' ')).slice(0, TASK_MAX);
        const got = parseKiroTasks(text, { onlyUnfinished });
        expect(got.map((t) => t.title)).toEqual(expected.map((l) => l.title));
        expect(got.length).toBeLessThanOrEqual(TASK_MAX);
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 16
  it('never throws and returns at most TASK_MAX tasks for any input', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: 'binary', maxLength: 400 }), fc.anything()), fc.boolean(), (value, onlyUnfinished) => {
        const out = parseKiroTasks(value, { onlyUnfinished });
        expect(Array.isArray(out)).toBe(true);
        expect(out.length).toBeLessThanOrEqual(TASK_MAX);
      }),
    );
    expect(() => parseKiroTasks('- [ ] 1. x', null)).not.toThrow();
  });
});
