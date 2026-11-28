// Files on disk: sets, env file, results, logs, report. The only module that touches the file system.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ensure = (file) => mkdirSync(dirname(file), { recursive: true });

export function createStore(root) {
  const paths = {
    sets: join(root, 'data', 'sets.json'),
    results: join(root, 'results', 'results.json'),
    report: join(root, 'results', 'report.md'),
    logs: join(root, 'logs'),
  };
  return {
    paths,
    loadSets: () => JSON.parse(readFileSync(paths.sets, 'utf8')),
    readText: (file) => (existsSync(file) ? readFileSync(file, 'utf8') : ''),
    loadResults() {
      if (!existsSync(paths.results)) return { meta: {}, runs: {}, aborted: [], replaced: [] };
      const r = JSON.parse(readFileSync(paths.results, 'utf8'));
      return { meta: r.meta ?? {}, runs: r.runs ?? {}, aborted: r.aborted ?? [], replaced: r.replaced ?? [] };
    },
    saveResults(results) {
      ensure(paths.results);
      const tmp = `${paths.results}.tmp`;
      writeFileSync(tmp, JSON.stringify(results, null, 1));
      renameSync(tmp, paths.results);
    },
    writeReport(text) {
      ensure(paths.report);
      writeFileSync(paths.report, text);
    },
    readLog(name) {
      const file = join(paths.logs, `${name}.jsonl`);
      if (!existsSync(file)) return [];
      return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    },
    appendLog(name, entry) {
      const file = join(paths.logs, `${name}.jsonl`);
      ensure(file);
      appendFileSync(file, JSON.stringify(entry) + '\n');
    },
  };
}
