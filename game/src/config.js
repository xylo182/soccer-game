// Every tuning number and colour in one place. The playfield is a fixed 1280x800 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A two-minute match: short enough to finish, long enough to shape a move. */
export const MATCH_SECONDS = 120;

/** The pitch, centred in the view with crowd stands around it. */
export const PITCH = { x: 100, y: 120, width: 1080, height: 560 };
export const GOAL = { mouth: 150, depth: 30, bar: 64 };
export const STAND = { top: 120, bottom: 120, side: 100 };

export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    attack: 1, // attacks the right-hand goal
    shirt: '#e8492f',
    trim: '#ffb03a',
    keeper: '#f5c542',
    text: '#ffffff',
  },
  {
    name: 'Azure Herons',
    short: 'HER',
    attack: -1, // attacks the left-hand goal
    shirt: '#2f7fe8',
    trim: '#9fd0ff',
    keeper: '#b06fd6',
    text: '#ffffff',
  },
];

/** Formation spots, as fractions of the pitch from the team's own goal line. */
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.24 },
  { role: 'DF', x: 0.28, y: 0.76 },
  { role: 'FW', x: 0.55, y: 0.32 },
  { role: 'FW', x: 0.55, y: 0.68 },
];

export const PLAYER = {
  radius: 13,
  speed: 215,
  sprintSpeed: 325,
  control: 26, // how close a player must be to take the ball
  tackle: 19, // how close an opponent must be to win it back
  staminaMax: 100,
  sprintDrain: 34,
  staminaRegen: 16,
};

export const BALL = {
  radius: 8,
  friction: 1.1, // velocity lost per second while rolling
  bounce: 0.6,
  shotSpeed: 820,
  shotRise: 300,
  passSpeed: 560,
  passRise: 110,
  dribble: 16, // ball sits this far ahead of its owner
};

export const AI = {
  pressRadius: 300,
  supportShift: 0.28, // how far teammates drift with the ball
  keeperRange: 62, // how far a keeper strays from the goal line
  diveSpeed: 430,
};

export const GOAL_CELEBRATION = 2.6; // seconds the GOAL! banner stays up

/** How close an attacker gets before shooting: the screenshot autopilot's range,
 * and the Herons' AI range (they shoot from a little further out). */
export const SHOOT_RANGE = 300;
export const AI_SHOOT_RANGE = 360;

/** The crowd: how many dots fill the stands, and how muted their shirts are. */
export const CROWD = { count: 700, saturation: [22, 42], lightness: [36, 56], size: [2.5, 5.5] };

export const PALETTE = {
  backdrop: '#101c13',
  stand: '#1d2b21',
  standEdge: '#2c4032',
  grassA: '#2f9e44',
  grassB: '#2b8f3e',
  line: '#f4f8f4',
  net: '#dfe8df',
  ball: '#f8f8f2',
  panel: '#14261a',
  panelEdge: '#3a5a44',
  text: '#eef4ee',
  muted: '#a8bfae',
  gold: '#f2c94c',
  banner: '#ffb03a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
