// Tests for import-crew.js (converters and re-estimate). No DOM, no Kit except the EF1 check.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { issuesToCrewData, kiroTasksToCrewData, reestimateHours } from './import-crew.js';
import { createCrewData, validateCrewData, setStrength, setHour } from './crew.js';
import { hoursFor } from './estimate.js';
import { AREA_KEYS, STRENGTH_KEYS, HOURS_NO_AREA } from './data.js';
const sample = () => createCrewData();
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
          for (const cell of row) expect(cell).toBe(HOURS_NO_AREA);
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
    expect(out.hours).toEqual([[HOURS_NO_AREA, HOURS_NO_AREA], [HOURS_NO_AREA, HOURS_NO_AREA]]);
  });
});

// ---------- Areas, origins and re-estimate (ghostcrew-strengths) ----------
const strengthArb = fc.constantFrom(...STRENGTH_KEYS);
const areaArb = fc.option(fc.constantFrom(...AREA_KEYS), { nil: null });
const labelArb = fc.constantFrom('ui', 'api', 'ci', 'docs', 'test', 'bug', 'good first issue', 'front-end', 'back end');
const issueListArb = fc
  .uniqueArray(fc.integer({ min: 100, max: 999 }), { minLength: 2, maxLength: 12 })
  .chain((numbers) =>
    fc.array(fc.array(labelArb, { maxLength: 3 }), { minLength: numbers.length, maxLength: numbers.length })
      .map((labels) => numbers.map((number, i) => ({ number, title: `Issue ${number}`, labels: labels[i] }))),
  );
const withOrigins = (crew, specs) => ({
  ...crew,
  origins: specs.map((spec) => (spec === 'manual' ? { kind: 'manual' } : { kind: 'imported', area: spec })),
});
describe('issuesToCrewData areas and origins', () => {
  it('gives each issue the Area of its labels and estimates hours from the Strengths', () => {
    const issues = [
      { number: 1, title: 'Button', labels: ['ui'] },
      { number: 2, title: 'Endpoint', labels: ['bug', 'api'] },
      { number: 3, title: 'Other', labels: ['good first issue'] },
    ];
    const crew = sample();
    const out = issuesToCrewData(issues, crew);
    expect(out.origins).toEqual([
      { kind: 'imported', area: 'frontend' },
      { kind: 'imported', area: 'backend' },
      { kind: 'imported', area: null },
    ]);
    expect(out.strengths).toEqual(crew.strengths);
    expect(out.hours[0]).toEqual([hoursFor('frontend', 'frontend'), hoursFor('backend', 'frontend'), hoursFor(null, 'frontend')]);
    expect(out.hours[1]).toEqual([hoursFor('frontend', 'backend'), hoursFor('backend', 'backend'), hoursFor(null, 'backend')]);
  });
  it('reads a missing labels field as no labels', () => {
    const out = issuesToCrewData([{ number: 1, title: 'a' }, { number: 2, title: 'b' }], sample());
    expect(out.origins).toEqual([{ kind: 'imported', area: null }, { kind: 'imported', area: null }]);
  });
  // Feature: ghostcrew-strengths, Property 19 (GitHub side)
  it('builds a consistent valid crew from any issues, keeping agents and Strengths, without mutating', () => {
    fc.assert(
      fc.property(issueListArb, fc.array(strengthArb, { minLength: 2, maxLength: 4 }), (issues, strengths) => {
        const crew = { ...sample(), agents: strengths.map((_, i) => `A${i + 1}`), strengths, hours: strengths.map(() => [1, 1]) };
        const issuesBefore = structuredClone(issues);
        const crewBefore = structuredClone(crew);
        const out = issuesToCrewData(issues, crew);
        expect(out.agents).toEqual(crew.agents);
        expect(out.strengths).toEqual(crew.strengths);
        expect(out.tasks).toHaveLength(issues.length);
        expect(out.origins).toHaveLength(issues.length);
        expect(out.hours).toHaveLength(strengths.length);
        out.origins.forEach((origin, t) => {
          expect(origin.kind).toBe('imported');
          out.strengths.forEach((strength, a) => expect(out.hours[a][t]).toBe(hoursFor(origin.area, strength)));
        });
        expect(validateCrewData(out).valid).toBe(true);
        expect(issues).toEqual(issuesBefore);
        expect(crew).toEqual(crewBefore);
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 10 (converter side)
  it('keeps strengths with agents and origins with tasks', () => {
    fc.assert(
      fc.property(issueListArb, (issues) => {
        const out = issuesToCrewData(issues, sample());
        expect(out.origins).toHaveLength(out.tasks.length);
        expect(out.strengths).toHaveLength(out.agents.length);
      }),
    );
  });
});
describe('reestimateHours', () => {
  const mixedArb = fc
    .record({
      strengths: fc.array(strengthArb, { minLength: 2, maxLength: 4 }),
      specs: fc.array(fc.oneof(fc.constant('manual'), areaArb), { minLength: 2, maxLength: 12 }),
      junk: fc.constantFrom(7, 'abc', '', 99),
    })
    .map(({ strengths, specs, junk }) => {
      const tasks = specs.map((_, t) => `T${t + 1}`);
      const agents = strengths.map((_, a) => `A${a + 1}`);
      const hours = agents.map((_, a) => tasks.map((__, t) => ((a + t) % 2 === 0 ? junk : 4)));
      return withOrigins({ tasks, agents, hours, strengths }, specs);
    });
  it('overwrites an imported row, including a typed or invalid value, and leaves a manual row alone', () => {
    const crew = withOrigins(setHour(setHour(sample(), 0, 0, 'abc'), 1, 1, 8.5), ['docs', 'manual', 'manual', 'manual', 'manual', 'manual', 'manual', 'manual', 'manual']);
    const out = reestimateHours(crew);
    out.strengths.forEach((s, a) => expect(out.hours[a][0]).toBe(hoursFor('docs', s)));
    expect(out.hours[1][1]).toBe(8.5);
    expect(out.tasks).toEqual(crew.tasks);
    expect(out.origins).toEqual(crew.origins);
  });
  it('follows a Strength change', () => {
    const imported = issuesToCrewData([{ number: 1, title: 'a', labels: ['ui'] }, { number: 2, title: 'b', labels: ['api'] }], sample());
    const changed = reestimateHours(setStrength(imported, 1, 'frontend'));
    expect(changed.hours[1][0]).toBe(hoursFor('frontend', 'frontend'));
    expect(changed.strengths[1]).toBe('frontend');
  });
  // Feature: ghostcrew-strengths, Property 23
  it('sets every imported cell from its stored Area and changes nothing else', () => {
    fc.assert(
      fc.property(mixedArb, (crew) => {
        const before = structuredClone(crew);
        const out = reestimateHours(crew);
        expect(crew).toEqual(before);
        expect(out.tasks).toEqual(crew.tasks);
        expect(out.agents).toEqual(crew.agents);
        expect(out.strengths).toEqual(crew.strengths);
        expect(out.origins).toEqual(crew.origins);
        crew.origins.forEach((origin, t) => {
          crew.strengths.forEach((strength, a) => {
            if (origin.kind === 'imported') expect(out.hours[a][t]).toBe(hoursFor(origin.area, strength));
            else expect(out.hours[a][t]).toBe(crew.hours[a][t]);
          });
        });
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 24
  it('gives the same crew when applied twice as when applied once', () => {
    fc.assert(
      fc.property(mixedArb, (crew) => {
        const once = reestimateHours(crew);
        expect(reestimateHours(once)).toEqual(once);
      }),
    );
  });
});

// ---------- Kiro tasks (ghostcrew-strengths) ----------
const kiroTaskArb = fc
  .uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 2, maxLength: 12 })
  .chain((numbers) =>
    fc.array(fc.constantFrom('Build the UI', 'Add API route', 'Write docs', 'Fix flaky test', 'Plan the work', 'front-end form'), { minLength: numbers.length, maxLength: numbers.length })
      .map((titles) => numbers.map((n, i) => ({ number: `${n}.`, title: titles[i], name: `${n}. ${titles[i]}` }))),
  );
describe('kiroTasksToCrewData', () => {
  it('names each task with the Kiro name and takes the Area from the title', () => {
    const tasks = [
      { number: '1.', title: 'Build the UI form', name: '1. Build the UI form' },
      { number: '2.1', title: 'Add API route', name: '2.1 Add API route' },
      { number: '3.', title: 'Plan the work', name: '3. Plan the work' },
    ];
    const out = kiroTasksToCrewData(tasks, sample());
    expect(out.tasks).toEqual(['1. Build the UI form', '2.1 Add API route', '3. Plan the work']);
    expect(out.origins).toEqual([
      { kind: 'imported', area: 'frontend' }, // "UI" comes before "Build" in table order
      { kind: 'imported', area: 'backend' },
      { kind: 'imported', area: null },
    ]);
    expect(out.hours[0][1]).toBe(hoursFor('backend', 'frontend'));
  });
  it('matches a hyphenated title like "front-end form" to frontend', () => {
    const out = kiroTasksToCrewData([{ number: '1.', title: 'Fix front-end form', name: '1. Fix front-end form' }, { number: '2.', title: 'x', name: '2. x' }], sample());
    expect(out.origins[0]).toEqual({ kind: 'imported', area: 'frontend' });
  });
  // Feature: ghostcrew-strengths, Property 19 (Kiro side)
  it('builds a consistent valid crew from any Kiro tasks, keeping agents and Strengths, without mutating', () => {
    fc.assert(
      fc.property(kiroTaskArb, fc.array(strengthArb, { minLength: 2, maxLength: 4 }), (tasks, strengths) => {
        const crew = { ...sample(), agents: strengths.map((_, i) => `A${i + 1}`), strengths, hours: strengths.map(() => [1, 1]) };
        const tasksBefore = structuredClone(tasks);
        const crewBefore = structuredClone(crew);
        const out = kiroTasksToCrewData(tasks, crew);
        expect(out.tasks).toEqual(tasks.map((t) => t.name));
        expect(out.agents).toEqual(crew.agents);
        expect(out.strengths).toEqual(crew.strengths);
        out.origins.forEach((origin, t) => {
          expect(origin.kind).toBe('imported');
          out.strengths.forEach((strength, a) => expect(out.hours[a][t]).toBe(hoursFor(origin.area, strength)));
        });
        expect(validateCrewData(out).valid).toBe(true);
        expect(tasks).toEqual(tasksBefore);
        expect(crew).toEqual(crewBefore);
      }),
    );
  });
  // Feature: ghostcrew-strengths, Property 10 (both converters)
  it('keeps origins with tasks and strengths with agents', () => {
    fc.assert(
      fc.property(kiroTaskArb, (tasks) => {
        const out = kiroTasksToCrewData(tasks, sample());
        expect(out.origins).toHaveLength(out.tasks.length);
        expect(out.strengths).toHaveLength(out.agents.length);
        expect(out.hours).toHaveLength(out.agents.length);
      }),
    );
  });
});
