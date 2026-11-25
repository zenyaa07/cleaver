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
