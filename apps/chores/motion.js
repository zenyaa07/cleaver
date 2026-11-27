// Cleaver chores app: the CUT moment (sequence and sound).
// Presentation only. No fairness logic lives here.

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Phase lengths in ms. Total stays under the 1200ms cap in R4.3.
export const CUT_PHASES = { raise: 250, chop: 150, impact: 300 };

// Synthesized after the user gesture: a noise burst plus a low thump, about 200ms.
// Any failure (no AudioContext, blocked, throws) leaves the flow silent.
export function playCutSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {});
    const now = ctx.currentTime;

    const length = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 1800;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(highpass).connect(noiseGain).connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 90;
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.6, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(oscGain).connect(ctx.destination);

    noise.start(now);
    osc.start(now);
    osc.stop(now + 0.2);
    osc.onended = () => { ctx.close?.().catch?.(() => {}); };
  } catch (err) {
    // Silent fallback by design.
  }
}

/**
 * Run the CUT moment on the Cut screen, then resolve. `els` holds the elements:
 * { mascot, plates, page, caption }. Under reduced motion only the sound plays and
 * the function resolves at once (the caller crossfades screens).
 */
export async function playCutSequence(els, { reduced }) {
  const { mascot, plates, page, caption } = els;
  caption.classList.add('is-hidden');
  playCutSound();
  if (reduced) return;
  mascot.classList.add('mascot--raise');
  await sleep(CUT_PHASES.raise);
  mascot.classList.remove('mascot--raise');
  mascot.classList.add('mascot--chop');
  await sleep(CUT_PHASES.chop);
  plates.classList.add('plates--apart');
  page.classList.add('page--shake');
  await sleep(CUT_PHASES.impact);
}

// Remove every class the sequence adds.
export function resetCutSequence({ mascot, plates, page, caption }) {
  mascot.classList.remove('mascot--raise', 'mascot--chop');
  plates.classList.remove('plates--apart');
  page.classList.remove('page--shake');
  caption.classList.remove('is-hidden');
}
// ---------- Redesign helpers (transform and opacity only) ----------
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
/**
 * FLIP: the element is already in its final place. Play it from where it used to be.
 * `fromRect` is a DOMRect taken before the render. Returns the animation, or null.
 */
export function flipFrom(el, fromRect, { duration = 320 } = {}) {
  if (!el || !fromRect || reducedMotion() || typeof el.animate !== 'function') return null;
  const a = center(fromRect);
  const b = center(el.getBoundingClientRect());
  el.classList.add('is-flying');
  const anim = el.animate(
    [
      { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(1.08)`, opacity: 0.85 },
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    ],
    { duration, easing: EASE },
  );
  const done = () => el.classList.remove('is-flying');
  anim.onfinish = done;
  anim.oncancel = done;
  return anim;
}
/** Play a short entrance on an element (opacity and a small translate). */
export function popIn(el, { from = 'translateY(10px) scale(0.96)', duration = 280, delay = 0 } = {}) {
  if (!el || reducedMotion() || typeof el.animate !== 'function') return null;
  return el.animate(
    [{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration, delay, easing: EASE, fill: 'backwards' },
  );
}
/**
 * Fly a copy of `src` to `toRect`. With `lift` the copy first rises and scales up (150ms).
 * The copy is removed at the end. Resolves when it lands. Resolves at once under reduced motion.
 */
export async function flyClone(src, toRect, { lift = false, duration = 300 } = {}) {
  if (!src || !toRect || reducedMotion() || typeof src.animate !== 'function') return;
  const from = src.getBoundingClientRect();
  const clone = src.cloneNode(true);
  clone.removeAttribute('id');
  clone.setAttribute('aria-hidden', 'true');
  for (const el of clone.querySelectorAll('[id]')) el.removeAttribute('id');
  for (const el of clone.querySelectorAll('button, a')) el.tabIndex = -1;
  Object.assign(clone.style, {
    position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`,
    height: `${from.height}px`, margin: '0', zIndex: '60', pointerEvents: 'none',
  });
  document.body.append(clone);
  const a = center(from);
  const b = center(toRect);
  const end = `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(0.3)`;
  try {
    if (lift) {
      await clone.animate(
        [{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.04)' }],
        { duration: 150, easing: EASE, fill: 'forwards' },
      ).finished;
    }
    await clone.animate(
      [{ transform: lift ? 'translateY(-14px) scale(1.04)' : 'none', opacity: 1 }, { transform: end, opacity: 0 }],
      { duration, easing: EASE, fill: 'forwards' },
    ).finished;
  } catch (err) {
    // An interrupted animation is fine: the copy is removed below.
  } finally {
    clone.remove();
  }
}
// ---------- Coach attention (presentation only) ----------
const COACH_GLOW_MS = 600;
const MASCOT_REACT_MS = { hop: 500, wave: 900 };
const coachTimers = new WeakMap();
function restartClass(el, name, ms) {
  clearTimeout(coachTimers.get(el)?.[name]);
  el.classList.remove(name);
  el.getBoundingClientRect(); // forces a reflow; offsetWidth does not on an SVG element
  el.classList.add(name);
  const timers = coachTimers.get(el) ?? {};
  timers[name] = setTimeout(() => el.classList.remove(name), ms);
  coachTimers.set(el, timers);
}
/**
 * Draw the eye to the coach dock. `kind` is 'hop' (new message) or 'wave' (idle nudge).
 * The bubble glows once (border colour to gold and back). Under reduced motion the mascot
 * stays still and the border only changes colour, with no transition.
 */
export function attractCoach({ coach, mascot }, kind = 'hop') {
  if (!coach) return;
  if (reducedMotion()) {
    restartClass(coach, 'coach--flash', COACH_GLOW_MS);
    return;
  }
  restartClass(coach, 'coach--glow', COACH_GLOW_MS);
  if (mascot) restartClass(mascot, `mascot--${kind}`, MASCOT_REACT_MS[kind] ?? MASCOT_REACT_MS.hop);
}
