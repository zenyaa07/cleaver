// Unit tests for crew.js. No DOM, no Kit.
// Validates: Requirements 15.1, 15.2

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  TASKS,
  AGENTS,
  COSTS_PER_AGENT,
  MSG_NAME_EMPTY,
  MSG_NAME_DUPLICATE,
  MSG_HOUR_INVALID,
  REASON_TASK_LIMIT,
  REASON_TASK_MINIMUM,
  REASON_AGENT_LIMIT,
  REASON_AGENT_MINIMUM,
  DEFAULT_HOUR,
  DEFAULT_STRENGTHS,
  STRENGTH_KEYS,
} from './data.js';
import {
  createCrewData,
  resetToSample,
  setTaskName,
  setAgentName,
  setHour,
  addTask,
  removeTask,
  setAgentCount,
  isEdited,
  validateCrewData,
  setStrength,
} from './crew.js';

const sample = () => createCrewData();

function withTaskCount(n) {
  let crew = sample();
  while (crew.tasks.length < n) crew = addTask(crew);
  while (crew.tasks.length > n) crew = removeTask(crew, crew.tasks.length - 1);
  return crew;
}

// Builds a crew with n tasks by direct construction, so counts outside 2..12 can be checked.
function rawCrew(taskCount, agentCount) {
  return {
    tasks: Array.from({ length: taskCount }, (_, i) => `T${i + 1}`),
    agents: Array.from({ length: agentCount }, (_, i) => `A${i + 1}`),
    hours: Array.from({ length: agentCount }, () => Array(taskCount).fill(1)),
  };
}

describe('names', () => {
  it('flags empty and whitespace task names', () => {
    for (const bad of ['', '   ', '\t']) {
      const v = validateCrewData(setTaskName(sample(), 0, bad));
      expect(v.valid).toBe(false);
      expect(v.fieldMessages.taskNames[0]).toBe(MSG_NAME_EMPTY);
    }
  });

  it('flags empty and whitespace agent names', () => {
    for (const bad of ['', '  ']) {
      const v = validateCrewData(setAgentName(sample(), 1, bad));
      expect(v.valid).toBe(false);
      expect(v.fieldMessages.agentNames[1]).toBe(MSG_NAME_EMPTY);
      expect(v.fieldMessages.agentNames[0]).toBeNull();
    }
  });

  it('flags duplicate task names ignoring case and spaces, on each duplicate', () => {
    for (const dup of ['fix login bug', 'FIX LOGIN BUG', ' Fix  Login Bug ', 'FixLoginBug']) {
      const v = validateCrewData(setTaskName(sample(), 1, dup));
      expect(v.valid).toBe(false);
      expect(v.fieldMessages.taskNames[0]).toBe(MSG_NAME_DUPLICATE);
      expect(v.fieldMessages.taskNames[1]).toBe(MSG_NAME_DUPLICATE);
      expect(v.fieldMessages.taskNames[2]).toBeNull();
    }
  });

  it('allows duplicate agent names', () => {
    const v = validateCrewData(setAgentName(sample(), 1, AGENTS[0].name));
    expect(v.valid).toBe(true);
  });

  it('accepts the Sample', () => {
    const v = validateCrewData(sample());
    expect(v.valid).toBe(true);
    expect(v.countMessages).toEqual({ tasks: null, agents: null });
  });
});

describe('hours', () => {
  const hourMessage = (value) =>
    validateCrewData(setHour(sample(), 0, 0, value)).fieldMessages.hours[0][0];

  it.each([0, 0.5, 4, 99, 98.5])('accepts %s', (value) => {
    expect(hourMessage(value)).toBeNull();
  });

  it.each([-0.5, 99.5, 100, 0.25, 1.1, NaN, Infinity, '', 'abc', '4', null, undefined])(
    'rejects %s',
    (value) => {
      expect(hourMessage(value)).toBe(MSG_HOUR_INVALID);
    },
  );

  it('marks the whole crew invalid and only the bad cell', () => {
    const v = validateCrewData(setHour(sample(), 1, 2, 99.5));
    expect(v.valid).toBe(false);
    expect(v.fieldMessages.hours[1][2]).toBe(MSG_HOUR_INVALID);
    expect(v.fieldMessages.hours[0][2]).toBeNull();
  });
});

describe('counts', () => {
  it.each([
    [1, REASON_TASK_MINIMUM, false],
    [2, null, true],
    [12, null, true],
    [13, REASON_TASK_LIMIT, false],
  ])('task count %i', (n, message, valid) => {
    const v = validateCrewData(rawCrew(n, 3));
    expect(v.countMessages.tasks).toBe(message);
    expect(v.valid).toBe(valid);
  });

  it.each([
    [1, REASON_AGENT_MINIMUM, false],
    [2, null, true],
    [4, null, true],
    [5, REASON_AGENT_LIMIT, false],
  ])('agent count %i', (n, message, valid) => {
    const v = validateCrewData(rawCrew(4, n));
    expect(v.countMessages.agents).toBe(message);
    expect(v.valid).toBe(valid);
  });
});

describe('Sample and reset', () => {
  it('createCrewData and resetToSample equal the Sample data', () => {
    for (const crew of [createCrewData(), resetToSample()]) {
      expect(crew.tasks).toEqual(TASKS);
      expect(crew.agents).toEqual(AGENTS.map((a) => a.name));
      expect(crew.hours).toEqual(COSTS_PER_AGENT);
    }
  });

  it('returns fresh copies that do not alias the Sample', () => {
    const crew = resetToSample();
    crew.hours[0][0] = 77;
    crew.tasks[0] = 'x';
    expect(COSTS_PER_AGENT[0][0]).not.toBe(77);
    expect(TASKS[0]).not.toBe('x');
    expect(createCrewData().hours[0][0]).toBe(COSTS_PER_AGENT[0][0]);
  });

  it('reset after edits returns the Sample', () => {
    const edited = addTask(setHour(setTaskName(sample(), 0, 'Other'), 0, 0, 1));
    expect(isEdited(edited)).toBe(true);
    expect(resetToSample()).toEqual(sample());
    expect(isEdited(resetToSample())).toBe(false);
  });
});

describe('isEdited', () => {
  it('is false after create and reset', () => {
    expect(isEdited(createCrewData())).toBe(false);
    expect(isEdited(resetToSample())).toBe(false);
  });

  it('is true after any single change', () => {
    const base = sample();
    const changes = [
      setTaskName(base, 0, 'Renamed'),
      setAgentName(base, 0, 'Renamed'),
      setHour(base, 0, 0, base.hours[0][0] + 1),
      setHour(base, 2, 8, ''),
      addTask(base),
      removeTask(base, 0),
      setAgentCount(base, 2),
      setAgentCount(base, 4),
    ];
    for (const crew of changes) expect(isEdited(crew)).toBe(true);
  });

  it('is false again when a change is undone', () => {
    const back = setTaskName(setTaskName(sample(), 0, 'Renamed'), 0, TASKS[0]);
    expect(isEdited(back)).toBe(false);
  });
});

describe('addTask, removeTask, setAgentCount', () => {
  const shapeOk = (crew) => {
    expect(crew.hours).toHaveLength(crew.agents.length);
    for (const row of crew.hours) expect(row).toHaveLength(crew.tasks.length);
  };
  const lower = (names) => names.map((n) => n.trim().toLowerCase());

  it('addTask adds one column with a unique default name and DEFAULT_HOUR', () => {
    const next = addTask(sample());
    shapeOk(next);
    expect(next.tasks).toHaveLength(TASKS.length + 1);
    for (const row of next.hours) expect(row[row.length - 1]).toBe(DEFAULT_HOUR);
    expect(new Set(lower(next.tasks)).size).toBe(next.tasks.length);
  });

  it('addTask avoids names already used, including by case and spacing', () => {
    let crew = setTaskName(sample(), 0, 'TASK 1');
    crew = setTaskName(crew, 1, ' task 2 ');
    const next = addTask(crew);
    expect(new Set(lower(next.tasks)).size).toBe(next.tasks.length);
    expect(validateCrewData(next).fieldMessages.taskNames.at(-1)).toBeNull();
  });

  it('addTask repeatedly up to 12 keeps unique names, then does nothing', () => {
    let crew = withTaskCount(12);
    shapeOk(crew);
    expect(new Set(lower(crew.tasks)).size).toBe(12);
    const again = addTask(crew);
    expect(again).toEqual(crew);
    expect(again).not.toBe(crew);
  });

  it('removeTask removes the column and the name', () => {
    const next = removeTask(sample(), 1);
    shapeOk(next);
    expect(next.tasks).toEqual(TASKS.filter((_, i) => i !== 1));
    expect(next.hours[0]).toEqual(COSTS_PER_AGENT[0].filter((_, i) => i !== 1));
  });

  it('removeTask does nothing at 2 tasks or for a bad index', () => {
    const two = withTaskCount(2);
    expect(removeTask(two, 0)).toEqual({ ...two, repo: null });
    const s = sample();
    for (const bad of [-1, 9, 1.5, NaN]) expect(removeTask(s, bad)).toEqual({ ...s, repo: null });
  });

  it('setAgentCount gives right row counts and unique names', () => {
    for (const n of [2, 3, 4]) {
      const next = setAgentCount(sample(), n);
      shapeOk(next);
      expect(next.agents).toHaveLength(n);
      expect(next.hours).toHaveLength(n);
      expect(new Set(lower(next.agents)).size).toBe(n);
    }
  });

  it('setAgentCount growth uses DEFAULT_HOUR rows and keeps existing rows', () => {
    const next = setAgentCount(sample(), 4);
    expect(next.hours.slice(0, 3)).toEqual(COSTS_PER_AGENT);
    expect(next.hours[3].every((h) => h === DEFAULT_HOUR)).toBe(true);
    expect(next.hours[3]).toHaveLength(TASKS.length);
  });

  it('setAgentCount new agent name avoids a renamed agent clash', () => {
    const crew = setAgentName(sample(), 0, 'echo');
    const next = setAgentCount(crew, 4);
    expect(new Set(lower(next.agents)).size).toBe(4);
  });

  it('setAgentCount shrinks from the end and clamps', () => {
    const two = setAgentCount(sample(), 2);
    expect(two.agents).toEqual(AGENTS.slice(0, 2).map((a) => a.name));
    expect(setAgentCount(sample(), 1).agents).toHaveLength(2);
    expect(setAgentCount(sample(), 5).agents).toHaveLength(4);
    expect(setAgentCount(sample(), 2.5)).toEqual({ ...sample(), repo: null });
  });

  it('setAgentCount grows with the right columns after tasks changed', () => {
    const crew = addTask(removeTask(sample(), 0));
    const next = setAgentCount(setAgentCount(crew, 4), 3);
    shapeOk(next);
  });
});

describe('no mutation of the argument', () => {
  it('leaves the input unchanged for every edit', () => {
    const crew = sample();
    const snapshot = JSON.parse(JSON.stringify(crew));
    setTaskName(crew, 0, 'x');
    setAgentName(crew, 0, 'x');
    setHour(crew, 0, 0, 55);
    addTask(crew);
    removeTask(crew, 0);
    setAgentCount(crew, 2);
    setAgentCount(crew, 4);
    isEdited(crew);
    validateCrewData(crew);
    expect(crew).toEqual(snapshot);
  });

  it('returns new arrays, not shared references', () => {
    const crew = sample();
    for (const next of [
      setTaskName(crew, 0, 'x'),
      setAgentName(crew, 0, 'x'),
      setHour(crew, 0, 0, 5),
      addTask(withTaskCount(12)),
      removeTask(withTaskCount(2), 0),
      setAgentCount(crew, 3),
    ]) {
      expect(next.tasks).not.toBe(crew.tasks);
      expect(next.agents).not.toBe(crew.agents);
      expect(next.hours).not.toBe(crew.hours);
      next.hours.forEach((row, i) => expect(row).not.toBe(crew.hours[i]));
    }
  });
});

// ---------- Strengths and Row_Origin (ghostcrew-strengths) ----------
const strengthArb = fc.constantFrom(...STRENGTH_KEYS);
const lockStep = (crew) => {
  expect(crew.strengths).toHaveLength(crew.agents.length);
  expect(crew.origins).toHaveLength(crew.tasks.length);
  expect(crew.hours).toHaveLength(crew.agents.length);
};
describe('Sample strengths and origins', () => {
  it('gives the Sample the default Strengths and manual origins', () => {
    const crew = sample();
    expect(crew.strengths).toEqual(AGENTS.map((a) => DEFAULT_STRENGTHS[a.name]));
    expect(crew.origins).toEqual(TASKS.map(() => ({ kind: 'manual' })));
  });
  it('restores Strengths, hours and manual origins on reset', () => {
    const edited = setStrength(addTask(sample()), 0, 'general');
    expect(resetToSample()).toEqual(sample());
    expect(isEdited(resetToSample())).toBe(false);
    expect(edited.strengths[0]).toBe('general');
  });
});
describe('setStrength', () => {
  // Feature: ghostcrew-strengths, Property 7
  it('changes one Strength only, returns a new crew and leaves the argument alone', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 }), strengthArb, (agent, strength) => {
        const crew = sample();
        const before = structuredClone(crew);
        const next = setStrength(crew, agent, strength);
        expect(crew).toEqual(before);
        expect(next).not.toBe(crew);
        expect(next.strengths[agent]).toBe(strength);
        next.strengths.forEach((s, i) => { if (i !== agent) expect(s).toBe(crew.strengths[i]); });
        expect(next.hours).toEqual(crew.hours);
        expect(next.tasks).toEqual(crew.tasks);
        expect(next.agents).toEqual(crew.agents);
        expect(next.origins).toEqual(crew.origins);
      }),
    );
  });
});
describe('agent count and strengths', () => {
  // Feature: ghostcrew-strengths, Property 8
  it('keeps strengths in lock-step with agents, with default Strengths for new agents', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 2, max: 4 }), { minLength: 1, maxLength: 5 }), (counts) => {
        let crew = sample();
        for (const count of counts) {
          const before = crew;
          crew = setAgentCount(crew, count);
          lockStep(crew);
          expect(crew.strengths.slice(0, Math.min(before.agents.length, crew.agents.length)))
            .toEqual(before.strengths.slice(0, Math.min(before.agents.length, crew.agents.length)));
          crew.agents.forEach((name, i) => {
            if (i >= before.agents.length) expect(crew.strengths[i]).toBe(DEFAULT_STRENGTHS[name] ?? 'general');
          });
        }
      }),
    );
  });
  it('gives a fourth agent named Echo the Docs Strength', () => {
    const crew = setAgentCount(sample(), 4);
    expect(crew.agents[3]).toBe('Echo');
    expect(crew.strengths[3]).toBe('docs');
  });
  // Feature: ghostcrew-strengths, Property 9
  it('keeps an agent Strength when the agent is renamed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 }), fc.string({ maxLength: 12 }), (agent, name) => {
        const crew = sample();
        expect(setAgentName(crew, agent, name).strengths).toEqual(crew.strengths);
      }),
    );
  });
});
describe('origins across edits', () => {
  it('gives an added task the manual origin and drops the origin of a removed task', () => {
    const crew = addTask(sample());
    expect(crew.origins[crew.tasks.length - 1]).toEqual({ kind: 'manual' });
    const imported = { ...sample(), origins: sample().origins.map((_, i) => (i === 1 ? { kind: 'imported', area: 'docs' } : { kind: 'manual' })) };
    const next = removeTask(imported, 1);
    expect(next.origins.some((o) => o.kind === 'imported')).toBe(false);
    expect(removeTask(imported, 0).origins[0]).toEqual({ kind: 'imported', area: 'docs' });
  });
  // Feature: ghostcrew-strengths, Property 10 (crew.js functions; the converters join in import-crew.test.js)
  it('keeps origins with tasks and strengths with agents through any edit sequence', () => {
    const edit = fc.oneof(
      fc.constant((c) => addTask(c)),
      fc.nat(11).map((i) => (c) => removeTask(c, i % c.tasks.length)),
      fc.integer({ min: 2, max: 4 }).map((n) => (c) => setAgentCount(c, n)),
      fc.tuple(fc.nat(3), strengthArb).map(([a, s]) => (c) => setStrength(c, a % c.agents.length, s)),
      fc.tuple(fc.nat(3), fc.string({ maxLength: 6 })).map(([a, n]) => (c) => setAgentName(c, a % c.agents.length, n)),
      fc.constant(() => resetToSample()),
    );
    fc.assert(
      fc.property(fc.array(edit, { maxLength: 12 }), (edits) => {
        let crew = sample();
        for (const fn of edits) {
          const prev = crew;
          crew = fn(crew);
          lockStep(crew);
          if (crew.tasks.length === prev.tasks.length + 1) expect(crew.origins.at(-1)).toEqual({ kind: 'manual' });
        }
      }),
    );
  });
});
describe('isEdited and strengths', () => {
  // Feature: ghostcrew-strengths, Property 11
  it('reports edited exactly when a Strength differs from the Sample', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 }), strengthArb, (agent, strength) => {
        const next = setStrength(sample(), agent, strength);
        expect(isEdited(next)).toBe(strength !== sample().strengths[agent]);
      }),
    );
  });
});
