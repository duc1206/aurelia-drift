// AURELIA DRIFT — every tuning number, colour and piece of fiction in one place.
// The playfield is a fixed 1280x720 logical viewport; the world itself is a much
// larger sector (WORLD.w x WORLD.h) and the camera follows the ship through it.
export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 3600, height: 2400 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** One mission Sol lasts this many real seconds; the clock is a real decision. */
export const SOL_SECONDS = 60;

export const SHIP = {
  radius: 14,
  thrust: 260,
  thrustUpgrade: 1.35,
  turnRate: 4.4,
  drag: 0.55,
  maxSpeed: 420,
  fuelBurn: 7.5,
  fuelTank: 100,
  tankUpgrade: 60,
  hull: 100,
  scanCost: 0,
  scanCooldown: 6,
  scanRange: 520,
  scanUpgrade: 1.6,
  dockRange: 110,
  harvestCooldown: 20,
};

export const SIGILS_NEEDED = 4;

export const UPGRADES = [
  { id: 'tank', name: 'Fuel Tank Mk II', cost: 40, costAlloy: 0, desc: '+60 max fuel' },
  { id: 'engine', name: 'Ion Engine Mk II', cost: 50, costAlloy: 10, desc: '+35% thrust' },
  { id: 'scanner', name: 'Deep Scanner', cost: 30, costAlloy: 0, costCrystal: 5, desc: '+60% scan range' },
  { id: 'shield', name: 'Ablative Shield', cost: 45, costAlloy: 0, desc: 'Asteroids hurt half as much' },
  { id: 'cargo', name: 'Cargo Racks', cost: 35, costAlloy: 5, desc: '+50% harvest yield' },
];

export const PALETTE = {
  space0: '#04060f',
  space1: '#0a1024',
  nebulaA: '#3b1d5e',
  nebulaB: '#0e3a4d',
  nebulaC: '#5e1d2e',
  star: '#ffd9a0',
  text: '#e8eef7',
  muted: '#93a1b8',
  dim: '#5d6b84',
  panel: 'rgba(8, 14, 30, 0.82)',
  panelEdge: '#2a3a5c',
  accent: '#ffb454',
  cyan: '#6fe3e0',
  green: '#8fe388',
  red: '#ff6b6b',
  gold: '#f2c94c',
  violet: '#c99aff',
};

export const FONT = '"Trebuchet MS", system-ui, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", "Cascadia Code", Consolas, monospace';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'aurelia-drift.best';
export const SAVE_KEY = 'aurelia-drift.save.v1';
