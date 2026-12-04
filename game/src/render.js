// AURELIA DRIFT — everything the eye sees, drawn on one canvas: the nebula
// sector, the planets and stations, the ship with its thrust flame, the HUD
// (resources, objective, minimap, discovery log), the star chart, the shop,
// and the title / pause / win / game-over screens. The camera follows the ship.
import { FONT, FONT_MONO, PALETTE, SHIP, SIGILS_NEEDED, VIEW, WORLD } from './config.js';
import { KIND_ANOMALY, KIND_GOAL, KIND_PLANET, KIND_STAR, KIND_STATION } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const LOG_COLOURS = {
  info: PALETTE.muted, discover: PALETTE.cyan, harvest: PALETTE.green,
  sigil: PALETTE.gold, rescue: PALETTE.violet, win: PALETTE.gold,
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const particles = [];
  let time = 0;

  function cameraFor(state) {
    const ship = state.ship;
    const scale = 1;
    let x = ship.x - VIEW.width / 2;
    let y = ship.y - VIEW.height / 2;
    x = Math.max(0, Math.min(WORLD.width - VIEW.width, x));
    y = Math.max(0, Math.min(WORLD.height - VIEW.height, y));
    return { x, y, scale };
  }

  function drawBackground(state, cam) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, PALETTE.space1);
    g.addColorStop(1, PALETTE.space0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const neb of state.nebulae) {
      const sx = neb.x - cam.x;
      const sy = neb.y - cam.y;
      if (sx < -neb.r || sx > VIEW.width + neb.r || sy < -neb.r || sy > VIEW.height + neb.r) continue;
      const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
      rg.addColorStop(0, neb.hue + '55');
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(sx - neb.r, sy - neb.r, neb.r * 2, neb.r * 2);
    }
    for (const star of state.stars) {
      const par = 1 - star.layer * 0.22;
      const sx = star.x * par - cam.x * par;
      const sy = star.y * par - cam.y * par;
      const wx = ((sx % WORLD.width) + WORLD.width) % WORLD.width;
      const wy = ((sy % WORLD.height) + WORLD.height) % WORLD.height;
      if (wx < 0 || wx > VIEW.width || wy < 0 || wy > VIEW.height) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + star.tw);
      ctx.globalAlpha = tw * (0.5 + star.layer * 0.2);
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(wx, wy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(body, cam, t) {
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    const pulse = body.kind === KIND_ANOMALY ? 1 + 0.06 * Math.sin(t * 2.4) : 1;
    const r = body.r * pulse;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 2.1);
    glow.addColorStop(0, body.colour + '30');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 2.1, sy - r * 2.1, r * 4.2, r * 4.2);
    if (body.ring) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(body.ringTilt);
      ctx.strokeStyle = body.colour + '88';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.55, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const grad = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, body.colour);
    grad.addColorStop(1, '#0a0d18');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // Surface speckle: deterministic dots from the body's seed.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 9; i += 1) {
      const a = body.seed * 40 + i * 2.4;
      const d = ((body.seed * 91 + i * 37) % 100) / 100 * r * 0.8;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d * 0.7, r * (0.08 + (i % 3) * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.ellipse(sx - r * 0.3, sy - r * 0.45, r * 0.5, r * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    for (let m = 0; m < body.moons; m += 1) {
      const ma = t * 0.25 + m * 2.2 + body.seed * 6;
      ctx.fillStyle = '#c8d2e0';
      ctx.beginPath();
      ctx.arc(sx + Math.cos(ma) * (r + 26), sy + Math.sin(ma) * (r + 26), 5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBodyLabel(body, sx, sy - r - 12);
  }

  function drawStation(body, cam, t) {
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.15);
    ctx.strokeStyle = body.colour;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#8fa8c8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * body.r * 0.7, Math.sin(a) * body.r * 0.7);
      ctx.lineTo(Math.cos(a) * body.r, Math.sin(a) * body.r);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#e8f6ff';
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#123';
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    drawBodyLabel(body, sx, sy - body.r - 14);
  }

  function drawStar(body, cam, t) {
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    const flicker = 1 + 0.03 * Math.sin(t * 3.1);
    const glow = ctx.createRadialGradient(sx, sy, body.r * 0.4, sx, sy, body.r * 2.6);
    glow.addColorStop(0, '#fff3c9');
    glow.addColorStop(0.35, '#ffb454aa');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - body.r * 2.6, sy - body.r * 2.6, body.r * 5.2, body.r * 5.2);
    const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, body.r * flicker);
    grad.addColorStop(0, '#fffbe8');
    grad.addColorStop(0.6, '#ffd9a0');
    grad.addColorStop(1, '#ff7a2e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, body.r * flicker, 0, Math.PI * 2);
    ctx.fill();
    drawBodyLabel(body, sx, sy - body.r - 16);
  }

  function drawAnomaly(body, cam, t) {
    drawPlanet(body, cam, t);
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    ctx.strokeStyle = `rgba(255,143,208,${0.5 + 0.4 * Math.sin(t * 2.4)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.arc(sx, sy, body.r + 16 + 4 * Math.sin(t * 2.4), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawGoal(body, cam, t) {
    drawPlanet(body, cam, t);
    const sx = body.x - cam.x;
    const sy = body.y - cam.y;
    ctx.strokeStyle = 'rgba(111,227,224,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, body.r + 14, t * 0.4, t * 0.4 + Math.PI * 1.5);
    ctx.stroke();
  }

  function drawBodyLabel(body, sx, sy) {
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = body.scanned ? PALETTE.text : PALETTE.muted;
    const label = body.scanned ? body.name : '???  ·  unscanned';
    ctx.fillText(label, sx, sy);
    if (body.kind === KIND_ANOMALY && body.sigilTaken) {
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('✓ SIGIL CLAIMED', sx, sy + 15);
    }
    if (body.kind === KIND_GOAL) {
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillText('SEALED — needs 4 sigils', sx, sy + 15);
    }
  }

  function drawRocks(state, cam) {
    ctx.fillStyle = '#8d97a8';
    ctx.strokeStyle = '#5d6b84';
    ctx.lineWidth = 1.5;
    for (const rock of state.rocks) {
      const sx = rock.x - cam.x;
      const sy = rock.y - cam.y;
      if (sx < -30 || sx > VIEW.width + 30 || sy < -30 || sy > VIEW.height + 30) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.rot);
      ctx.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const a = (i / rock.verts.length) * Math.PI * 2;
        const rr = rock.r * rock.verts[i];
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPods(state, cam, t) {
    for (const pod of state.pods) {
      const sx = pod.x - cam.x;
      const sy = pod.y - cam.y;
      if (sx < -40 || sx > VIEW.width + 40 || sy < -40 || sy > VIEW.height + 40) continue;
      const blink = Math.sin(pod.beacon * 5) > 0;
      ctx.fillStyle = blink ? '#ff5d5d' : '#7a2e2e';
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffb454';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb454';
      ctx.fillText('DISTRESS POD — press F nearby', sx, sy - 18);
    }
  }

  function drawShip(state, cam) {
    const ship = state.ship;
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    if (ship.thrusting) {
      for (let i = 0; i < 3; i += 1) {
        particles.push({
          x: sx - Math.cos(ship.angle) * 16, y: sy - Math.sin(ship.angle) * 16,
          vx: -Math.cos(ship.angle) * 120 + (Math.random() - 0.5) * 60,
          vy: -Math.sin(ship.angle) * 120 + (Math.random() - 0.5) * 60,
          life: 0.45, max: 0.45, size: 3.5, colour: '#ffb454',
        });
      }
    }
    if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Hull: a long dart silhouette you can pick out at a glance.
    ctx.fillStyle = '#dfe9ff';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 12);
    ctx.lineTo(5, 8);
    ctx.lineTo(0, 12);
    ctx.lineTo(-5, 8);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a6ea8';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(5, 6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6fe3e0';
    ctx.beginPath();
    ctx.arc(0, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    if (ship.thrusting) {
      ctx.fillStyle = '#ff9d45';
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(0, 12 + 16 + Math.random() * 10);
      ctx.lineTo(6, 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Nav line to the clicked target.
    if (state.navTarget) {
      ctx.strokeStyle = 'rgba(111,227,224,0.55)';
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(state.navTarget.x - cam.x, state.navTarget.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(state.navTarget.x - cam.x, state.navTarget.y - cam.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.life / p.max), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawScanPulse(state, cam) {
    const pulse = state.scanPulse;
    if (!pulse) return;
    const sx = pulse.x - cam.x;
    const sy = pulse.y - cam.y;
    ctx.strokeStyle = `rgba(111,227,224,${Math.max(0, 1 - pulse.r / pulse.max)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, pulse.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(111,227,224,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, pulse.r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, colour, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${label} ${value}`, x + 6, y + h - 4);
  }

  function drawHud(state, world) {
    const ship = state.ship;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 46);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.lineTo(VIEW.width, 46);
    ctx.stroke();
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('✦ AURELIA DRIFT', 12, 19);
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`SOL ${state.sol}  ·  SIGILS ${state.sigils}/${SIGILS_NEEDED}  ·  FOUND ${state.discoveries}`, 12, 36);
    bar(300, 8, 170, 15, ship.fuel / world.maxFuel(), PALETTE.accent, 'FUEL', `${Math.round(ship.fuel)}/${world.maxFuel()}`);
    bar(300, 26, 170, 15, ship.hull / SHIP.hull, ship.hull > 35 ? PALETTE.green : PALETTE.red, 'HULL', `${Math.round(ship.hull)}%`);
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    const c = state.cargo;
    ctx.fillText(`◈ ${state.credits} cr   ▣ ${c.alloy} alloy   ✦ ${c.crystal} xtal   ◇ ${c.data} data   ❄ ${c.ice} ice   ❀ ${c.bio} bio`, 490, 20);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('E scan · F dock/harvest · Tab chart · click a world to fly there', 490, 37);
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    if (state.scanTimer > 0) {
      ctx.fillStyle = PALETTE.dim;
      ctx.fillText(`scan ${state.scanTimer.toFixed(0)}s`, 1268, 20);
    } else {
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillText('scan READY [E]', 1268, 20);
    }
    ctx.textAlign = 'left';
    drawMinimap(state);
    drawLog(state);
    if (state.toast && state.toastTimer > 0) {
      ctx.font = `700 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const w = ctx.measureText(state.toast).width + 36;
      ctx.fillRect(VIEW.width / 2 - w / 2, 64, w, 40);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(state.toast, VIEW.width / 2, 91);
    }
    if (state.flare && state.flare.t <= state.flare.warn) {
      ctx.font = `700 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.red;
      ctx.fillText('⚠ SOLAR FLARE INCOMING — KEEP CLEAR OF SOLAS ⚠', VIEW.width / 2, 120);
    }
  }

  function drawMinimap(state) {
    const mw = 216;
    const mh = 144;
    const mx = VIEW.width - mw - 12;
    const my = 56;
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(mx, my, mw, mh);
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SECTOR CHART', mx + 6, my + 13);
    for (const body of state.bodies) {
      const bx = mx + body.x * sx;
      const by = my + 14 + body.y * (sy * 0.88);
      ctx.fillStyle = body.scanned ? body.colour : '#4a5878';
      ctx.beginPath();
      ctx.arc(bx, by, body.kind === KIND_GOAL ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (!body.scanned) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `700 9px ${FONT_MONO}`;
        ctx.fillText('?', bx - 2.5, by - 5);
      }
    }
    for (const pod of state.pods) {
      if (Math.sin(pod.beacon * 5) <= 0) continue;
      ctx.fillStyle = '#ff5d5d';
      ctx.beginPath();
      ctx.arc(mx + pod.x * sx, my + 14 + pod.y * (sy * 0.88), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const ship = state.ship;
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(mx + ship.x * sx, my + 14 + ship.y * (sy * 0.88));
    ctx.rotate(ship.angle + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(mx + (0) * sx, my + 14, mw, mh - 14);
  }

  function drawLog(state) {
    const entries = state.log.slice(-6);
    const lx = VIEW.width - 312;
    const ly = 214;
    const lh = 24;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(lx, ly, 300, 22 + entries.length * lh);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(lx, ly, 300, 22 + entries.length * lh);
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('— DISCOVERY LOG —', lx + 10, ly + 15);
    ctx.font = `11px ${FONT}`;
    entries.forEach((entry, i) => {
      ctx.fillStyle = LOG_COLOURS[entry.kind] || PALETTE.muted;
      const text = entry.text.length > 52 ? entry.text.slice(0, 51) + '…' : entry.text;
      ctx.fillText(`S${entry.sol} ${text}`, lx + 10, ly + 22 + (i + 1) * lh - 6);
    });
  }

  function drawShop(state, world) {
    if (!state.shopOpen) return;
    const w = 560;
    const h = 330;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = 'rgba(4,6,15,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#0c1428';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillText('◈ STATION MARKET', x + 24, y + 36);
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Credits: ${state.credits}   Alloys: ${state.cargo.alloy}   Xenocrystals: ${state.cargo.crystal}`, x + 24, y + 60);
    ctx.fillText('R refuel (0.6 cr/fuel)   ·   P repair hull   ·   G sell all at Aurum only', x + 24, y + 82);
    const upgrades = [
      { id: 'tank', key: '1' }, { id: 'engine', key: '2' }, { id: 'scanner', key: '3' },
      { id: 'shield', key: '4' }, { id: 'cargo', key: '5' },
    ];
    const defs = { tank: 'Fuel Tank Mk II', engine: 'Ion Engine Mk II', scanner: 'Deep Scanner', shield: 'Ablative Shield', cargo: 'Cargo Racks' };
    const costs = { tank: '40 cr', engine: '50 cr + 10 alloy', scanner: '30 cr + 5 xtal', shield: '45 cr', cargo: '35 cr + 5 alloy' };
    const descs = { tank: '+60 max fuel', engine: '+35% thrust', scanner: '+60% scan range', shield: 'asteroids hurt half as much', cargo: '+50% harvest yield' };
    upgrades.forEach((u, i) => {
      const yy = y + 112 + i * 36;
      const owned = state.upgrades[u.id];
      ctx.fillStyle = owned ? PALETTE.green : PALETTE.text;
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(`[${u.key}] ${defs[u.id]} — ${descs[u.id]}`, x + 24, yy);
      ctx.font = `13px ${FONT_MONO}`;
      ctx.fillStyle = owned ? PALETTE.green : PALETTE.gold;
      ctx.fillText(owned ? 'INSTALLED ✓' : costs[u.id], x + 430, yy);
    });
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press F to undock. Upgrades stay with the ship for the whole run.', x + 24, y + h - 18);
  }

  function drawChart(state) {
    ctx.fillStyle = 'rgba(4,6,15,0.97)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.font = `700 24px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('✦ STAR CHART — THE LONG DARK', 40, 66);
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Every world in the sector. Gold = sigil anomaly · Cyan = station · White = homeworld', 40, 90);
    const ox = 100;
    const oy = 118;
    const sc = 0.24;
    for (const body of state.bodies) {
      const bx = ox + body.x * sc;
      const by = oy + body.y * sc;
      ctx.fillStyle = body.colour;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(6, body.r * sc * 1.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `600 12px ${FONT}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#04060f';
      const name = body.scanned ? body.name : '???';
      ctx.strokeText(name, bx + 16, by + 4);
      ctx.fillStyle = body.scanned ? PALETTE.text : PALETTE.muted;
      ctx.fillText(name, bx + 16, by + 4);
      if (body.kind === KIND_ANOMALY) {
        const tag = body.sigilTaken ? 'sigil ✓' : 'SIGIL HERE';
        ctx.strokeText(tag, bx + 16, by + 20);
        ctx.fillStyle = body.sigilTaken ? PALETTE.green : PALETTE.gold;
        ctx.fillText(tag, bx + 16, by + 20);
      }
      if (body.kind === KIND_PLANET && body.scanned) {
        ctx.strokeText(body.blurb, bx + 16, by + 20);
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(body.blurb, bx + 16, by + 20);
      }
    }
    const ship = state.ship;
    ctx.fillStyle = '#fff';
    ctx.save();
    ctx.translate(ox + ship.x * sc, oy + ship.y * sc);
    ctx.rotate(ship.angle + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(8, 8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Sigils ${state.sigils}/${SIGILS_NEEDED}  ·  Discoveries ${state.discoveries}  ·  Sol ${state.sol}  ·  Press Tab to return to the cockpit`, 40, VIEW.height - 24);
  }

  function drawHelp() {
    ctx.fillStyle = 'rgba(4,6,15,0.8)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 620;
    const h = 420;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = '#0c1428';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x, y, w, h);
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('HOW TO FLY THE LONG DARK', x + 28, y + 40);
    const lines = [
      ['W / ↑', 'thrust forward (burns fuel — coast when you can)'],
      ['A D / ← →', 'turn the ship'],
      ['S / ↓', 'brake'],
      ['Click a world', 'autopilot flies you there'],
      ['E', 'scan — reveals nearby worlds and logs what you find'],
      ['F', 'dock / harvest / claim a sigil / rescue a pod (slow down first)'],
      ['At a station', 'R refuel · P repair · 1–5 buy upgrades · F close market'],
      ['At Aurum', 'G sells all cargo for credits'],
      ['Tab', 'star chart of the whole sector'],
      ['M / P / H', 'mute · pause · this help'],
      ['', ''],
      ['GOAL', `Claim all ${SIGILS_NEEDED} sigils from the anomalies, then fly to`],
      ['', 'Aurelia Prime. Fuel and time are the real enemies.'],
    ];
    ctx.font = `14px ${FONT}`;
    lines.forEach((line, i) => {
      const yy = y + 72 + i * 26;
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillText(line[0], x + 28, yy);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(line[1], x + 150, yy);
    });
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4,6,15,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 58px ${FONT}`;
    ctx.fillText('✦ AURELIA DRIFT ✦', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('Chart the Long Dark. Find four sigils. Bring the ship home.', VIEW.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('WASD thrust · E scan · F dock & harvest · Tab star chart · click a world to fly there', VIEW.width / 2, 300);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('— PRESS ENTER TO LAUNCH —', VIEW.width / 2, 352);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillText('Fuel is finite. Time is finite. The anomalies are waiting.', VIEW.width / 2, 392);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best score so far: ${best}`, VIEW.width / 2, 420);
    }
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('An original game · all art and sound generated in code · no network needed', VIEW.width / 2, VIEW.height - 24);
  }

  function drawEnd(state, best, won) {
    ctx.fillStyle = 'rgba(4,6,15,0.86)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? PALETTE.gold : PALETTE.red;
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText(won ? '✦ AURELIA PRIME OPENS ✦' : 'THE DRIFT CLAIMS ANOTHER SHIP', VIEW.width / 2, 180);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    if (won) ctx.fillText('Four sigils. One homeworld. The Long Dark is charted — you are home.', VIEW.width / 2, 222);
    else ctx.fillText(state.overReason, VIEW.width / 2, 222);
    ctx.font = `15px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    const lines = [
      `Sols flown: ${state.sol}   ·   Discoveries: ${state.discoveries}   ·   Sigils: ${state.sigils}/${SIGILS_NEEDED}`,
      `Credits banked: ${state.credits}   ·   Fuel left: ${Math.round(state.ship.fuel)}   ·   Hull: ${Math.round(state.ship.hull)}%`,
      `Score: ${state.score}   ·   Best: ${Math.max(best, state.score)}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 268 + i * 28));
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('— CAPTAIN’S LOG —', VIEW.width / 2, 380);
    ctx.font = `12px ${FONT}`;
    const entries = state.log.slice(-6);
    entries.forEach((entry, i) => {
      ctx.fillStyle = LOG_COLOURS[entry.kind] || PALETTE.muted;
      ctx.fillText(`Sol ${entry.sol} — ${entry.text}`, VIEW.width / 2, 406 + i * 20);
    });
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('PRESS R TO FLY AGAIN', VIEW.width / 2, 560);
  }

  function draw(state, screen, best, world, overlays) {
    time += 1 / 60;
    const cam = cameraFor(state);
    drawBackground(state, cam);
    ctx.save();
    for (const body of state.bodies) {
      const sx = body.x - cam.x;
      const sy = body.y - cam.y;
      if (sx < -220 || sx > VIEW.width + 220 || sy < -220 || sy > VIEW.height + 220) continue;
      if (body.kind === KIND_STAR) drawStar(body, cam, time);
      else if (body.kind === KIND_STATION) drawStation(body, cam, time);
      else if (body.kind === KIND_ANOMALY) drawAnomaly(body, cam, time);
      else if (body.kind === KIND_GOAL) drawGoal(body, cam, time);
      else drawPlanet(body, cam, time);
    }
    drawRocks(state, cam);
    drawPods(state, cam, time);
    drawShip(state, cam);
    drawScanPulse(state, cam);
    drawParticles(1 / 60);
    ctx.restore();
    if (screen === SCREEN_TITLE) {
      drawHud(state, world);
      drawTitle(state, best);
      return;
    }
    if (overlays.chart) {
      drawChart(state);
      return;
    }
    drawHud(state, world);
    if (overlays.help) drawHelp();
    else drawShop(state, world);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(4,6,15,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 40px ${FONT}`;
      ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
      ctx.font = `16px ${FONT}`;
      ctx.fillText('Press P to resume · R to restart', VIEW.width / 2, VIEW.height / 2 + 28);
    }
    if (screen === SCREEN_WIN) drawEnd(state, best, true);
    if (screen === SCREEN_OVER) drawEnd(state, best, false);
  }

  return { draw, cameraFor };
}
