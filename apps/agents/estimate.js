// Estimator: Area from text, starting hours from Area and Strength. Pure functions: no DOM, no
// browser API, no Kit call. Keywords, hour values and Area keys all come from data.js.
import { KEYWORD_TABLE, HOURS_MATCH, HOURS_GENERAL, HOURS_OTHER, HOURS_NO_AREA, STRENGTH_GENERAL } from './data.js';
/** @returns {string[]} lower-cased words, split on runs of non-alphanumeric characters */
export function wordsOf(text) {
  let source = '';
  try {
    source = String(text); // an object with no string form reads as empty text
  } catch {
    source = '';
  }
  return source.toLowerCase().split(/[^a-z0-9]+/i).filter(Boolean);
}
/** @returns {string[]} the words of `text`, then every pair of neighbouring words joined: "front-end" gives ["front", "end", "frontend"] */
export function termsOf(text) {
  const words = wordsOf(text);
  return words.concat(words.slice(1).map((word, i) => words[i] + word));
}
/**
 * The first Area (in KEYWORD_TABLE order) with a keyword equal to a word or a joined neighbour pair
 * of any string. Whole-word only: a keyword inside a longer word never matches.
 * @param {string[]} strings
 * @returns {string | null}
 */
export function areaFor(strings) {
  if (!Array.isArray(strings)) return null;
  const terms = new Set();
  for (const item of strings) {
    if (typeof item === 'string') for (const term of termsOf(item)) terms.add(term);
  }
  const hit = KEYWORD_TABLE.find((row) => row.keywords.some((keyword) => terms.has(keyword)));
  return hit ? hit.area : null;
}
/** @returns {number} one of HOURS_MATCH, HOURS_GENERAL, HOURS_OTHER, HOURS_NO_AREA */
export function hoursFor(area, strength) {
  if (area === null || area === undefined) return HOURS_NO_AREA;
  if (strength === area) return HOURS_MATCH;
  if (strength === STRENGTH_GENERAL) return HOURS_GENERAL;
  return HOURS_OTHER;
}
/**
 * @param {(string|null)[]} areas one per task
 * @param {string[]} strengths one per agent
 * @returns {number[][]} hours[a][t]
 */
export function hoursMatrix(areas, strengths) {
  if (!Array.isArray(areas) || !Array.isArray(strengths)) return [];
  return strengths.map((strength) => areas.map((area) => hoursFor(area, strength)));
}
