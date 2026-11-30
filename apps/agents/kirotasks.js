// Kiro_Parser: reads task lines from pasted Kiro tasks.md text. Pure: no DOM, no browser API, no eval.
// One regex and string methods only. Never throws; any input gives an array.
import { TASK_MAX, KIRO_NAME_MAX } from './data.js';
// "- [ ] 1. Title", "  - [x]* 3.1 Title": indent, checkbox, optional "*", number (digit groups joined by "."), title.
const TASK_LINE = /^\s*-\s*\[([ xX])\]\s*\*?\s*((?:\d+\.)*\d+\.?)\s+(.+)$/;
// "<number> <title>" cut to KIRO_NAME_MAX UTF-16 units, never ending on half a surrogate pair.
function taskName(number, title) {
  let name = `${number} ${title}`.slice(0, KIRO_NAME_MAX);
  if (/[\uD800-\uDBFF]$/.test(name)) name = name.slice(0, -1);
  return name.trimEnd();
}
/**
 * @param {string} text
 * @param {{ onlyUnfinished?: boolean }} options
 * @returns {{ number: string, title: string, name: string, checked: boolean }[]} at most TASK_MAX, in text order
 */
export function parseKiroTasks(text, options = {}) {
  try {
    if (typeof text !== 'string') return [];
    const onlyUnfinished = Boolean(options && options.onlyUnfinished);
    const tasks = [];
    for (const line of text.split(/\r?\n/)) {
      const match = TASK_LINE.exec(line);
      if (!match) continue;
      const title = match[3].trim();
      if (title === '') continue;
      const checked = /x/i.test(match[1]);
      if (onlyUnfinished && checked) continue;
      tasks.push({ number: match[2], title, name: taskName(match[2], title), checked });
      if (tasks.length >= TASK_MAX) break;
    }
    return tasks;
  } catch {
    return [];
  }
}
