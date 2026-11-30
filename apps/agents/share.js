// Share codec. Pure functions: Crew_Data <-> Share_Hash (base64url of UTF-8 JSON).
// No browser APIs. The byte to base64url mapping is written out by hand.
import { HASH_MAX_LENGTH, STRENGTH_KEYS, STRENGTH_GENERAL } from './data.js';

const REPO_PART_MAX = 100;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Maps each alphabet character to its 6-bit value.
const VALUE_OF = new Map([...ALPHABET].map((ch, i) => [ch, i]));

function toBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const remaining = bytes.length - i;
    out += ALPHABET[b0 >> 2];
    out += ALPHABET[((b0 & 3) << 4) | (b1 >> 4)];
    if (remaining > 1) out += ALPHABET[((b1 & 15) << 2) | (b2 >> 6)];
    if (remaining > 2) out += ALPHABET[b2 & 63];
  }
  return out;
}

// Returns a Uint8Array, or null for any character outside the alphabet,
// an impossible length, or non-zero leftover bits (not produced by the encoder).
function fromBase64Url(text) {
  const rem = text.length % 4;
  if (rem === 1) return null;
  const values = [];
  for (const ch of text) {
    const v = VALUE_OF.get(ch);
    if (v === undefined) return null;
    values.push(v);
  }
  const bytes = [];
  for (let i = 0; i < values.length; i += 4) {
    const n = values.length - i;
    const v0 = values[i];
    const v1 = values[i + 1];
    const v2 = n > 2 ? values[i + 2] : 0;
    const v3 = n > 3 ? values[i + 3] : 0;
    bytes.push((v0 << 2) | (v1 >> 4));
    if (n > 2) bytes.push(((v1 & 15) << 4) | (v2 >> 2));
    if (n > 3) bytes.push(((v2 & 3) << 6) | v3);
    if (n === 2 && (v1 & 15) !== 0) return null;
    if (n === 3 && (v2 & 3) !== 0) return null;
  }
  return Uint8Array.from(bytes);
}

const isStringArray = (x) => Array.isArray(x) && x.every((s) => typeof s === 'string');
// Version 1 links carry no Strengths, so every agent reads as General. Version 2 must carry one valid Strength per agent.
function strengthsOrNull(payload, agents) {
  if (payload.v === 1) return agents.map(() => STRENGTH_GENERAL);
  const list = payload.s;
  const ok = Array.isArray(list) && list.length === agents.length && list.every((key) => STRENGTH_KEYS.includes(key));
  return ok ? list : null;
}
function toCrewDataOrNull(payload) {
  if (!payload || typeof payload !== 'object' || ![1, 2, 3].includes(payload.v)) return null;
  const { t: tasks, a: agents, h: hours } = payload;
  if (!isStringArray(tasks) || !isStringArray(agents)) return null;
  if (!Array.isArray(hours) || hours.length !== agents.length) return null;
  const rowsOk = hours.every(
    (row) =>
      Array.isArray(row) &&
      row.length === tasks.length &&
      row.every((n) => typeof n === 'number'),
  );
  if (!rowsOk) return null;
  const strengths = strengthsOrNull(payload, agents);
  if (!strengths) return null;
  const { origins, repo } = payload.v === 3 ? issueDataOf(payload, tasks.length) : manualData(tasks.length);
  return { tasks, agents, hours, strengths, origins, repo };
}
const manualData = (count) => ({ origins: Array.from({ length: count }, () => ({ kind: 'manual' })), repo: null });
const isIssueNumber = (n) => Number.isInteger(n) && n > 0;
const isRepoPart = (s) => typeof s === 'string' && s.length > 0 && s.length <= REPO_PART_MAX;
// Version 3 only: a bad or missing o (or no numbered row) means manual rows and no repo. A bad r means no repo.
function issueDataOf(payload, count) {
  const { o: numbers, r } = payload;
  const good = Array.isArray(numbers) && numbers.length === count && numbers.every((n) => n === null || isIssueNumber(n));
  if (!good || numbers.every((n) => n === null)) return manualData(count);
  const origins = numbers.map((n) => (n === null ? { kind: 'manual' } : { kind: 'imported', area: null, number: n, labels: [] }));
  const repo = Array.isArray(r) && r.length === 2 && isRepoPart(r[0]) && isRepoPart(r[1]) ? { owner: r[0], name: r[1] } : null;
  return { origins, repo };
}
export function encodeCrewData(crew) {
  const strengths = crew.strengths ?? crew.agents.map(() => STRENGTH_GENERAL);
  const payload = { v: 3, t: crew.tasks, a: crew.agents, h: crew.hours, s: strengths };
  const numbers = (crew.origins ?? []).map((o) => (o && isIssueNumber(o.number) ? o.number : null));
  if (numbers.length === crew.tasks.length && numbers.some((n) => n !== null)) payload.o = numbers;
  if (crew.repo && isRepoPart(crew.repo.owner) && isRepoPart(crew.repo.name)) payload.r = [crew.repo.owner, crew.repo.name];
  return toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}
export function decodeCrewData(text) {
  try {
    if (typeof text !== 'string' || text === '' || text.length > HASH_MAX_LENGTH) return null;
    const bytes = fromBase64Url(text);
    if (!bytes) return null;
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return toCrewDataOrNull(JSON.parse(json));
  } catch {
    return null;
  }
}
