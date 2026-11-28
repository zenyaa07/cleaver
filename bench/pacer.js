// Keeps calls inside Groq free-tier limits. Clock and sleep are injected.
export function createPacer({ now, sleep, tokensPerMinute = 7000, minGapMs = 2500 }) {
  const history = []; // {t, tokens}
  let lastStart = -Infinity;
  return {
    /** Wait until a call of about `estimate` tokens may start. */
    async wait(estimate) {
      for (;;) {
        const t = now();
        while (history.length && t - history[0].t >= 60000) history.shift();
        const used = history.reduce((s, h) => s + h.tokens, 0);
        let delay = Math.max(0, lastStart + minGapMs - t);
        if (history.length && used + estimate > tokensPerMinute) {
          delay = Math.max(delay, history[0].t + 60000 - t);
        }
        if (delay <= 0) break;
        await sleep(delay);
      }
      lastStart = now();
    },
    /** Record the real tokens of a finished call. */
    record(tokens) {
      history.push({ t: now(), tokens });
    },
  };
}

/** Wrap chat so every call is paced. `estimate(messages)` gives the expected tokens. */
export function withPacing(chat, pacer, estimate) {
  return async (messages) => {
    await pacer.wait(estimate(messages));
    const reply = await chat(messages);
    pacer.record(reply.usage?.total_tokens ?? 0);
    return reply;
  };
}
