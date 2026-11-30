// Tests for events-assign.js. No network and no real DOM: fetch is a recording fake, the token is read
// from a stand-in input, and document is a stub that holds just the nodes the Send_Section touches.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { ui } from './state.js';
import { encodeCrewData } from './share.js';
import {
  MSG_SEND_DONE, MSG_LABEL_COLLISION, SEND_REASON_MESSAGES,
} from './data.js';
import { makeAssignHandlers } from './events-assign.js';

const TOKEN = 'ghp_SECRET_token_123';
let nodes;
let rows;
let handlers;
let calls;
let saved;

function makeNode(extra = {}) {
  return { textContent: '', hidden: false, disabled: false, value: '', ...extra };
}

// Agent rows: each has a body whose children are the tags added by showAgentLabelTags.
function makeRow(agent) {
  const body = {
    children: [],
    append(tag) { tag.parent = body; body.children.push(tag); },
  };
  return {
    dataset: { agent: String(agent) },
    body,
    querySelector(sel) {
      if (sel === '.agent-body') return body;
      if (sel === '.agent-label-tag') return body.children[0] ?? null;
      return null;
    },
  };
}

function installDom(agentCount) {
  nodes = {
    'send-section': makeNode({ hidden: true }),
    'send-token': makeNode(),
    'send-btn': makeNode({ disabled: true }),
    'send-status': makeNode(),
  };
  rows = Array.from({ length: agentCount }, (_, i) => makeRow(i));
  vi.stubGlobal('document', {
    getElementById: (id) => nodes[id] ?? null,
    createElement: () => ({
      className: '',
      textContent: '',
      remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); },
    }),
    querySelectorAll: (sel) => (sel === '#fair-agents .agent-row' ? rows : sel === '.agent-label-tag' ? rows.flatMap((r) => r.body.children) : []),
  });
}

const tagTexts = () => rows.map((r) => r.body.children[0]?.textContent ?? null);

function crewOf(agents = ['Pixel', 'Mo Li'], origins) {
  const tasks = ['A', 'B', 'C'];
  return {
    tasks,
    agents,
    hours: tasks.map(() => agents.map(() => 1)),
    strengths: agents.map(() => 'general'),
    repo: { owner: 'o', name: 'r' },
    origins: origins ?? tasks.map((_, i) => ({ kind: 'imported', number: i + 1, labels: [] })),
  };
}
const stateOf = (agents = 2) => ({ fair: { bundles: agents === 2 ? [['A', 'C'], ['B']] : Array.from({ length: agents }, () => []) } });
function makeCtx({ crew = crewOf(), state = stateOf() } = {}) {
  ui.crew = crew;
  ui.currentState = state;
}

const res = (status, extra = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => [],
  text: async () => 'hostile <b>raw</b> text',
  ...extra,
});
// Fake fetch: records every request; `statusFor(callIndex)` picks the response status.
function makeFetch(statusFor = () => 200) {
  return async (url, init) => {
    calls.push({ url, init });
    return res(statusFor(calls.length - 1));
  };
}
const clickEvent = () => ({ target: { closest: (sel) => (sel === '#send-btn' ? nodes['send-btn'] : null) } });

beforeEach(() => {
  saved = { crew: ui.crew, currentState: ui.currentState, sending: ui.sending, importing: ui.importing, player: ui.player };
  calls = [];
  installDom(2);
  ui.sending = false;
  ui.importing = false;
  ui.player = { run: 0, timers: [], phase: 'idle' };
  handlers = makeAssignHandlers({ readToken: () => nodes['send-token'].value });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Object.assign(ui, saved);
});

describe('Send_Section eligibility', () => {
  // Feature: ghostcrew-github-assign, Property 11
  it('Property 11: shown exactly when a result exists and every row is an imported issue with a number', () => {
    const origin = fc.oneof(
      fc.record({ kind: fc.constant('imported'), number: fc.integer({ min: 1, max: 9999 }) }),
      fc.record({ kind: fc.constant('imported') }),
      fc.record({ kind: fc.constant('manual') }),
      fc.record({ kind: fc.constant('kiro') }),
    );
    fc.assert(
      fc.property(fc.array(origin, { maxLength: 5 }), fc.boolean(), fc.boolean(), (origins, withRepo, withState) => {
        const crew = { ...crewOf(), repo: withRepo ? { owner: 'o', name: 'r' } : null, origins };
        ui.crew = crew;
        ui.currentState = withState ? stateOf() : null;
        nodes['send-token'].value = TOKEN;
        handlers.refresh();
        const expected =
          withState && withRepo && origins.length > 0 &&
          origins.every((o) => o.kind === 'imported' && Number.isInteger(o.number));
        expect(nodes['send-section'].hidden).toBe(!expected);
        expect(nodes['send-btn'].disabled).toBe(!expected);
      }),
      { numRuns: 100 },
    );
  });

  it('is hidden for the sample, a Kiro import and a crew with a manual row', () => {
    const cases = [
      { ...crewOf(), repo: null, origins: crewOf().tasks.map(() => ({ kind: 'manual' })) },
      { ...crewOf(), repo: null, origins: crewOf().tasks.map(() => ({ kind: 'kiro', area: 'ui' })) },
      crewOf(undefined, [{ kind: 'imported', number: 1 }, { kind: 'manual' }, { kind: 'imported', number: 3 }]),
    ];
    for (const crew of cases) {
      makeCtx({ crew });
      nodes['send-token'].value = TOKEN;
      handlers.refresh();
      expect(nodes['send-section'].hidden).toBe(true);
    }
  });

  it('keeps the button disabled before the deal ends', () => {
    makeCtx({ state: null });
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    expect(nodes['send-section'].hidden).toBe(true);
    expect(nodes['send-btn'].disabled).toBe(true);
  });

  it('keeps the button disabled while the token is empty and enables it after an input event with text', () => {
    makeCtx();
    handlers.refresh();
    expect(nodes['send-section'].hidden).toBe(false);
    expect(nodes['send-btn'].disabled).toBe(true);
    nodes['send-token'].value = TOKEN;
    handlers.onTokenInput();
    expect(nodes['send-btn'].disabled).toBe(false);
    nodes['send-token'].value = '';
    handlers.onTokenInput();
    expect(nodes['send-btn'].disabled).toBe(true);
  });
});

describe('Send click', () => {
  it('with an empty token sends no request and leaves the Status_Line unchanged', async () => {
    makeCtx();
    handlers.refresh();
    nodes['send-status'].textContent = 'before';
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch() });
    expect(calls).toHaveLength(0);
    expect(nodes['send-status'].textContent).toBe('before');
  });

  it('ignores a disabled button and clicks elsewhere', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    nodes['send-btn'].disabled = true;
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch() });
    await handlers.onSendClick({ target: { closest: () => null } }, { fetchFn: makeFetch() });
    expect(calls).toHaveLength(0);
  });

  it('shows progress text during a multi-issue send', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    const seen = [];
    const fetchFn = async (url, init) => {
      calls.push({ url, init });
      if (init.method === 'GET') seen.push(nodes['send-status'].textContent);
      expect(ui.sending).toBe(true);
      return res(200);
    };
    await handlers.onSendClick(clickEvent(), { fetchFn });
    expect(seen).toEqual(['Sending 1 of 3...', 'Sending 2 of 3...', 'Sending 3 of 3...']);
    expect(ui.sending).toBe(false);
  });

  it('on success clears the token, shows the done text and the Agent_Label tags', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    expect(tagTexts()).toEqual([null, null]);
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch() });
    expect(nodes['send-token'].value).toBe('');
    expect(nodes['send-status'].textContent).toBe(MSG_SEND_DONE.replace('{total}', '3'));
    expect(tagTexts()).toEqual(['agent:pixel', 'agent:mo-li']);
  });

  it('keeps the progress/result message through a later refresh()', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch() });
    const done = nodes['send-status'].textContent;
    handlers.refresh();
    handlers.onTokenInput();
    expect(nodes['send-status'].textContent).toBe(done);
    expect(tagTexts()).toEqual(['agent:pixel', 'agent:mo-li']);
    // a failure message survives too
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch(() => 401) });
    const failed = nodes['send-status'].textContent;
    handlers.refresh();
    expect(nodes['send-status'].textContent).toBe(failed);
  });

  it('after a mid-send failure keeps the token and shows the labelled count', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch((i) => (i === 2 ? 401 : 200)) });
    expect(nodes['send-token'].value).toBe(TOKEN);
    expect(nodes['send-status'].textContent).toBe(`${SEND_REASON_MESSAGES.unauthorized} 1 issues labelled.`);
    expect(tagTexts()).toEqual([null, null]);
    expect(ui.sending).toBe(false);
  });

  it('shows the exact fixed message per Failure_Reason, even for hostile response text', async () => {
    const cases = [
      [401, null, 'unauthorized'],
      [403, null, 'forbidden'],
      [403, '0', 'rate_limit'],
      [429, null, 'rate_limit'],
      [500, null, 'network'],
    ];
    for (const [status, remaining, reason] of cases) {
      makeCtx();
      calls = [];
      nodes['send-token'].value = TOKEN;
      handlers.refresh();
      const fetchFn = async () => res(status, { headers: { get: (n) => (n === 'x-ratelimit-remaining' ? remaining : null) } });
      await handlers.onSendClick(clickEvent(), { fetchFn });
      expect(nodes['send-status'].textContent).toBe(`${SEND_REASON_MESSAGES[reason]} 0 issues labelled.`);
      expect(nodes['send-status'].textContent).not.toContain('hostile');
    }
    makeCtx();
    nodes['send-token'].value = TOKEN;
    await handlers.onSendClick(clickEvent(), { fetchFn: async () => { throw new Error(`boom ${TOKEN}`); } });
    expect(nodes['send-status'].textContent).toBe(`${SEND_REASON_MESSAGES.network} 0 issues labelled.`);
  });

  it('a second click after a failure starts at the first issue', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch((i) => (i === 2 ? 500 : 200)) });
    calls = [];
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch() });
    expect(calls[0].url).toContain('/issues/1/labels');
    expect(calls).toHaveLength(6);
  });

  it('never leaves the token in ui, the share hash, or any element but the input', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch((i) => (i === 1 ? 401 : 200)) });
    expect(nodes['send-token'].value).toBe(TOKEN); // kept for a retry, in the input only
    expect(JSON.stringify(ui)).not.toContain(TOKEN);
    expect(encodeCrewData(ui.crew)).not.toContain(TOKEN);
    for (const [id, node] of Object.entries(nodes)) {
      if (id !== 'send-token') expect(JSON.stringify(node)).not.toContain(TOKEN);
    }
  });
});

describe('Label collision', () => {
  it('disables the button and shows the collision text; fixing it clears the text and re-enables', () => {
    makeCtx({ crew: crewOf(['Pixel', 'pixel']) });
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    expect(nodes['send-btn'].disabled).toBe(true);
    expect(nodes['send-status'].textContent).toBe(MSG_LABEL_COLLISION);
    ui.crew = crewOf(['Pixel', 'Mo Li']);
    handlers.refresh();
    expect(nodes['send-status'].textContent).toBe('');
    expect(nodes['send-btn'].disabled).toBe(false);
  });

  it('refresh leaves other messages alone when there is no collision', () => {
    makeCtx();
    nodes['send-status'].textContent = 'Something else';
    handlers.refresh();
    expect(nodes['send-status'].textContent).toBe('Something else');
  });
});

describe('Agent_Label tags', () => {
  it('are removed when ui.currentState is cleared, and come back to re-created rows after a send', async () => {
    makeCtx();
    nodes['send-token'].value = TOKEN;
    handlers.refresh();
    await handlers.onSendClick(clickEvent(), { fetchFn: makeFetch() });
    expect(tagTexts()).toEqual(['agent:pixel', 'agent:mo-li']);
    rows = [makeRow(0), makeRow(1)]; // a render re-creates the rows
    handlers.refresh();
    expect(tagTexts()).toEqual(['agent:pixel', 'agent:mo-li']);
    ui.currentState = null;
    handlers.refresh();
    expect(tagTexts()).toEqual([null, null]);
    expect(nodes['send-section'].hidden).toBe(true);
  });
});
