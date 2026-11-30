// Issue_Loader: fetches open GitHub issues through an injected fetch function.
// Data in, data out. No DOM, no global fetch, never throws.

import { TASK_MAX, TASK_MIN, LABEL_MAX, LABEL_LENGTH_MAX } from './data.js';

const SLUG_PATTERN = /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/;

/** @returns {{ owner: string, repo: string } | null} */
export function parseRepoSlug(text) {
  if (typeof text !== 'string') return null;
  const match = SLUG_PATTERN.exec(text.trim());
  return match ? { owner: match[1], repo: match[2] } : null;
}

// Label names only: trimmed, cut to LABEL_LENGTH_MAX, invalid or empty ones dropped, at most LABEL_MAX kept in order.
function labelsOf(rawLabels) {
  if (!Array.isArray(rawLabels)) return [];
  return rawLabels
    .map((label) => (label && typeof label.name === 'string' ? label.name.trim().slice(0, LABEL_LENGTH_MAX) : ''))
    .filter((name) => name.length > 0)
    .slice(0, LABEL_MAX);
}
function fail(reason) {
  return { ok: false, reason };
}

function reasonForStatus(status) {
  if (status === 404) return 'not_found';
  if (status === 403 || status === 429) return 'rate_limit';
  return 'network';
}

/**
 * @param {string} repoSlug raw text from the repo input
 * @param {typeof fetch} fetchFn injected fetch
 * @returns {Promise<{ ok: true, issues: { number: number, title: string, labels: string[] }[] } | { ok: false, reason: string }>}
 */
export async function fetchOpenIssues(repoSlug, fetchFn) {
  try {
    const slug = parseRepoSlug(repoSlug);
    if (!slug) return fail('invalid');

    const url = `https://api.github.com/repos/${slug.owner}/${slug.repo}/issues?state=open&per_page=30`;
    const response = await fetchFn(url);
    if (!response || !response.ok) return fail(reasonForStatus(response && response.status));

    const body = await response.json();
    if (!Array.isArray(body)) return fail('network');

    const issues = body
      .filter((item) => item && typeof item === 'object' && !('pull_request' in item))
      .slice(0, TASK_MAX)
      .map((item) => ({ number: item.number, title: item.title, labels: labelsOf(item.labels) }));

    if (issues.length < TASK_MIN) return fail('too_few');
    return { ok: true, issues };
  } catch {
    return fail('network');
  }
}
