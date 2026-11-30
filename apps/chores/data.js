// Chores app constants. Data only: no logic, no browser access.

export const START_STEP = 'home';

export const STEP_SECTION_IDS = {
  home: 'step-home',
  cut: 'step-cut',
  pick: 'step-pick',
  own: 'step-own',
};

export const STEP_SLOT_KEYS = { home: 'home', cut: 'cut', pick: 'pick', own: 'own' };

export const MASCOT_LABEL_READY = 'Cleaver knife mascot ready to slice';

export const ROOMMATE_LETTERS = ['A', 'B', 'C', 'D'];

export const HOME_CHOICES = [2, 3, 4];

export const HINT_MS = 5000;

export const NUDGE_IDLE_MS = 3000;
export const NUDGE_REPEAT_MS = 10000;
export const NUDGE_MAX = 3;

export const SCORES = [1, 2, 3, 4, 5];
// What each skull score means. Shown in the legend and in each skull button's name and tooltip.
export const SKULL_LEGEND = '1 skull = easy, 5 skulls = worst';
export const SCORE_MEANINGS = { 1: 'easy', 2: 'fairly easy', 3: 'medium', 4: 'hard', 5: 'worst' };

export const DRAG_THRESHOLD = 5;

export const RATE_FIRST = 'Rate this chore first';

export const SKULL_PATH = 'M12 2C7 2 3.5 5.6 3.5 10.2c0 2.8 1.3 4.7 3 5.9V20c0 .6.4 1 1 1H9v-2h2v2h2v-2h2v2h1.5c.6 0 1-.4 1-1v-3.9c1.7-1.2 3-3.100 3-5.900C20.500 5.600 17 2 12 2Z'
  + 'M8.500 9.500a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Zm7 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z';

export const SVG_NS = 'http://www.w3.org/2000/svg';

// Caption under the Auto-fill plates button (R11.8).
export const AUTOFILL_REASONS = {
  ready: 'Places every chore on a plate for you',
  blocked: 'Rate every chore first',
};

export const CUT_REASONS = {
  unrated: 'Rate every chore first',
  unplaced: 'Place every chore on a plate',
  emptyPlate: 'Every plate needs at least one chore',
  ready: 'Ready to cut',
};
