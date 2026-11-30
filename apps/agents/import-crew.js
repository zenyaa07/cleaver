// Import converters and re-estimate. Pure functions: no DOM, no browser API. Each one returns a new
// CrewData and leaves its arguments alone. Areas and hours come from the Estimator, never computed here.
import { STRENGTH_GENERAL } from './data.js';
import { areaFor, hoursFor, hoursMatrix } from './estimate.js';
import { copyCrew, issueTaskName } from './crew.js';
// One imported task per name; the agents and Strengths of `crew` are kept.
function importedCrew(crew, names, areas) {
  const strengths = crew.strengths ? crew.strengths.slice() : crew.agents.map(() => STRENGTH_GENERAL);
  return {
    tasks: names,
    agents: crew.agents.slice(),
    hours: hoursMatrix(areas, strengths),
    strengths,
    origins: areas.map((area) => ({ kind: 'imported', area })),
  };
}
/**
 * One task per issue, named "#<number> <title>" (cut to 40), with the Area taken from its labels.
 * @param {{ number: number, title: string, labels?: string[] }[]} issues
 * @param {import('./crew.js').CrewData} crew only agents and strengths are read
 */
export function issuesToCrewData(issues, crew) {
  const areas = issues.map((issue) => areaFor(Array.isArray(issue.labels) ? issue.labels : []));
  return importedCrew(crew, issues.map(issueTaskName), areas);
}
/**
 * One task per Kiro task, named with its Kiro name, with the Area taken from its title.
 * @param {{ number: string, title: string, name: string }[]} kiroTasks
 * @param {import('./crew.js').CrewData} crew only agents and strengths are read
 */
export function kiroTasksToCrewData(kiroTasks, crew) {
  const areas = kiroTasks.map((task) => areaFor([task.title]));
  return importedCrew(crew, kiroTasks.map((task) => task.name), areas);
}
/** Overwrites the hours of every imported row from its stored Area and the current Strengths. Manual rows are untouched. */
export function reestimateHours(crew) {
  const next = copyCrew(crew);
  next.origins.forEach((origin, t) => {
    if (origin.kind !== 'imported') return;
    next.strengths.forEach((strength, a) => {
      next.hours[a][t] = hoursFor(origin.area, strength);
    });
  });
  return next;
}
