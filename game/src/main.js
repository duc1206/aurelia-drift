// AURELIA DRIFT — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. Screens: title, play, paused, win,
// game over — plus the star chart, the shop and help as overlays.
// ?seed=N fixes the sector. ?shot=start|play|map|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_DISCOVER, EVENT_DOCK, EVENT_FLARE, EVENT_HARVEST, EVENT_HIT,
  EVENT_OVER, EVENT_REFUEL, EVENT_RESCUE, EVENT_SCAN, EVENT_SIGIL, EVENT_WIN,
  createWorld,
} from './world.js';
import {
  ACTION_CHART, ACTION_CONFIRM, ACTION_HELP, ACTION_INTERACT, ACTION_MUTE,
  ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { clearSave, loadGame, readBest, saveBest, saveGame } from './save.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;
const AUTOSAVE_SECONDS = 10;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
let best = readBest();
let saveTimer = 0;

function announce(message) {
  status.textContent = message;
}

function applyLoadedSave(snapshot) {
  if (!snapshot) return;
  const state = world.state;
  state.ship.x = snapshot.ship.x;
  state.ship.y = snapshot.ship.y;
  state.ship.fuel = snapshot.ship.fuel;
  state.ship.hull = snapshot.ship.hull;
  state.cargo = snapshot.cargo;
  state.credits = snapshot.credits;
  state.sigils = snapshot.sigils;
  state.discoveries = snapshot.discoveries;
  state.sol = snapshot.sol;
  state.elapsed = snapshot.elapsed;
  state.score = snapshot.score;
  state.upgrades = snapshot.upgrades || {};
  for (const body of state.bodies) {
    body.scanned = snapshot.scanned.includes(body.id);
    body.sigilTaken = snapshot.sigilsTaken.includes(body.id);
  }
  state.log = snapshot.log || [];
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world, { chart: !!scene.chart, help: !!scene.help });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let chartOpen = false;
  let helpOpen = false;
  let accumulator = 0;
  let last = performance.now();
  let muted = false;

  const input = createInput(canvas, (action) => onAction(action));

  function startGame(fresh = true) {
    if (fresh) {
      world.reset();
      clearSave();
    }
    chartOpen = false;
    helpOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Find four sigils, then reach Aurelia Prime.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    clearSave();
    announce(won
      ? `Home. Score ${world.state.score}. Best ${best}.`
      : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_DISCOVER) audio.discover();
    if (events & EVENT_HARVEST) audio.harvest();
    if (events & (EVENT_DOCK | EVENT_REFUEL)) audio.dock();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_SIGIL) audio.sigil();
    if (events & EVENT_RESCUE) audio.discover();
    if (events & EVENT_FLARE) audio.alarm();
    if (events & EVENT_WIN) { audio.win(); endGame(true); }
    if (events & EVENT_OVER) { audio.hit(); endGame(false); }
  }

  function onAction(action) {
    audio.unlock();
    if (action === ACTION_MUTE) {
      muted = !muted;
      audio.setMuted(muted);
      announce(muted ? 'Sound off.' : 'Sound on.');
      return;
    }
    if (action === ACTION_RESTART) {
      if (screen !== SCREEN_TITLE) startGame(true);
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (action === ACTION_CONFIRM) startGame(true);
      if (action === ACTION_HELP) { helpOpen = !helpOpen; }
      return;
    }
    if (screen === SCREEN_WIN || screen === SCREEN_OVER) {
      if (action === ACTION_CONFIRM) startGame(true);
      return;
    }
    if (action === ACTION_PAUSE) {
      if (world.state.shopOpen) { world.state.shopOpen = false; return; }
      screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (action === ACTION_CHART) {
      chartOpen = !chartOpen;
      helpOpen = false;
      audio.click();
      return;
    }
    if (action === ACTION_HELP) {
      helpOpen = !helpOpen;
      chartOpen = false;
      return;
    }
    if (chartOpen || helpOpen) return;
    if (action === ACTION_SCAN) handleEvents(world.doScan());
    if (action === ACTION_INTERACT) {
      const rescued = world.rescuePod();
      if (rescued) { handleEvents(rescued); return; }
      handleEvents(world.interact());
    }
  }

  // Shop keys are read on keydown directly: 1–5 buy, R refuel, P repair, G sell.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_PLAY || !world.state.shopOpen) return;
    const key = event.key.toLowerCase();
    const upgradeIds = ['tank', 'engine', 'scanner', 'shield', 'cargo'];
    if (['1', '2', '3', '4', '5'].includes(key)) {
      handleEvents(world.buyUpgrade(upgradeIds[Number(key) - 1]));
    } else if (key === 'r') {
      handleEvents(world.refuel());
    } else if (key === 'p') {
      handleEvents(world.repair());
    }
  });
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_PLAY || world.state.shopOpen) return;
    if (event.key.toLowerCase() === 'g') handleEvents(world.sellCargo());
  });

  function clickToWorld(click) {
    const cam = renderer.cameraFor(world.state);
    return { x: click.x + cam.x, y: click.y + cam.y };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY && !chartOpen && !helpOpen) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const click = input.takeClick();
        if (click) {
          const target = clickToWorld(click);
          let body = null;
          let bestD = 70;
          for (const b of world.state.bodies) {
            const d = Math.hypot(b.x - target.x, b.y - target.y);
            if (d < bestD) { bestD = d; body = b; }
          }
          world.state.navTarget = body ? { x: body.x, y: body.y } : target;
          audio.click();
        }
        const events = world.step(STEP, input.held);
        audio.setThrust(world.state.ship.thrusting && !muted);
        handleEvents(events);
        saveTimer += STEP;
        if (saveTimer >= AUTOSAVE_SECONDS) {
          saveTimer = 0;
          saveGame(world.state);
        }
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      input.takeClick();
      audio.setThrust(false);
    }
    renderer.draw(world.state, screen, best, world, { chart: chartOpen, help: helpOpen });
  }

  // A saved run waits on the title screen: Enter starts fresh, C continues it.
  const saved = loadGame();
  if (saved && saved.sigils > 0) {
    announce('A saved run is waiting. Press Enter for a new run.');
    const onKey = (event) => {
      if (event.key.toLowerCase() === 'c' && screen === SCREEN_TITLE) {
        applyLoadedSave(saved);
        window.removeEventListener('keydown', onKey);
        startGame(false);
      }
    };
    window.addEventListener('keydown', onKey);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
