// GitHub label writer. Per Action: GET the issue's labels, DELETE stale agent labels, POST the new one if missing.
// Requests go one at a time, in order, stopping at the first failure.
// Receives fetch by injection and never throws; the token only ever appears in a request header.
// No DOM, no storage, no console, no global fetch, no top-level state.

import { AGENT_LABEL_PREFIX } from './data.js';
const API = 'https://api.github.com';

function headersFor(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

/** Maps a failed response to one fixed Failure_Reason. A rate-limited 403 is checked before plain 403. */
export function reasonFor(status, headers) {
  if (status === 401) return 'unauthorized';
  if (status === 429) return 'rate_limit';
  if (status === 403 && headers?.get?.('x-ratelimit-remaining') === '0') return 'rate_limit';
  if (status === 403 || status === 404) return 'forbidden';
  return 'network';
}

// Resolves to { names } on success or { reason } on failure. Accepts label objects or plain strings.
async function getLabels(repo, number, token, fetchFn) {
  const url = `${API}/repos/${repo.owner}/${repo.name}/issues/${number}/labels`;
  const response = await fetchFn(url, { method: 'GET', headers: headersFor(token) });
  if (!response?.ok) return { reason: reasonFor(response?.status, response?.headers) };
  const body = await response.json();
  if (!Array.isArray(body)) return { reason: 'network' };
  const names = body.map((item) => (typeof item === 'string' ? item : item?.name)).filter((n) => typeof n === 'string');
  return { names };
}
async function deleteLabel(repo, number, name, token, fetchFn) {
  const url = `${API}/repos/${repo.owner}/${repo.name}/issues/${number}/labels/${encodeURIComponent(name)}`;
  const response = await fetchFn(url, { method: 'DELETE', headers: headersFor(token) });
  if (response?.ok || response?.status === 404) return null; // already gone is fine
  return reasonFor(response?.status, response?.headers);
}

async function postLabel(repo, number, label, token, fetchFn) {
  const url = `${API}/repos/${repo.owner}/${repo.name}/issues/${number}/labels`;
  const response = await fetchFn(url, {
    method: 'POST',
    headers: { ...headersFor(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ labels: [label] }),
  });
  if (response?.ok) return null;
  return reasonFor(response?.status, response?.headers);
}

/**
 * @param {{ owner: string, name: string }} repo
 * @param {{ number: number, label: string }[]} actions
 * @param {string} token
 * @param {typeof fetch} fetchFn injected fetch
 * @param {(index: number, total: number) => void} [onProgress] called before each Action is sent
 * @returns {Promise<{ ok: true, labelled: number } | { ok: false, reason: string, labelled: number }>}
 */
export async function sendLabels(repo, actions, token, fetchFn, onProgress = () => {}) {
  let labelled = 0;
  try {
    for (let i = 0; i < actions.length; i += 1) {
      const action = actions[i];
      onProgress(i, actions.length);
      const current = await getLabels(repo, action.number, token, fetchFn);
      if (current.reason) return { ok: false, reason: current.reason, labelled };
      const stale = current.names.filter((n) => n.startsWith(AGENT_LABEL_PREFIX) && n !== action.label);
      for (const name of stale) {
        const reason = await deleteLabel(repo, action.number, name, token, fetchFn);
        if (reason) return { ok: false, reason, labelled };
      }
      if (!current.names.includes(action.label)) {
        const reason = await postLabel(repo, action.number, action.label, token, fetchFn);
        if (reason) return { ok: false, reason, labelled };
      }
      labelled += 1;
    }
    return { ok: true, labelled };
  } catch {
    return { ok: false, reason: 'network', labelled };
  }
}
