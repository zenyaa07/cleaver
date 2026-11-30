// Tests for events-import.js. No DOM and no Kit: onCrewChanged is a recording fake, and the
// document is a stub that captures the listeners bindImportEvents registers.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { ui } from './state.js';
import { createCrewData, setStrength } from './crew.js';
import { issuesToCrewData, reestimateHours } from './import-crew.js';
import { STRENGTH_KEYS, KIRO_INPUT_MAX, MSG_KIRO_TOO_LONG, MSG_KIRO_TOO_FEW, MSG_KIRO_SUCCESS, TASK_MAX } from './data.js';
import { kiroTasksToCrewData } from './import-crew.js';
import { parseKiroTasks } from './kirotasks.js';
import { makeImportHandlers, bindImportEvents } from './events-import.js';
const strengthEvent = (agent, value) => {
  const select = { dataset: { agent: String(agent) }, value };
  return { target: { closest: (sel) => (sel === 'select[data-kind="strength"]' ? select : null) } };
};
const clickEvent = (action, disabled = false) => {
  const button = { dataset: { action }, disabled };
  return { target: { closest: (sel) => (sel === `[data-action="${action}"]` ? button : null) } };
};
const importedCrew = () => {
  const issues = [
    { number: 1, title: 'Button', labels: ['ui'] },
    { number: 2, title: 'Endpoint', labels: ['api'] },
    { number: 3, title: 'Other', labels: [] },
  ];
  return issuesToCrewData(issues, createCrewData());
};
let calls;
let handlers;
beforeEach(() => {
  ui.crew = createCrewData();
  calls = [];
  handlers = makeImportHandlers((next) => { calls.push(next); });
});
describe('Strength change', () => {
  it('passes the new crew to onCrewChanged and leaves hours alone', () => {
    handlers.onStrengthChange(strengthEvent(1, 'testing'));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual(setStrength(ui.crew, 1, 'testing'));
    expect(calls[0].hours).toEqual(ui.crew.hours);
  });
  it('ignores other targets and values that are not a Strength', () => {
    handlers.onStrengthChange({ target: { closest: () => null } });
    handlers.onStrengthChange(strengthEvent(0, 'wizard'));
    expect(calls).toHaveLength(0);
  });
  it('passes the chosen Strength for any agent and option', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 }), fc.constantFrom(...STRENGTH_KEYS), (agent, key) => {
        calls.length = 0;
        handlers.onStrengthChange(strengthEvent(agent, key));
        expect(calls[0].strengths[agent]).toBe(key);
      }),
    );
  });
});
describe('Re-estimate button', () => {
  it('overwrites imported rows from their Area and the new Strengths, through onCrewChanged', () => {
    ui.crew = setStrength(importedCrew(), 0, 'backend');
    handlers.onReestimateClick(clickEvent('reestimate'));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual(reestimateHours(ui.crew));
    expect(calls[0].hours).not.toEqual(ui.crew.hours);
  });
  it('leaves manual rows unchanged', () => {
    const imported = importedCrew();
    const mixed = { ...imported, hours: imported.hours.map((row) => row.map(() => 8)), origins: imported.origins.map((o, t) => (t === 2 ? { kind: 'manual' } : o)) };
    ui.crew = mixed;
    handlers.onReestimateClick(clickEvent('reestimate'));
    expect(calls[0].hours.map((row) => row[2])).toEqual(mixed.hours.map((row) => row[2]));
    expect(calls[0].hours.map((row) => row[0])).not.toEqual(mixed.hours.map((row) => row[0]));
  });
  it('ignores other clicks and a disabled button', () => {
    handlers.onReestimateClick(clickEvent('reset'));
    handlers.onReestimateClick(clickEvent('reestimate', true));
    expect(calls).toHaveLength(0);
  });
});
describe('bindImportEvents', () => {
  const registered = {};
  beforeEach(() => {
    for (const key of Object.keys(registered)) delete registered[key];
    vi.stubGlobal('document', { addEventListener: (type, fn) => { (registered[type] ??= []).push(fn); } });
  });
  afterEach(() => vi.unstubAllGlobals());
  it('registers its listeners on the document, and they call onCrewChanged', () => {
    bindImportEvents((next) => calls.push(next));
    expect(registered.change).toHaveLength(2);
    expect(registered.click).toHaveLength(2);
    expect(registered.submit).toHaveLength(1);
    registered.change[0](strengthEvent(0, 'docs'));
    registered.click[0](clickEvent('reestimate'));
    expect(calls).toHaveLength(2);
  });
});

// ---------- Source_Control and Kiro import (ghostcrew-strengths) ----------
const TASKS_TEXT = ['- [ ] 1. Build the UI', '- [x] 2. Add API route', '- [ ] 3. Write docs'].join('\n');
let log;
let nodes;
let kiro;
const textOf = (id) => nodes[id].textContent;
function makeButton(source, pressed) {
  const state = { textContent: '' };
  const button = { dataset: { source }, attrs: { 'aria-pressed': pressed }, setAttribute(n, v) { this.attrs[n] = v; }, querySelector: () => state, state };
  return button;
}
beforeEach(() => {
  log = [];
  const buttons = [makeButton('github', 'true'), makeButton('kiro', 'false')];
  nodes = {
    'kiro-message': { textContent: '', hidden: true },
    'source-control': { querySelectorAll: () => buttons, buttons },
    'import-form': { hidden: false },
    'kiro-form': { hidden: true },
  };
  vi.stubGlobal('document', { getElementById: (id) => nodes[id] ?? null });
  ui.crew = createCrewData();
  ui.source = 'github';
  ui.onlyUnfinished = true;
  kiro = makeImportHandlers((next) => log.push(['crew', next]), (text) => log.push(['announce', text]));
});
afterEach(() => vi.unstubAllGlobals());
const sourceEvent = (source) => ({ target: { closest: (sel) => (sel === '.source-choice' ? { dataset: { source } } : null) } });
describe('Source_Control events', () => {
  it('changes the chosen source and the shown form, and nothing else', () => {
    const crew = ui.crew;
    kiro.onSourceClick(sourceEvent('kiro'));
    expect(ui.source).toBe('kiro');
    expect(nodes['import-form'].hidden).toBe(true);
    expect(nodes['kiro-form'].hidden).toBe(false);
    expect(nodes['source-control'].buttons.map((b) => b.attrs['aria-pressed'])).toEqual(['false', 'true']);
    expect(ui.crew).toBe(crew);
    expect(log).toEqual([]);
  });
  it('ignores a value that is not a source', () => {
    kiro.onSourceClick(sourceEvent('ftp'));
    expect(ui.source).toBe('github');
  });
  it('writes the checkbox value to ui.onlyUnfinished', () => {
    const change = (checked) => ({ target: { closest: (sel) => (sel === '#kiro-unfinished' ? { checked } : null) } });
    kiro.onUnfinishedChange(change(false));
    expect(ui.onlyUnfinished).toBe(false);
    kiro.onUnfinishedChange(change(true));
    expect(ui.onlyUnfinished).toBe(true);
  });
  // Feature: ghostcrew-strengths, Property 18
  it('Property 18: changing the source any number of times leaves the crew and typed text untouched', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('github', 'kiro'), { minLength: 1, maxLength: 8 }), (picks) => {
        const before = structuredClone(ui.crew);
        nodes['kiro-textarea'] = { value: 'typed' };
        for (const pick of picks) kiro.onSourceClick(sourceEvent(pick));
        expect(ui.crew).toEqual(before);
        expect(nodes['kiro-textarea'].value).toBe('typed');
        expect(ui.source).toBe(picks.at(-1));
        expect(log).toEqual([]);
      }),
    );
  });
});
describe('Kiro import', () => {
  const submit = (text) => kiro.onKiroSubmit({ preventDefault() { } }, { readText: () => text });
  it('passes the converted crew to onCrewChanged, then shows and announces the success text once', () => {
    submit(TASKS_TEXT);
    const expected = MSG_KIRO_SUCCESS.replace('{n}', '2'); // "Only unfinished" is on by default, so the checked task is skipped
    expect(log.map(([kind]) => kind)).toEqual(['crew', 'announce']);
    expect(log[0][1]).toEqual(kiroTasksToCrewData(parseKiroTasks(TASKS_TEXT, { onlyUnfinished: true }), createCrewData()));
    expect(log[1][1]).toBe(expected);
    expect(textOf('kiro-message')).toBe(expected);
    expect(nodes['kiro-message'].hidden).toBe(false);
  });
  it('keeps checked tasks when the checkbox is off', () => {
    ui.onlyUnfinished = false;
    submit(TASKS_TEXT);
    expect(log[0][1].tasks).toHaveLength(3);
    expect(textOf('kiro-message')).toBe(MSG_KIRO_SUCCESS.replace('{n}', '3'));
  });
  it('clears the previous message before parsing', () => {
    nodes['kiro-message'].textContent = 'old';
    nodes['kiro-message'].hidden = false;
    submit(TASKS_TEXT);
    expect(textOf('kiro-message')).not.toBe('old');
  });
  it('shows "That file is too long." for text over KIRO_INPUT_MAX, announces it once and keeps the crew', () => {
    submit('x'.repeat(KIRO_INPUT_MAX + 1));
    expect(MSG_KIRO_TOO_LONG).toBe('That file is too long.');
    expect(textOf('kiro-message')).toBe(MSG_KIRO_TOO_LONG);
    expect(log).toEqual([['announce', MSG_KIRO_TOO_LONG]]);
  });
  it('shows "Need at least 2 tasks." for empty text, one task and no matching lines', () => {
    for (const text of ['', '- [ ] 1. Only one', 'nothing to see here']) {
      log.length = 0;
      submit(text);
      expect(textOf('kiro-message')).toBe(MSG_KIRO_TOO_FEW);
      expect(log).toEqual([['announce', MSG_KIRO_TOO_FEW]]);
    }
  });
  it('accepts exactly KIRO_INPUT_MAX characters', () => {
    const line = '- [ ] 1. Task\n';
    const text = (line.repeat(Math.ceil(KIRO_INPUT_MAX / line.length))).slice(0, KIRO_INPUT_MAX);
    submit(text);
    expect(log[0][0]).toBe('crew');
    expect(log[0][1].tasks.length).toBeLessThanOrEqual(TASK_MAX);
  });
  it('submits only from the Kiro form', () => {
    nodes['kiro-textarea'] = { value: TASKS_TEXT };
    kiro.onKiroFormSubmit({ preventDefault() { }, target: { id: 'import-form' } });
    expect(log).toEqual([]);
    kiro.onKiroFormSubmit({ preventDefault() { }, target: { id: 'kiro-form' } });
    expect(log.map(([kind]) => kind)).toEqual(['crew', 'announce']);
  });
  // Feature: ghostcrew-strengths, Property 17
  it('Property 17: text with fewer than 2 tasks sets the too-few message and calls nothing else', () => {
    const noise = fc.array(fc.constantFrom('# Heading', 'Requirements: 1.1', 'note', ''), { maxLength: 6 });
    fc.assert(
      fc.property(noise, fc.boolean(), (lines, withOne) => {
        log.length = 0;
        const text = [...lines, ...(withOne ? ['- [ ] 1. One task'] : [])].join('\n');
        submit(text);
        expect(textOf('kiro-message')).toBe(MSG_KIRO_TOO_FEW);
        expect(log).toEqual([['announce', MSG_KIRO_TOO_FEW]]);
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 20
  it('Property 20: a failed Kiro import leaves the crew unchanged', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 40 }).filter((t) => parseKiroTasks(t, { onlyUnfinished: true }).length < 2), fc.constant('y'.repeat(KIRO_INPUT_MAX + 1))), (text) => {
        const before = structuredClone(ui.crew);
        log.length = 0;
        submit(text);
        expect(ui.crew).toEqual(before);
        expect(log.filter(([kind]) => kind === 'crew')).toEqual([]);
      }),
    );
  });
  it('never echoes pasted text in the message', () => {
    submit('SECRET-LINE\n- [ ] 1. SECRET-TITLE');
    expect(textOf('kiro-message')).not.toContain('SECRET');
  });
});
