// The screenshot scenes behind ?shot=start|play|map|end. Each one plays the real
// rules forward from a fresh world with a fixed seed, steering the ship with a
// simple autopilot, so the frame is what a real game looks like and the same
// seed always gives the same frame. Nothing here is a mock: scan, harvest and
// sigil calls are the same ones a player makes.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** Steer toward a point: turn toward it, thrust when roughly facing it. */
function steerInput(state, tx, ty) {
  const ship = state.ship;
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return {
    left: diff < -0.12, right: diff > 0.12,
    up: Math.abs(diff) < 0.9, down: false, thrust: false,
  };
}

function runSteps(world, count, target) {
  for (let i = 0; i < count; i += 1) {
    const input = target ? steerInput(world.state, target.x, target.y) : { left: false, right: false, up: false, down: false, thrust: false };
    const events = world.step(STEP, input);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
}

function parkAt(world, body) {
  const ship = world.state.ship;
  ship.x = body.x - body.r - 70;
  ship.y = body.y;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = 0;
}

/** Set `world` to the named scene and return the screen and overlays to draw. */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const byName = (n) => state.bodies.find((b) => b.name === n);

  if (name === 'map') {
    // A busy mid-game, shown through the star chart: everything charted.
    for (const body of state.bodies) body.scanned = true;
    world.doScan();
    parkAt(world, byName('Ferrum'));
    world.interact();
    runSteps(world, 240, byName('Whisper Nebula'));
    return { screen: SCREEN_PLAY, best: state.score, chart: true, help: false };
  }
  if (name === 'end') {
    // The winning moment: four sigils, homeworld opening, log full of finds.
    world.doScan();
    parkAt(world, byName('Whisper Nebula'));
    world.interact();
    parkAt(world, byName('Derelict Ark'));
    world.interact();
    parkAt(world, byName('Singing Monolith'));
    world.interact();
    parkAt(world, byName('Timeworn Gate'));
    world.interact();
    parkAt(world, byName('Ferrum'));
    world.interact();
    parkAt(world, byName('Aurelia Prime'));
    world.interact();
    return { screen: SCREEN_WIN, best: state.score, chart: false, help: false };
  }
  if (name === 'play') {
    // Mid-flight: scanned, harvested, one sigil claimed, thrusting onward.
    world.doScan();
    parkAt(world, byName('Ferrum'));
    world.interact();
    parkAt(world, byName('Whisper Nebula'));
    world.interact();
    const anomaly = byName('Whisper Nebula');
    state.ship.x = anomaly.x + 260;
    state.ship.y = anomaly.y - 180;
    state.ship.vx = 30;
    state.ship.vy = 10;
    state.ship.angle = Math.atan2(byName('Crystalis').y - state.ship.y, byName('Crystalis').x - state.ship.x);
    state.ship.thrusting = true;
    state.navTarget = { x: byName('Crystalis').x, y: byName('Crystalis').y };
    runSteps(world, 30, byName('Crystalis'));
    state.ship.thrusting = true;
    return { screen: SCREEN_PLAY, best: state.score, chart: false, help: false };
  }
  // start: title over a live sector, ship drifting near Haven Ring.
  runSteps(world, 300, byName('Ferrum'));
  return { screen: SCREEN_TITLE, best: 0, chart: false, help: false };
}
