// AURELIA DRIFT — the sector itself: every body worth reaching, the ship, the
// resources, the clock and the log. No drawing and no browser in here: step()
// advances one fixed step and returns what happened as bit flags, so the caller
// (main.js) can play sounds and toasts without the world knowing about them.
import { SHIP, SIGILS_NEEDED, SOL_SECONDS, UPGRADES, WORLD } from './config.js';
import { floatIn, intIn, pick } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_DISCOVER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_DOCK = 8;
export const EVENT_HIT = 16;
export const EVENT_SIGIL = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;
export const EVENT_RESCUE = 256;
export const EVENT_FLARE = 512;
export const EVENT_REFUEL = 1024;

export const KIND_STAR = 'star';
export const KIND_PLANET = 'planet';
export const KIND_STATION = 'station';
export const KIND_ANOMALY = 'anomaly';
export const KIND_GOAL = 'goal';

// --- The sector's bodies: name, kind, colour, what it gives, one line of fiction. ---
const BODY_DEFS = [
  { name: 'Solas', kind: KIND_STAR, x: 1800, y: 1200, r: 130, colour: '#ffd9a0', glow: '#ff9d45', blurb: 'The sector star. Skim its corona to scoop fuel — mind the heat.' },
  { name: 'Haven Ring', kind: KIND_STATION, x: 620, y: 560, r: 52, colour: '#6fe3e0', blurb: 'Orbital market. Refuel, repair, buy upgrades.' },
  { name: 'Tessell Dock', kind: KIND_STATION, x: 3050, y: 620, r: 48, colour: '#6fe3e0', blurb: 'A quiet dock above the rust belts. Same prices, fewer crowds.' },
  { name: 'Ember Anchorage', kind: KIND_STATION, x: 2980, y: 1960, r: 48, colour: '#6fe3e0', blurb: 'Last fuel before the far dark. Stock up here.' },
  { name: 'Ferrum', kind: KIND_PLANET, x: 1150, y: 620, r: 62, colour: '#c96f4a', resource: 'alloy', yield: 6, blurb: 'Rust-red forge world. Rich in alloys.' },
  { name: 'Verdant', kind: KIND_PLANET, x: 2350, y: 480, r: 70, colour: '#5dbb6a', resource: 'bio', yield: 5, blurb: 'A green breathing world. Bio-samples fetch good credits.' },
  { name: 'Glaciem', kind: KIND_PLANET, x: 520, y: 1560, r: 58, colour: '#a8d8ea', resource: 'ice', yield: 6, blurb: 'Ice fields. Melted down, ice is fuel.' },
  { name: 'Crystalis', kind: KIND_PLANET, x: 1750, y: 2050, r: 55, colour: '#c99aff', resource: 'crystal', yield: 4, blurb: 'Singing crystal caverns. Xenocrystals grow here.' },
  { name: 'Aurum', kind: KIND_PLANET, x: 3180, y: 1330, r: 66, colour: '#f2c94c', resource: 'credits', yield: 45, blurb: 'Gilded trade world. Sell cargo here for credits.' },
  { name: 'Umbra', kind: KIND_PLANET, x: 950, y: 2050, r: 60, colour: '#7a6fd0', resource: 'data', yield: 5, blurb: 'A twilight world of old archives. Data caches everywhere.' },
  { name: 'Whisper Nebula', kind: KIND_ANOMALY, x: 1450, y: 950, r: 74, colour: '#ff8fd0', blurb: 'The nebula hums a tune no one taught it. Something sleeps inside.' },
  { name: 'Derelict Ark', kind: KIND_ANOMALY, x: 2650, y: 1500, r: 58, colour: '#b8c4d4', blurb: 'A generation ship, dark for 200 years. Its log core is intact.' },
  { name: 'Singing Monolith', kind: KIND_ANOMALY, x: 700, y: 1050, r: 46, colour: '#8fe388', blurb: 'A black slab that sings in prime numbers. It is listening back.' },
  { name: 'Timeworn Gate', kind: KIND_ANOMALY, x: 2250, y: 1750, r: 62, colour: '#ffb454', blurb: 'A ring older than the sector. Its dials still turn, slowly.' },
  { name: 'Aurelia Prime', kind: KIND_GOAL, x: 1800, y: 300, r: 84, colour: '#6fe3e0', blurb: 'The lost homeworld. Sealed until all four sigils are found.' },
];

const RESOURCE_LABEL = {
  alloy: 'Alloys', crystal: 'Xenocrystals', data: 'Data', ice: 'Ice', bio: 'Bio-samples', credits: 'Credits',
};

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const bodies = BODY_DEFS.map((def, index) => ({
    ...def,
    id: index,
    scanned: def.kind === KIND_STAR || def.kind === KIND_STATION,
    visited: false,
    harvestTimer: 0,
    sigilTaken: false,
    ring: random() < 0.45,
    ringTilt: floatIn(random, -0.4, 0.4),
    moons: def.kind === KIND_PLANET ? intIn(random, 0, 2) : 0,
    seed: random(),
  }));

  // Two asteroid belts: drifting rocks that hurt on impact.
  const rocks = [];
  const beltCentres = [{ x: 1500, y: 1650, rx: 620, ry: 150 }, { x: 2600, y: 1000, rx: 520, ry: 130 }];
  for (const belt of beltCentres) {
    for (let i = 0; i < 42; i += 1) {
      const a = random() * Math.PI * 2;
      rocks.push({
        x: belt.x + Math.cos(a) * belt.rx * (0.55 + random() * 0.45),
        y: belt.y + Math.sin(a) * belt.ry * (0.55 + random() * 0.45),
        r: floatIn(random, 7, 20),
        vx: floatIn(random, -9, 9),
        vy: floatIn(random, -7, 7),
        rot: random() * Math.PI * 2,
        spin: floatIn(random, -0.4, 0.4),
        verts: Array.from({ length: 8 }, () => floatIn(random, 0.72, 1.15)),
      });
    }
  }

  // Background stars, three parallax layers, fixed by the seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 110 - layer * 25; i += 1) {
      stars.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: floatIn(random, 0.6, 1.4 + layer * 0.5), layer, tw: random() * Math.PI * 2 });
    }
  }
  const nebulae = [];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: floatIn(random, 260, 520), hue: pick(random, ['#3b1d5e', '#0e3a4d', '#5e1d2e', '#1d3a5e']) });
  }

  const ship = {
    x: 620, y: 760, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: SHIP.fuelTank, hull: SHIP.hull, thrusting: false, invulnerable: 0,
  };
  const cargo = { alloy: 0, crystal: 0, data: 0, ice: 0, bio: 0 };
  const state = {
    ship, bodies, rocks, stars, nebulae,
    cargo, credits: 60,
    sigils: 0, discoveries: 0,
    elapsed: 0, sol: 1, solClock: 0,
    scanTimer: 0, scanPulse: null,
    navTarget: null,
    log: [],
    pods: [],
    podTimer: 55,
    flareTimer: 95, flare: null,
    shopOpen: false,
    upgrades: {},
    toast: null, toastTimer: 0,
    won: false, over: false, overReason: '',
    score: 0,
  };

  function log(kind, text) {
    state.log.push({ sol: state.sol, text, kind });
    if (state.log.length > 40) state.log.shift();
  }

  function maxFuel() {
    return SHIP.fuelTank + (state.upgrades.tank ? SHIP.tankUpgrade : 0);
  }

  function thrustPower() {
    return SHIP.thrust * (state.upgrades.engine ? SHIP.thrustUpgrade : 1);
  }

  function scanRange() {
    return SHIP.scanRange * (state.upgrades.scanner ? SHIP.scanUpgrade : 1);
  }

  function reset() {
    ship.x = 620; ship.y = 760; ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2;
    ship.fuel = SHIP.fuelTank; ship.hull = SHIP.hull; ship.invulnerable = 0; ship.thrusting = false;
    for (const body of bodies) {
      body.scanned = body.kind === KIND_STAR || body.kind === KIND_STATION;
      body.visited = false; body.harvestTimer = 0; body.sigilTaken = false;
    }
    state.cargo = { alloy: 0, crystal: 0, data: 0, ice: 0, bio: 0 };
    state.credits = 60; state.sigils = 0; state.discoveries = 0;
    state.elapsed = 0; state.sol = 1; state.solClock = 0;
    state.scanTimer = 0; state.scanPulse = null; state.navTarget = null;
    state.log = []; state.pods = []; state.podTimer = 55;
    state.flareTimer = 95; state.flare = null;
    state.shopOpen = false; state.upgrades = {};
    state.toast = null; state.toastTimer = 0;
    state.won = false; state.over = false; state.overReason = '';
    state.score = 0;
    log('info', 'Launch from Haven Ring. Chart the sector, find 4 sigils, reach Aurelia Prime.');
    log('info', 'WASD thrust · E scan · F dock/harvest · Tab star chart · click a world to fly to it.');
  }

  function nearestBody(maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const body of bodies) {
      const d = distance(ship.x, ship.y, body.x, body.y) - body.r;
      if (d < bestD) { bestD = d; best = body; }
    }
    return best;
  }

  function doScan() {
    if (state.scanTimer > 0) return 0;
    state.scanTimer = SHIP.scanCooldown;
    state.scanPulse = { x: ship.x, y: ship.y, r: 0, max: scanRange() };
    let found = 0;
    let events = EVENT_SCAN;
    for (const body of bodies) {
      if (body.scanned) continue;
      if (distance(ship.x, ship.y, body.x, body.y) <= scanRange() + body.r) {
        body.scanned = true;
        found += 1;
        state.discoveries += 1;
        if (body.kind === KIND_ANOMALY) {
          log('discover', `SCAN: ${body.name} — an anomaly! Fly close and press F to claim its sigil.`);
        } else if (body.kind === KIND_GOAL) {
          log('discover', `SCAN: ${body.name} — the lost homeworld, sealed behind ${SIGILS_NEEDED} sigils.`);
        } else {
          log('discover', `SCAN: ${body.name} — ${body.blurb}`);
        }
      }
    }
    if (found > 0) events |= EVENT_DISCOVER;
    else log('info', 'Scan complete. Nothing new in range — fly further out.');
    return events;
  }

  function interact() {
    const body = nearestBody(SHIP.dockRange);
    if (!body) return 0;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 90) {
      log('info', `Too fast to dock at ${body.name} — slow down first.`);
      return 0;
    }
    if (body.kind === KIND_STATION) {
      state.shopOpen = !state.shopOpen;
      log('info', state.shopOpen ? `Docked at ${body.name}. Market open — R refuel, 1–5 buy upgrades.` : `Undocked from ${body.name}.`);
      return EVENT_DOCK;
    }
    if (body.kind === KIND_GOAL) {
      body.scanned = true;
      if (state.sigils >= SIGILS_NEEDED) {
        state.won = true;
        state.score = state.discoveries * 100 + state.credits + Math.round(ship.fuel) + Math.round(ship.hull);
        log('win', 'AURELIA PRIME OPENS. You are home. The Long Dark is charted.');
        return EVENT_WIN;
      }
      log('info', `Aurelia Prime is sealed — ${state.sigils}/${SIGILS_NEEDED} sigils. The anomalies hold the rest.`);
      return 0;
    }
    if (body.kind === KIND_ANOMALY) {
      if (body.sigilTaken) {
        log('info', `${body.name} already gave up its sigil.`);
        return 0;
      }
      body.scanned = true;
      body.sigilTaken = true;
      body.visited = true;
      state.sigils += 1;
      state.discoveries += 1;
      state.score += 250;
      log('sigil', `SIGIL ${state.sigils}/${SIGILS_NEEDED} — ${body.name}: ${body.blurb}`);
      state.toast = `SIGIL ${state.sigils}/${SIGILS_NEEDED} · ${body.name}`;
      state.toastTimer = 3.2;
      return EVENT_SIGIL;
    }
    if (body.kind === KIND_PLANET) {
      if (body.harvestTimer > 0) {
        log('info', `${body.name} is still regrowing — back in ${Math.ceil(body.harvestTimer)}s.`);
        return 0;
      }
      body.harvestTimer = SHIP.harvestCooldown;
      body.visited = true;
      body.scanned = true;
      state.discoveries += 1;
      const mult = state.upgrades.cargo ? 1.5 : 1;
      const amount = Math.round(body.yield * mult);
      if (body.resource === 'credits') {
        state.credits += amount;
        log('harvest', `Traded at ${body.name}: +${amount} credits.`);
      } else if (body.resource === 'ice') {
        ship.fuel = Math.min(maxFuel(), ship.fuel + amount);
        log('harvest', `Melted ice on ${body.name}: +${amount} fuel.`);
      } else {
        state.cargo[body.resource] += amount;
        log('harvest', `Harvested ${body.name}: +${amount} ${RESOURCE_LABEL[body.resource]}.`);
      }
      state.score += 40;
      return EVENT_HARVEST;
    }
    return 0;
  }

  function refuel() {
    const body = nearestBody(SHIP.dockRange);
    if (!body || body.kind !== KIND_STATION) return 0;
    const missing = maxFuel() - ship.fuel;
    if (missing <= 0.5) { log('info', 'Tanks already full.'); return 0; }
    const cost = Math.ceil(missing * 0.6);
    if (state.credits < cost) { log('info', `Refuel costs ${cost} credits — you have ${state.credits}. Sell cargo at Aurum first.`); return 0; }
    state.credits -= cost;
    ship.fuel = maxFuel();
    log('info', `Refuelled at ${body.name}: −${cost} credits, tanks full.`);
    return EVENT_REFUEL;
  }

  function repair() {
    const body = nearestBody(SHIP.dockRange);
    if (!body || body.kind !== KIND_STATION) return 0;
    const missing = SHIP.hull - ship.hull;
    if (missing <= 0.5) { log('info', 'Hull already at 100%.'); return 0; }
    const cost = Math.ceil(missing * 0.5);
    if (state.credits < cost) { log('info', `Repairs cost ${cost} credits — you have ${state.credits}.`); return 0; }
    state.credits -= cost;
    ship.hull = SHIP.hull;
    log('info', `Hull repaired at ${body.name}: −${cost} credits.`);
    return EVENT_DOCK;
  }

  function buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def || state.upgrades[id]) return 0;
    const body = nearestBody(SHIP.dockRange);
    if (!body || body.kind !== KIND_STATION || !state.shopOpen) return 0;
    if (state.credits < def.cost) { log('info', `${def.name} costs ${def.cost} credits — you have ${state.credits}.`); return 0; }
    if (def.costAlloy && state.cargo.alloy < def.costAlloy) { log('info', `${def.name} also needs ${def.costAlloy} alloys.`); return 0; }
    if (def.costCrystal && state.cargo.crystal < def.costCrystal) { log('info', `${def.name} also needs ${def.costCrystal} xenocrystals.`); return 0; }
    state.credits -= def.cost;
    if (def.costAlloy) state.cargo.alloy -= def.costAlloy;
    if (def.costCrystal) state.cargo.crystal -= def.costCrystal;
    state.upgrades[id] = true;
    log('info', `Installed: ${def.name} (${def.desc}).`);
    return EVENT_DOCK;
  }

  function sellCargo() {
    const body = nearestBody(SHIP.dockRange);
    if (!body || body.name !== 'Aurum') return 0;
    const total = state.cargo.alloy * 4 + state.cargo.crystal * 9 + state.cargo.data * 6 + state.cargo.bio * 5 + state.cargo.ice * 2;
    if (total <= 0) { log('info', 'Nothing to sell — harvest a world first.'); return 0; }
    state.cargo = { alloy: 0, crystal: 0, data: 0, ice: 0, bio: 0 };
    state.credits += total;
    log('harvest', `Sold cargo at Aurum: +${total} credits.`);
    return EVENT_HARVEST;
  }

  function rescuePod() {
    const pod = state.pods.find((p) => distance(ship.x, ship.y, p.x, p.y) < 70);
    if (!pod) return 0;
    state.pods = state.pods.filter((p) => p !== pod);
    const reward = intIn(random, 25, 45);
    state.credits += reward;
    state.score += 60;
    log('rescue', `Rescued a drifting surveyor (+${reward} credits). “The far dark is worth it,” she says.`);
    return EVENT_RESCUE;
  }

  function step(dt, input) {
    if (state.won || state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    state.solClock += dt;
    if (state.solClock >= SOL_SECONDS) {
      state.solClock -= SOL_SECONDS;
      state.sol += 1;
      log('info', `Sol ${state.sol} begins. The sector keeps turning.`);
    }
    state.scanTimer = Math.max(0, state.scanTimer - dt);
    ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    state.toastTimer = Math.max(0, state.toastTimer - dt);
    for (const body of bodies) body.harvestTimer = Math.max(0, body.harvestTimer - dt);
    if (state.scanPulse) {
      state.scanPulse.r += dt * 620;
      if (state.scanPulse.r >= state.scanPulse.max) state.scanPulse = null;
    }

    // Distress pods drift in every so often: a rescue is free credits.
    state.podTimer -= dt;
    if (state.podTimer <= 0) {
      state.podTimer = floatIn(random, 65, 95);
      const edge = intIn(random, 0, 3);
      const px = edge === 0 ? 200 : edge === 1 ? WORLD.width - 200 : floatIn(random, 400, WORLD.width - 400);
      const py = edge === 2 ? 200 : edge === 3 ? WORLD.height - 200 : floatIn(random, 400, WORLD.height - 400);
      state.pods.push({ x: px, y: py, vx: floatIn(random, -6, 6), vy: floatIn(random, -6, 6), beacon: 0 });
      log('info', 'DISTRESS SIGNAL — a pod is drifting somewhere in the sector. Find the blinking beacon.');
    }
    for (const pod of state.pods) {
      pod.x += pod.vx * dt; pod.y += pod.vy * dt; pod.beacon += dt;
    }

    // Solar flares: a warning, then a hot zone around the star that cooks the hull.
    state.flareTimer -= dt;
    if (state.flareTimer <= 0 && !state.flare) {
      state.flare = { t: 0, warn: 4 };
      state.flareTimer = floatIn(random, 80, 120);
      log('info', 'SOLAR FLARE WARNING — Solas is about to erupt. Keep clear of the star.');
      events |= EVENT_FLARE;
    }
    if (state.flare) {
      state.flare.t += dt;
      if (state.flare.t > state.flare.warn + 6) state.flare = null;
    }

    // --- Steering: keyboard thrust turns the ship; a clicked target autopilots. ---
    let thrusting = false;
    if (input.left) ship.angle -= 4.4 * dt;
    if (input.right) ship.angle += 4.4 * dt;
    if (state.navTarget) {
      const target = state.navTarget;
      const d = distance(ship.x, ship.y, target.x, target.y);
      if (d < 60) {
        state.navTarget = null;
      } else {
        const want = Math.atan2(target.y - ship.y, target.x - ship.x);
        let diff = want - ship.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ship.angle += Math.max(-3.2 * dt, Math.min(3.2 * dt, diff));
        if (Math.abs(diff) < 0.9 && ship.fuel > 0) thrusting = true;
      }
    }
    if ((input.up || input.thrust) && ship.fuel > 0) thrusting = true;
    if (thrusting && ship.fuel > 0) {
      const power = thrustPower();
      ship.vx += Math.cos(ship.angle) * power * dt;
      ship.vy += Math.sin(ship.angle) * power * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    }
    ship.thrusting = thrusting;
    if (input.down) { ship.vx *= (1 - 2.2 * dt); ship.vy *= (1 - 2.2 * dt); }

    // Drag + speed cap, then move and bounce softly off the sector edge.
    ship.vx *= (1 - SHIP.drag * dt);
    ship.vy *= (1 - SHIP.drag * dt);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) { ship.vx *= SHIP.maxSpeed / speed; ship.vy *= SHIP.maxSpeed / speed; }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // Star gravity + heat: a slingshot if you are careful, a burn if you are not.
    const star = bodies[0];
    const dStar = distance(ship.x, ship.y, star.x, star.y);
    if (dStar > star.r + 30) {
      const pull = 26000 / (dStar * dStar);
      ship.vx += ((star.x - ship.x) / dStar) * pull * dt * 60;
      ship.vy += ((star.y - ship.y) / dStar) * pull * dt * 60;
    }
    const flaring = state.flare && state.flare.t > state.flare.warn;
    if (dStar < star.r + 190) {
      const heat = flaring ? 14 : 6;
      ship.hull -= heat * dt;
      if (ship.invulnerable <= 0) ship.invulnerable = 0.4;
      // Scoop fuel from the corona while you burn.
      ship.fuel = Math.min(maxFuel(), ship.fuel + 9 * dt);
      if (Math.random() < dt * 0.5) log('info', 'Scooping plasma from Solas — fuel rising, hull cooking.');
    }

    // Asteroids drift, spin, and hurt on impact.
    for (const rock of rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.spin * dt;
      if (rock.x < 0) rock.x += WORLD.width;
      if (rock.x > WORLD.width) rock.x -= WORLD.width;
      if (rock.y < 0) rock.y += WORLD.height;
      if (rock.y > WORLD.height) rock.y -= WORLD.height;
      if (ship.invulnerable <= 0 && distance(ship.x, ship.y, rock.x, rock.y) < rock.r + SHIP.radius) {
        const dmg = state.upgrades.shield ? 6 : 12;
        ship.hull -= dmg;
        ship.invulnerable = 1;
        ship.vx += (ship.x - rock.x) * 2.2;
        ship.vy += (ship.y - rock.y) * 2.2;
        log('info', `Asteroid strike! Hull −${dmg}.`);
        events |= EVENT_HIT;
      }
    }

    if (ship.hull <= 0) {
      ship.hull = 0;
      state.over = true;
      state.overReason = 'Hull breached — the Drift claims another ship.';
      log('info', state.overReason);
      return events | EVENT_OVER;
    }
    if (ship.fuel <= 0 && speed < 12) {
      const near = nearestBody(SHIP.dockRange + 40);
      if (!near || (near.kind !== KIND_STATION && near.kind !== KIND_PLANET)) {
        state.over = true;
        state.overReason = 'Out of fuel, adrift in the dark. No one heard the beacon.';
        log('info', state.overReason);
        return events | EVENT_OVER;
      }
    }
    return events;
  }

  reset();
  return {
    state, reset, step, doScan, interact, refuel, repair, buyUpgrade, sellCargo,
    rescuePod, nearestBody, maxFuel, scanRange,
    resourceLabel: (key) => RESOURCE_LABEL[key] ?? key,
  };
}
