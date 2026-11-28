// One-off writer for data/sets.json. Run: node bench/tools/write-sets.js
import { writeFileSync } from 'node:fs';
import { TASKS } from '../../apps/agents/data.js';
import { SEED, makeSets } from '../seed.js';

const out = { seed: SEED, tasks: TASKS, sets: makeSets() };
writeFileSync(new URL('../data/sets.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
