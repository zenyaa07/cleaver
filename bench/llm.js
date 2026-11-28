// Groq chat client. The only module that talks to the network.
import { ApiError } from './errors.js';

export const URL_CHAT = 'https://api.groq.com/openai/v1/chat/completions';
export const MODEL = 'openai/gpt-oss-120b';

export function createGroqClient({ apiKey, fetchFn = globalThis.fetch, sleep, maxRetries = 6, maxTokens = 1000 }) {
  if (!apiKey) throw new ApiError('no_key', 'GROQ_API_KEY is not set');
  const body = (messages) => JSON.stringify({
    model: MODEL, messages, max_tokens: maxTokens, reasoning_effort: 'low',
  });
  return {
    async chat(messages) {
      let lastProblem = 'unknown';
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        let res;
        try {
          res = await fetchFn(URL_CHAT, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
            body: body(messages),
          });
        } catch (err) {
          lastProblem = `network: ${err.message}`;
          await sleep(2000 * 2 ** attempt);
          continue;
        }
        if (res.ok) {
          const json = await res.json();
          return { content: json.choices?.[0]?.message?.content ?? '', usage: json.usage ?? null };
        }
        const text = await res.text().catch(() => '');
        if (res.status === 401 || res.status === 403) throw new ApiError('auth', `HTTP ${res.status}`);
        if (res.status === 429) {
          if (/per day|TPD|RPD/i.test(text)) throw new ApiError('daily_limit', 'daily limit reached');
          const header = Number(res.headers?.get?.('retry-after'));
          lastProblem = 'rate limited (429)';
          await sleep(Number.isFinite(header) && header > 0 ? header * 1000 : 2000 * 2 ** attempt);
          continue;
        }
        if (res.status >= 500) {
          lastProblem = `HTTP ${res.status}`;
          await sleep(2000 * 2 ** attempt);
          continue;
        }
        throw new ApiError('unavailable', `HTTP ${res.status}`);
      }
      throw new ApiError('unavailable', `gave up after ${maxRetries + 1} tries: ${lastProblem}`);
    },
  };
}
