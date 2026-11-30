import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { roundRobin } from '../../kit/fair.js';
import { agentLabel, hasLabelCollision, buildActions } from './assign.js';

const RUNS = { numRuns: 100 };
const hours = fc.integer({ min: 0, max: 198 }).map((n) => n / 2);

// Unique agent names so labels are stable; names are distinct letters-only words.
const agentNames = (count) => Array.from({ length: count }, (_, i) => `Agent ${String.fromCharCode(65 + i)}`);

const agentLabelArb = fc.stringMatching(/^[a-z]{1,6}$/).map((s) => `agent:${s}`);
const otherLabelArb = fc.stringMatching(/^[a-z]{1,6}$/).map((s) => `bug-${s}`);
const labelsArb = fc.array(fc.oneof(agentLabelArb, otherLabelArb), { maxLength: 5 });

// A crew with 2-12 tasks, 2-4 agents; each row manual or imported (numbered, with labels).
// `unique` false lets task names repeat.
const crewArb = (unique) =>
  fc
    .record({ taskCount: fc.integer({ min: 2, max: 12 }), agentCount: fc.integer({ min: 2, max: 4 }) })
    .chain(({ taskCount, agentCount }) =>
      fc.record({
        names: fc.array(fc.constantFrom('fix', 'add', 'drop'), { minLength: taskCount, maxLength: taskCount }),
        hours: fc.array(fc.array(hours, { minLength: taskCount, maxLength: taskCount }), {
          minLength: agentCount,
          maxLength: agentCount,
        }),
        imported: fc.array(fc.boolean(), { minLength: taskCount, maxLength: taskCount }),
        labels: fc.array(labelsArb, { minLength: taskCount, maxLength: taskCount }),
        agentCount: fc.constant(agentCount),
      }),
    )
    .map(({ names, hours: costs, imported, labels, agentCount }) => ({
      tasks: names.map((n, i) => (unique ? `${n}-${i}` : n)),
      agents: agentNames(agentCount),
      hours: costs,
      origins: imported.map((isImported, i) =>
        isImported ? { kind: 'imported', area: null, number: 100 + i, labels: labels[i] } : { kind: 'manual' },
      ),
    }));

const expectedNormalised = (name) => `agent:${name.trim().toLowerCase().replace(/\s+/g, '-')}`;

describe('assign', () => {
  it('Property 6: actions exist exactly for imported issues, labelled with the assigned agent', () => {
    // Feature: ghostcrew-github-assign, Property 6
    // **Validates: Requirements 2.1, 2.2, 2.4**
    fc.assert(
      fc.property(crewArb(true), (crew) => {
        const bundles = roundRobin(crew.tasks, crew.hours);
        const actions = buildActions(crew, bundles);
        const importedRows = crew.origins.map((o, i) => (o.kind === 'imported' ? i : -1)).filter((i) => i >= 0);
        expect(actions.map((a) => a.number)).toEqual(importedRows.map((i) => crew.origins[i].number));
        actions.forEach((action, k) => {
          const task = crew.tasks[importedRows[k]];
          const owner = bundles.findIndex((bundle) => bundle.includes(task));
          expect(action.label).toBe(agentLabel(crew.agents[owner]));
        });
      }),
      RUNS,
    );
  });

  it('Property 6 (duplicate task names): each agent receives as many labelled rows as its bundle holds for that name', () => {
    // Feature: ghostcrew-github-assign, Property 6
    // **Validates: Requirements 2.1, 2.2**
    fc.assert(
      fc.property(crewArb(false), (crew) => {
        crew.origins = crew.origins.map((o, i) => ({ kind: 'imported', area: null, number: 100 + i, labels: [] }));
        const bundles = roundRobin(crew.tasks, crew.hours);
        const actions = buildActions(crew, bundles);
        expect(actions).toHaveLength(crew.tasks.length);
        const perAgent = crew.agents.map((name) => actions.filter((a) => a.label === agentLabel(name)).length);
        expect(perAgent).toEqual(bundles.map((bundle) => bundle.length));
        for (const name of new Set(crew.tasks)) {
          const rows = crew.tasks.map((t, i) => (t === name ? i : -1)).filter((i) => i >= 0);
          const got = rows.map((i) => actions[i].label).sort();
          const want = bundles
            .flatMap((bundle, a) => bundle.filter((t) => t === name).map(() => agentLabel(crew.agents[a])))
            .sort();
          expect(got).toEqual(want);
        }
      }),
      RUNS,
    );
  });

  it('Property 7: Agent_Label formatting', () => {
    // Feature: ghostcrew-github-assign, Property 7
    // **Validates: Requirements 2.3**
    const name = fc.stringMatching(/^[A-Za-z0-9 \t]{1,20}$/);
    fc.assert(
      fc.property(name, (n) => {
        expect(agentLabel(n)).toBe(expectedNormalised(n));
      }),
      RUNS,
    );
  });

  it('Property 8: removeLabels holds exactly the stale agent labels', () => {
    // Feature: ghostcrew-github-assign, Property 8
    // **Validates: Requirements 2.5, 2.6**
    fc.assert(
      fc.property(labelsArb, fc.integer({ min: 0, max: 2 }), (labels, owner) => {
        const agents = agentNames(3);
        const crew = { tasks: ['only'], agents, origins: [{ kind: 'imported', area: null, number: 7, labels }] };
        const bundles = agents.map((_, i) => (i === owner ? ['only'] : []));
        const [action] = buildActions(crew, bundles);
        expect(action.label).toBe(agentLabel(agents[owner]));
        expect(action.removeLabels).toEqual(labels.filter((l) => l.startsWith('agent:') && l !== action.label));
      }),
      RUNS,
    );
  });

  it('Property 9: buildActions is deterministic', () => {
    // Feature: ghostcrew-github-assign, Property 9
    // **Validates: Requirements 2.9**
    fc.assert(
      fc.property(crewArb(false), (crew) => {
        const bundles = roundRobin(crew.tasks, crew.hours);
        const crewBefore = JSON.stringify(crew);
        const bundlesBefore = JSON.stringify(bundles);
        expect(buildActions(crew, bundles)).toEqual(buildActions(crew, bundles));
        expect(JSON.stringify(crew)).toBe(crewBefore);
        expect(JSON.stringify(bundles)).toBe(bundlesBefore);
      }),
      RUNS,
    );
  });

  it('Property 10: label collision detection is exact', () => {
    // Feature: ghostcrew-github-assign, Property 10
    // **Validates: Requirements 3.2, 3.3**
    const name = fc.stringMatching(/^[A-Za-z \-]{1,5}$/).filter((s) => s.trim() !== '');
    fc.assert(
      fc.property(fc.array(name, { maxLength: 6 }), (agents) => {
        const labels = agents.map(agentLabel);
        let expected = false;
        for (let i = 0; i < labels.length; i += 1) {
          for (let j = i + 1; j < labels.length; j += 1) if (labels[i] === labels[j]) expected = true;
        }
        expect(hasLabelCollision(agents)).toBe(expected);
      }),
      RUNS,
    );
  });

  describe('examples', () => {
    it('formats "Mo Li" as agent:mo-li', () => {
      expect(agentLabel('Mo Li')).toBe('agent:mo-li');
    });

    it('detects "Pixel" and "pixel" as a collision', () => {
      expect(hasLabelCollision(['Pixel', 'pixel'])).toBe(true);
    });

    it('detects "Mo Li" and "mo-li" as a collision', () => {
      expect(hasLabelCollision(['Mo Li', 'mo-li'])).toBe(true);
    });

    it('reports no collision for distinct names', () => {
      expect(hasLabelCollision(['Pixel', 'Mo Li'])).toBe(false);
    });

    const agents = ['Pixel', 'Mo Li'];
    const bundles = [['a'], ['b']];

    it('gives no Action for a manual row', () => {
      const crew = { tasks: ['a', 'b'], agents, origins: [{ kind: 'manual' }, { kind: 'imported', area: null, number: 2, labels: [] }] };
      expect(buildActions(crew, bundles)).toEqual([{ number: 2, label: 'agent:mo-li', removeLabels: [] }]);
    });

    it('lists only a differing agent label for removal', () => {
      const crew = {
        tasks: ['a', 'b'],
        agents,
        origins: [
          { kind: 'imported', area: null, number: 1, labels: ['bug', 'agent:mo-li'] },
          { kind: 'imported', area: null, number: 2, labels: ['agent:mo-li'] },
        ],
      };
      expect(buildActions(crew, bundles)).toEqual([
        { number: 1, label: 'agent:pixel', removeLabels: ['agent:mo-li'] },
        { number: 2, label: 'agent:mo-li', removeLabels: [] },
      ]);
    });
  });
});
