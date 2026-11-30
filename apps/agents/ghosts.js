// Ghost art for Ghost Crew. Pure markup: no fairness logic, no DOM access at import time.
// Style follows apps/chores/mockups/mascot.svg: pale metal body gradient, dark outline,
// bevel highlight, brass rivet, white eyes with a dark pupil and glints, rosy cheeks.
// Each ghost has its own silhouette (three unequal hem lobes, one stubby arm) and a tilted
// role accessory: visor (Pixel), headband (Sage), wrench (Bolt), antenna (4th agent).
//
// Hooks for CSS in styles.css:
//   <g data-part="eyes">  moves with --eye-x / --eye-y set on the .agent-row
//   the hop and the .is-picking ring are applied to .ghost / .agent-row by the app
import { AGENTS, DEFAULT_AGENT_NAMES } from './data.js';

const ROLE_LABELS = ['UI', 'API', 'infrastructure', 'support'];

// Fixed hex accents (the CSS glow tokens are translucent, so they cannot fill art).
// Hues match --color-brass, --color-glow-teal and --color-glow-violet.
const ACCENTS = [
  { hi: '#F7D68A', mid: '#D3A450', lo: '#8C621C', line: '#3B240A' },
  { hi: '#6FD0BA', mid: '#2A8874', lo: '#1B5A4D', line: '#0F3329' },
  { hi: '#B58BDD', mid: '#7A44A4', lo: '#4B2870', line: '#261238' },
  { hi: '#F2A58E', mid: '#D2694E', lo: '#8A3220', line: '#3A140B' },
];

const ARM_SIDES = ['left', 'right', 'left', 'right'];

let nextInstance = 0;

export function ghostLabel(agentIndex) {
  const name = AGENTS[agentIndex]?.name ?? DEFAULT_AGENT_NAMES[agentIndex];
  if (!name || !ROLE_LABELS[agentIndex]) throw new RangeError(`No agent at index ${agentIndex}`);
  return `${name}, ${ROLE_LABELS[agentIndex]} specialist ghost`;
}

function accessory(agentIndex, ids, c) {
  if (agentIndex === 0) {
    // Visor: a cap dome with a brim, tilted
    return `<g transform="rotate(-9 60 24)">
      <path d="M32 36 C34 10 86 10 88 36 Z" fill="url(#${ids.acc})" stroke="${c.line}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M80 33 C94 30 106 34 108 40 C98 43 88 41 80 38 Z" fill="url(#${ids.acc})" stroke="${c.line}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M40 30 C44 20 56 15 66 15" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="60" cy="18" r="4" fill="url(#${ids.rivet})" stroke="#3B240A" stroke-width="1"/>
    </g>`;
  }
  if (agentIndex === 1) {
    // Headband with a side bead
    return `<g transform="rotate(7 60 44)">
      <path d="M17 44 C30 32 90 32 103 44 L103 54 C90 43 30 43 17 54 Z" fill="url(#${ids.acc})" stroke="${c.line}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M26 42 C40 36 78 36 94 42" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="2" stroke-linecap="round"/>
      <circle cx="90" cy="42" r="5.5" fill="url(#${ids.rivet})" stroke="#3B240A" stroke-width="1"/>
    </g>`;
  }
  if (agentIndex === 3) {
    // Antenna with a brass tip, tilted
    return `<g transform="rotate(-14 60 24)">
    <path d="M60 24 L60 4" stroke="${c.line}" stroke-width="5" stroke-linecap="round"/>
    <path d="M60 24 L60 4" stroke="url(#${ids.acc})" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="60" cy="4" r="6" fill="url(#${ids.rivet})" stroke="#3B240A" stroke-width="1.4"/>
  </g>`;
  }
  // Wrench perched on top of the head, tilted
  return `<g transform="rotate(26 60 30)">
    <rect x="56.5" y="12" width="7" height="22" rx="3.5" fill="url(#${ids.acc})" stroke="${c.line}" stroke-width="1.8"/>
    <circle cx="60" cy="9" r="8" fill="url(#${ids.acc})" stroke="${c.line}" stroke-width="1.8"/>
    <rect x="57" y="-1" width="6" height="8" rx="1" fill="${c.line}"/>
    <circle cx="60" cy="27" r="2.4" fill="url(#${ids.rivet})" stroke="#3B240A" stroke-width="0.8"/>
  </g>`;
}

function arm(side) {
  const d = side === 'left' ? 'M22 102 C12 102 8 112 14 118' : 'M98 102 C108 102 112 112 106 118';
  return `<path d="${d}" stroke="#6E7680" stroke-width="10" stroke-linecap="round"/>
    <path d="${d}" stroke="#CFD5DC" stroke-width="6.5" stroke-linecap="round"/>`;
}

/**
 * Markup string for one ghost. Gradient ids are unique per call, so the same agent
 * can appear in both columns. Pass `instance` for deterministic ids in tests.
 */
export function ghostSvg(agentIndex, instance = nextInstance++) {
  const label = ghostLabel(agentIndex);
  const c = ACCENTS[agentIndex];
  const key = `${agentIndex}-${instance}`;
  const ids = { body: `ghostBody-${key}`, acc: `ghostAcc-${key}`, rivet: `ghostRivet-${key}` };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150" fill="none" role="img" aria-label="${label}" focusable="false" data-agent="${agentIndex}">
  <defs>
    <linearGradient id="${ids.body}" x1="24" y1="14" x2="100" y2="140" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#EAECEF"/>
      <stop offset="60%" stop-color="#CFD5DC"/>
      <stop offset="100%" stop-color="#A8B0BA"/>
    </linearGradient>
    <linearGradient id="${ids.acc}" x1="30" y1="0" x2="100" y2="50" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${c.hi}"/>
      <stop offset="55%" stop-color="${c.mid}"/>
      <stop offset="100%" stop-color="${c.lo}"/>
    </linearGradient>
    <radialGradient id="${ids.rivet}" cx="35%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#F7D68A"/>
      <stop offset="65%" stop-color="#D3A450"/>
      <stop offset="100%" stop-color="#8C621C"/>
    </radialGradient>
  </defs>
  <g transform="translate(0 6)">
    <ellipse cx="60" cy="140" rx="34" ry="4" fill="#120A05" fill-opacity="0.35"/>
    ${arm(ARM_SIDES[agentIndex])}
    <path d="M18 74 C18 38 38 14 60 14 C82 14 102 38 102 74 L102 118 C102 126 98 132 90 132 C82 132 78 126 77 124 C76 132 70 140 61 140 C52 140 46 132 45 124 C44 128 40 134 31 134 C22 134 18 126 18 118 Z" fill="url(#${ids.body})" stroke="#5E6670" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M25 80 C24 48 40 26 58 22" stroke="#FFFFFF" stroke-opacity="0.65" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="37" cy="90" rx="9" ry="5" fill="#E58B73" fill-opacity="0.55"/>
    <ellipse cx="85" cy="90" rx="9" ry="5" fill="#E58B73" fill-opacity="0.55"/>
    <g data-part="eyes">
      <circle cx="46" cy="74" r="10" fill="#FFFFFF"/>
      <circle cx="47.5" cy="75" r="7.5" fill="#3B2314"/>
      <circle cx="44.5" cy="71.5" r="2.5" fill="#FFFFFF"/>
      <circle cx="51" cy="78.5" r="1.1" fill="#FFFFFF"/>
      <circle cx="76" cy="74" r="10" fill="#FFFFFF"/>
      <circle cx="74.5" cy="75" r="7.5" fill="#3B2314"/>
      <circle cx="71.5" cy="71.5" r="2.5" fill="#FFFFFF"/>
      <circle cx="78" cy="78.5" r="1.1" fill="#FFFFFF"/>
    </g>
    <path d="M52 93 Q61 101 70 94" stroke="#3B2314" stroke-width="2.8" stroke-linecap="round"/>
    ${accessory(agentIndex, ids, c)}
  </g>
</svg>`;
}

// All ghosts, in agent order.
export function allGhosts() {
  return AGENTS.map((_, i) => ghostSvg(i));
}
