// Every tuning number, name and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. The mountain is nine regions high: region 1 is the
// base camp at 1200 m, region 9 the summit at 4260 m.

export const FIELD = { width: 1280, height: 720 };

/** Map size of one region, in ASCII cells. */
export const MAP = { width: 56, height: 26 };

/** Cell size in logical pixels: the map is 56*16 wide and 26*20 tall. */
export const CELL = { width: 16, height: 20 };
export const MAP_ORIGIN = { x: 8, y: 8 };
/** Right-hand panel: quest, clue, gear, vitals and log. */
export const PANEL = { x: 912, width: 360 };
/** Bottom strip: controls, hints and the credits line. */
export const FOOTER_Y = 540;

export const PLAYER = {
  maxHp: 20,
  maxWarmth: 100,
  attack: 4,
  torchBonus: 2,
  startHerbs: 1,
  startRations: 1,
  startStones: 2,
};

/** HP and warmth each healing item restores. */
export const HERB_HEAL = 8;
export const RATION_WARMTH = 20;
export const RATION_HEAL = 2;

export const REGIONS = [
  { name: 'Base Camp', altitude: 1200 },
  { name: 'Pinewood Steps', altitude: 1540 },
  { name: 'The Old Shrine', altitude: 1880 },
  { name: 'Goat Crags', altitude: 2220 },
  { name: 'The Chasm', altitude: 2560 },
  { name: 'The Icefall', altitude: 2900 },
  { name: 'Wraith Hollow', altitude: 3240 },
  { name: 'The High Scree', altitude: 3580 },
  { name: 'The Summit', altitude: 4260 },
];

export const QUESTS = {
  relic: {
    key: 'relic',
    name: 'RECOVER THE RELIC',
    goal: 'Carry the Sunstone Idol down from the Summit Shrine.',
    clue: 'The Idol sleeps where the white stone stands, past the icefall — bring a rope for the chasm, and crampons for the ice.',
    rumor: 'A traveller swears the Idol is buried in an old mine in Region 3. He is wrong.',
  },
  curse: {
    key: 'curse',
    name: 'BREAK THE CURSE',
    goal: 'Light the 3 braziers — Goat Crags, the Icefall, the Summit — with a torch.',
    clue: 'The old fire wakes only for a torch. Three braziers burn where the white stone stands: the crags, the icefall, the summit.',
    rumor: 'A traveller swears the curse breaks if you smash the braziers. He is wrong.',
  },
  beast: {
    key: 'beast',
    name: 'DRIVE OUT THE BEAST',
    goal: 'Drive the White Beast from the Summit. It fears fire: a torch in hand.',
    clue: 'The Beast fears fire and will not stand against a torch. Wound it three times with flame and it flees the mountain.',
    rumor: 'A traveller swears the Beast is tame if you feed it rations. He is wrong.',
  },
};

/** Gear, in the order the pass teaches it. Each gates one danger. */
export const GEAR = {
  rope: { glyph: 'r', name: 'rope', gates: 'the chasm (Region 5)' },
  torch: { glyph: 'f', name: 'torch', gates: 'wraiths, braziers, the Beast' },
  crampons: { glyph: 'c', name: 'crampons', gates: 'the icefall (Region 6)' },
  cloak: { glyph: 'w', name: 'warm cloak', gates: 'the storm on the way back' },
  pickaxe: { glyph: 'x', name: 'pickaxe', gates: 'avalanche rubble' },
};

/** Enemies: hp, damage, and the tactic that beats them. */
export const ENEMIES = {
  goat: { glyph: 'G', name: 'mountain goat', hp: 6, damage: 2, tactic: 'It charges straight — sidestep!' },
  bat: { glyph: 'b', name: 'cave bat', hp: 3, damage: 1, tactic: 'It flits at random — wait for it to come to you.' },
  wraith: { glyph: 'W', name: 'snow wraith', hp: 8, damage: 2, tactic: 'It drinks your warmth. A torch keeps it at bay.' },
  troll: { glyph: 'T', name: 'rock troll', hp: 16, damage: 3, tactic: 'It blocks the trail. Fight, sneak, climb around, or lure it off.' },
  beast: { glyph: 'B', name: 'the White Beast', hp: 18, damage: 6, tactic: 'It fears fire: wound it 3 times with a torch and it flees.' },
};

export const SCORE = {
  quest: 1000,
  returned: 500,
  kill: 25,
  gear: 40,
  brazier: 100,
  hpEach: 10,
};

export const PALETTE = {
  backdrop: '#0b101c',
  panel: '#141b2c',
  panelEdge: '#2a3550',
  text: '#e8e4d8',
  muted: '#9aa3b5',
  gold: '#f2c94c',
  hp: '#e5534b',
  warm: '#f28c38',
  mapBg: '#0e1420',
  wall: '#5b6b84',
  trail: '#8a7a5c',
  scree: '#7d7468',
  snow: '#dfe9f2',
  ice: '#6fc3df',
  stream: '#3b82f6',
  chasm: '#05070c',
  pine: '#3f7a4e',
  rubble: '#9a8c7a',
  gate: '#f2c94c',
  home: '#7ee787',
  shrine: '#f2c94c',
  brazier: '#f28c38',
  clue: '#c792ea',
  player: '#ffd60a',
  goat: '#d8b25c',
  bat: '#a78bfa',
  wraith: '#7dd3fc',
  troll: '#e07840',
  beast: '#f8fafc',
  gear: '#4ade80',
  herb: '#4ade80',
  ration: '#f2c94c',
  stone: '#b8c0cc',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'when-the-mountain-calls.best';
