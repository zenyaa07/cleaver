// Read a proposal from reply text. Task numbers in replies are 1-based.
const fail = (reason) => ({ ok: false, reason });

export function parseProposal(text, taskCount, agentCount) {
  if (typeof text !== 'string' || text.trim() === '') return fail('empty reply');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return fail('no JSON object');
  let obj;
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    return fail('invalid JSON');
  }
  const b = obj && obj.bundles;
  if (!Array.isArray(b) || b.length !== agentCount || !b.every(Array.isArray)) return fail('bundles shape');
  const seen = new Set();
  for (const bundle of b) {
    for (const n of bundle) {
      if (!Number.isInteger(n) || n < 1 || n > taskCount) return fail('task number out of range');
      if (seen.has(n)) return fail('task assigned twice');
      seen.add(n);
    }
  }
  if (seen.size !== taskCount) return fail('task not assigned');
  const say = typeof obj.say === 'string' ? obj.say.slice(0, 120) : '';
  return { ok: true, bundles: b.map((bundle) => bundle.map((n) => n - 1)), say };
}
