// Cleaver mascot markup for Ghost Crew: the fair-split rule. Copied from the apps/chores coach mascot.
// Data only, no browser APIs. Gradient ids carry `key`, so the dock and the deal chop can both show it.
export function cleaverSvg(key) {
  return `<svg class="cleaver" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 440" fill="none" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="bladeGrad-${key}" x1="80" y1="40" x2="275" y2="270" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#EAECEF" />
      <stop offset="55%" stop-color="#CFD5DC" />
      <stop offset="100%" stop-color="#A8B0BA" />
    </linearGradient>
    <linearGradient id="edgeBevel-${key}" x1="65" y1="60" x2="115" y2="260" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.75" />
      <stop offset="100%" stop-color="#E2E6EB" stop-opacity="0.3" />
    </linearGradient>
    <linearGradient id="walnutHandle-${key}" x1="155" y1="265" x2="210" y2="385" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#5E3A24" />
      <stop offset="50%" stop-color="#4A2C1A" />
      <stop offset="100%" stop-color="#351E10" />
    </linearGradient>
    <radialGradient id="brassRivet-${key}" cx="35%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#F7D68A" />
      <stop offset="65%" stop-color="#D3A450" />
      <stop offset="100%" stop-color="#8C621C" />
    </radialGradient>
    <linearGradient id="hatGrad-${key}" x1="225" y1="20" x2="295" y2="95" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#4A3B59" />
      <stop offset="100%" stop-color="#281F33" />
    </linearGradient>
    <linearGradient id="ticketGrad-${key}" x1="25" y1="230" x2="115" y2="310" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FBF7EE" />
      <stop offset="100%" stop-color="#EDE4D2" />
    </linearGradient>
  </defs>

  <!-- Ground shadow -->
  <ellipse cx="184" cy="410" rx="44" ry="8" fill="#120A05" fill-opacity="0.35" />

  <!-- Left leg and foot -->
  <path d="M167 376 C166 392 164 401 157 405 C151 408 148 404 152 400 C156 396 158 389 158 375 Z"
    fill="#B8C0C8" stroke="#5A626B" stroke-width="1.5" stroke-linejoin="round" />
  <!-- Right leg and foot -->
  <path d="M196 376 C197 392 199 401 206 405 C212 408 215 404 211 400 C207 396 205 389 205 375 Z"
    fill="#B8C0C8" stroke="#5A626B" stroke-width="1.5" stroke-linejoin="round" />

  <!-- Left arm holding split tickets -->
  <g data-part="arm-left">
    <path d="M156 314 C132 324 114 318 103 307" stroke="#A8B0BA" stroke-width="10"
      stroke-linecap="round" />
    <path d="M156 314 C132 324 114 318 103 307" stroke="#CFD5DC" stroke-width="6"
      stroke-linecap="round" />
    <!-- Left hand -->
    <circle cx="101" cy="306" r="7" fill="#CFD5DC" stroke="#6E7680" stroke-width="1.2" />
    <!-- Split cream paper tickets: back half -->
    <g transform="translate(72, 236) rotate(8)">
      <path
        d="M0 4 C0 1.8 1.8 0 4 0 L40 0 L40 58 L4 58 C1.8 58 0 56.2 0 54 L0 33 C3 33 5 31 5 29 C5 27 3 25 0 25 Z"
        fill="#E8DFCC" stroke="#B8AD98" stroke-width="1.4" />
      <line x1="7" y1="29" x2="36" y2="29" stroke="#5A4B3C" stroke-width="2" stroke-dasharray="3 3"
        stroke-linecap="round" />
    </g>
    <!-- Front half ticket -->
    <g transform="translate(36, 244) rotate(-14)">
      <path
        d="M0 4 C0 1.8 1.8 0 4 0 L44 0 L44 60 L4 60 C1.8 60 0 58.2 0 56 L0 34 C3 34 5 32 5 30 C5 28 3 26 0 26 Z"
        fill="url(#ticketGrad-${key})" stroke="#B8AD98" stroke-width="1.4" />
      <line x1="7" y1="30" x2="40" y2="30" stroke="#5A4B3C" stroke-width="2" stroke-dasharray="3.5 3.5"
        stroke-linecap="round" />
      <circle cx="24" cy="11" r="2.2" fill="#D3A450" />
    </g>
  </g>

  <!-- Right arm pointing -->
  <g data-part="arm-right">
    <path d="M214 312 C236 318 253 305 262 288" stroke="#A8B0BA" stroke-width="10"
      stroke-linecap="round" />
    <path d="M214 312 C236 318 253 305 262 288" stroke="#CFD5DC" stroke-width="6"
      stroke-linecap="round" />
    <!-- Pointing hand -->
    <g transform="translate(263, 286) rotate(-18)">
      <circle cx="0" cy="0" r="7" fill="#CFD5DC" stroke="#6E7680" stroke-width="1.2" />
      <path d="M2 -4 L9 -15 C11 -18 14 -16 13 -12 L7 -1 Z" fill="#CFD5DC" stroke="#6E7680"
        stroke-width="1.2" stroke-linejoin="round" />
    </g>
  </g>

  <!-- Small walnut handle body -->
  <path
    d="M161 264 L208 268 C215 298 214 334 206 368 C203 378 192 384 176 382 C160 380 151 371 153 359 C158 327 161 296 161 264 Z"
    fill="url(#walnutHandle-${key})" stroke="#241309" stroke-width="2" />
  <!-- Subtle wood grain on handle -->
  <path d="M170 280 C172 308 168 338 163 366" stroke="#754A2F" stroke-width="1.5" stroke-opacity="0.45"
    stroke-linecap="round" />
  <path d="M196 284 C198 312 195 342 189 369" stroke="#241309" stroke-width="1.5" stroke-opacity="0.5"
    stroke-linecap="round" />
  <!-- Three brass rivets -->
  <circle cx="185" cy="291" r="5.5" fill="url(#brassRivet-${key})" stroke="#3B240A" stroke-width="1" />
  <circle cx="183" cy="324" r="5.5" fill="url(#brassRivet-${key})" stroke="#3B240A" stroke-width="1" />
  <circle cx="179" cy="357" r="5.5" fill="url(#brassRivet-${key})" stroke="#3B240A" stroke-width="1" />

  <!-- Blade -->
  <g data-part="blade">
    <!-- Big irregular cleaver blade head -->
    <path d="M135 55
             C166 44 218 52 252 67
             C265 73 271 84 267 99
             L233 245
             C230 258 221 267 207 268
             C166 271 124 261 90 245
             C76 238 69 224 73 206
             L82 162
             L86 158
             L81 153
             L93 99
             C99 74 114 62 135 55 Z" fill="url(#bladeGrad-${key})" stroke="#5E6670" stroke-width="2.2"
      stroke-linejoin="round" />
    <!-- Cutting-edge bevel and playful nicks -->
    <path d="M134 59
             C117 65 104 77 98 100
             L86 153
             L91 158
             L86 163
             L78 205
             C75 220 80 232 92 238
             C102 243 111 246 119 248
             C106 238 101 224 105 207
             L126 105
             C130 84 138 68 148 58
             C143 58 138 58 134 59 Z" fill="url(#edgeBevel-${key})" />
    <!-- Hanging hole in top-right -->
    <circle cx="239" cy="95" r="11" fill="#2A1D17" stroke="#6D7580" stroke-width="2" />
  </g>

  <!-- Witch hat perched on top-right -->
  <g data-part="hat" transform="translate(226, 22) rotate(14)">
    <!-- Hat brim -->
    <ellipse cx="40" cy="46" rx="34" ry="7.5" fill="#2D2338" stroke="#181220" stroke-width="1.6" />
    <!-- Hat cone -->
    <path d="M21 44 L35 6 C37 1 42 0 46 4 L58 44 Z" fill="url(#hatGrad-${key})" stroke="#181220"
      stroke-width="1.6" stroke-linejoin="round" />
    <!-- Hat ribbon -->
    <path d="M23 36 Q40 41 56 36 L58 43 Q40 48 21 43 Z" fill="#C6762B" stroke="#5A300A"
      stroke-width="1" />
    <!-- Brass buckle -->
    <rect x="34" y="35" width="11" height="9" rx="2" fill="#F1BF68" stroke="#422C00" stroke-width="1.2" />
    <rect x="37.5" y="37.5" width="4" height="4" rx="0.5" fill="#C6762B" />
  </g>

  <!-- Tiny Halloween pumpkin sticker -->
  <g transform="translate(198, 224) rotate(-6)">
    <path d="M11 2 C11 0 13 0 14 2" stroke="#3F6B32" stroke-width="2" stroke-linecap="round" />
    <ellipse cx="12.5" cy="11" rx="11" ry="8.5" fill="#E87A24" stroke="#9B460B" stroke-width="1.2" />
    <ellipse cx="12.5" cy="11" rx="6" ry="8.2" fill="#F28C33" stroke="#9B460B" stroke-width="0.9" />
    <circle cx="9" cy="9.5" r="1.4" fill="#2B1606" />
    <circle cx="16" cy="9.5" r="1.4" fill="#2B1606" />
    <path d="M8.5 13.5 Q12.5 16.5 16.5 13.5" stroke="#2B1606" stroke-width="1.4" stroke-linecap="round" />
  </g>

  <!-- Friendly face -->
  <g data-part="face">
    <!-- Eyebrows -->
    <path d="M131 142 Q138 137 146 140" stroke="#4A423C" stroke-width="3" stroke-linecap="round" />
    <path d="M188 144 Q196 141 202 146" stroke="#4A423C" stroke-width="3" stroke-linecap="round" />

    <!-- Left eye -->
    <circle cx="139" cy="166" r="12.5" fill="#FFFFFF" />
    <circle cx="141" cy="167" r="9.5" fill="#3B2314" />
    <circle cx="137" cy="162" r="3.2" fill="#FFFFFF" />
    <circle cx="145" cy="171" r="1.4" fill="#FFFFFF" />

    <!-- Right eye -->
    <circle cx="194" cy="170" r="12.5" fill="#FFFFFF" />
    <circle cx="192" cy="171" r="9.5" fill="#3B2314" />
    <circle cx="188" cy="166" r="3.2" fill="#FFFFFF" />
    <circle cx="196" cy="175" r="1.4" fill="#FFFFFF" />

    <!-- Rosy cheeks -->
    <ellipse cx="126" cy="186" rx="11" ry="6" fill="#E58B73" fill-opacity="0.55" />
    <ellipse cx="204" cy="190" rx="11" ry="6" fill="#E58B73" fill-opacity="0.55" />

    <!-- Friendly smile -->
    <path d="M153 185 Q166 198 180 187" stroke="#3B2314" stroke-width="3.2" stroke-linecap="round"
      fill="none" />
  </g>
</svg>`;
}
