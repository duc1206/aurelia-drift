// Best score and a mid-run save, kept in this browser only. A save is a plain
// snapshot of the numbers that define a run; loading one restores them exactly.
import { BEST_KEY, SAVE_KEY } from './config.js';

export function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

export function saveGame(state) {
  try {
    const snapshot = {
      ship: { x: state.ship.x, y: state.ship.y, fuel: state.ship.fuel, hull: state.ship.hull },
      cargo: state.cargo,
      credits: state.credits,
      sigils: state.sigils,
      discoveries: state.discoveries,
      sol: state.sol,
      elapsed: state.elapsed,
      score: state.score,
      upgrades: state.upgrades,
      scanned: state.bodies.filter((b) => b.scanned).map((b) => b.id),
      sigilsTaken: state.bodies.filter((b) => b.sigilTaken).map((b) => b.id),
      log: state.log.slice(-20),
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot));
  } catch {
    // A failed save never stops the game.
  }
}

export function loadGame() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear.
  }
}
