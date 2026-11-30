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
  issuesToCrewData,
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
    expect(removeTask(two, 0)).toEqual(two);
    const s = sample();
    for (const bad of [-1, 9, 1.5, NaN]) expect(removeTask(s, bad)).toEqual(s);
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
    expect(setAgentCount(sample(), 2.5)).toEqual(sample());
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

describe('issuesToCrewData', () => {
  // Same-width numbers keep the "#<number>" prefix distinct after whitespace is squashed.
  const issuesArb = fc
    .uniqueArray(fc.integer({ min: 10000, max: 99999 }), { minLength: 2, maxLength: 12 })
    .chain((numbers) =>
      fc
        .array(fc.string({ unit: 'binary', maxLength: 80 }), {
          minLength: numbers.length,
          maxLength: numbers.length,
        })
        .map((titles) => numbers.map((number, i) => ({ number, title: titles[i] }))),
    );
  const crewArb = fc
    .tuple(
      fc.array(
        fc.string({ minLength: 1, maxLength: 12 }).filter((s) => s.trim() !== ''),
        { minLength: 2, maxLength: 4 },
      ),
      fc.integer({ min: 2, max: 12 }),
    )
    .map(([agents, taskCount]) => ({
      tasks: Array.from({ length: taskCount }, (_, i) => `T${i + 1}`),
      agents,
      hours: agents.map(() => Array(taskCount).fill(3)),
    }));

  // Feature: ghostcrew-import-share, Property 5
  // **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 16.5**
  it('is a total, shape-preserving, valid transform', () => {
    fc.assert(
      fc.property(issuesArb, crewArb, (issues, crew) => {
        const issuesBefore = JSON.parse(JSON.stringify(issues));
        const crewBefore = JSON.parse(JSON.stringify(crew));
        const out = issuesToCrewData(issues, crew);

        expect(out.tasks).toHaveLength(issues.length);
        for (const name of out.tasks) expect(name.length).toBeLessThanOrEqual(40);
        expect(out.agents).toEqual(crew.agents);
        expect(out.hours).toHaveLength(crew.agents.length);
        for (const row of out.hours) {
          expect(row).toHaveLength(issues.length);
          for (const cell of row) expect(cell).toBe(DEFAULT_HOUR);
        }
        expect(validateCrewData(out).valid).toBe(true);
        expect(issues).toEqual(issuesBefore);
        expect(crew).toEqual(crewBefore);
      }),
      { numRuns: 100 },
    );
  });

  const two = (title) => [
    { number: 1, title },
    { number: 2, title: 'Other' },
  ];

  it('keeps a name of exactly 40 characters whole', () => {
    const title = 'x'.repeat(37); // "#1 " + 37 = 40
    const out = issuesToCrewData(two(title), sample());
    expect(out.tasks[0]).toBe(`#1 ${title}`);
    expect(out.tasks[0]).toHaveLength(40);
  });

  it('cuts a 41-character name to 40', () => {
    const title = 'x'.repeat(38); // "#1 " + 38 = 41
    const out = issuesToCrewData(two(title), sample());
    expect(out.tasks[0]).toBe(`#1 ${'x'.repeat(37)}`);
    expect(out.tasks[0]).toHaveLength(40);
  });

  it('keeps a non-default agent list', () => {
    const crew = { tasks: ['a', 'b'], agents: ['Ann', 'Bo'], hours: [[1, 1], [1, 1]] };
    const out = issuesToCrewData(two('Fix'), crew);
    expect(out.agents).toEqual(['Ann', 'Bo']);
    expect(out.hours).toEqual([[DEFAULT_HOUR, DEFAULT_HOUR], [DEFAULT_HOUR, DEFAULT_HOUR]]);
  });
});
