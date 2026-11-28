// CLI entry. Usage: node bench/run.js [--pilot]
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createStore } from './store.js';
import { parseEnv } from './env.js';
import { createGroqClient } from './llm.js';
import { createPacer, withPacing } from './pacer.js';
import { estimatePromptTokens } from './prompts.js';
import { runBench, PILOT_SETS } from './runner.js';
import { rerunCapped, RERUN_MAX_TOKENS } from './rerun.js';
import { renderReport } from './report.js';
import { ApiError } from './errors.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const store = createStore(root);
const data = store.loadSets();
const pilot = process.argv.includes('--pilot');
const rerun = process.argv.includes('--rerun-capped');
const setIds = pilot ? PILOT_SETS : data.sets.map((s) => s.id);
const apiKey = process.env.GROQ_API_KEY || parseEnv(store.readText(join(root, '..', '.env'))).GROQ_API_KEY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chat = null;
if (apiKey) {
  const pacer = createPacer({ now: Date.now, sleep });
  chat = withPacing(createGroqClient({ apiKey, sleep, maxTokens: rerun ? RERUN_MAX_TOKENS : undefined }).chat, pacer, estimatePromptTokens);
}
const results = store.loadResults();
try {
  const deps = { data, setIds, results, chat, now: Date.now, save: store.saveResults, log: console.log,
    writeLog: store.appendLog, readLog: store.readLog };
  if (rerun && !chat) throw new ApiError('no_key', 'GROQ_API_KEY is not set');
  await (rerun ? rerunCapped(deps) : runBench(deps));
} catch (err) {
  console.error(err instanceof ApiError ? `API error: ${err.message}` : err);
  process.exitCode = 1;
} finally {
  store.writeReport(renderReport(store.loadResults(), { setCount: data.sets.length }));
}
