import { describe, it, expect, beforeAll } from 'vitest';
import { kit, ui, loadKit, buildState } from './state.js';
import { createCrewData } from './crew.js';
import { ghostLabel } from './ghosts.js';
import { naiveSplit, roundRobin, compareSlowest, totalCost } from '../../kit/fair.js';

describe('agents state on the Sample', () => {
  beforeAll(async () => {
    expect(await loadKit()).toBeNull();
    ui.crew = createCrewData();
  });

  it('R10.10 buildState() cost and compare equal direct Kit calls', () => {
    const { tasks, agents, hours } = createCrewData();
    const naive = naiveSplit(tasks, agents.length);
    const fair = roundRobin(tasks, hours);

    const result = buildState();
    expect(result.ok).toBe(true);
    expect(kit.totalCost).toBe(totalCost);
    expect(result.value.cost.naive.total).toBe(totalCost(tasks, hours, naive).total);
    expect(result.value.cost.fair.total).toBe(totalCost(tasks, hours, fair).total);
    expect(result.value.compare).toEqual(compareSlowest(tasks, hours, naive, fair));
  });

  it('R5.5 the 4th agent has a ghost label', () => {
    expect(ghostLabel(3)).toBeTruthy();
  });
});
