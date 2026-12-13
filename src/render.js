// render.js — everything the eye sees, drawn on one canvas. No images, no
// fonts from the network: every creature, card and icon is a vector shape,
// every letter a system font. draw() returns the layout it painted, so
// main.js can answer clicks against the same rectangles.

import { PALETTE, VIEW } from './config.js';
import { intentGlyph, intentLabel } from './enemies.js';
import { kindGlyph, kindLabel } from './map.js';
import {
  SCREEN_COMBAT, SCREEN_DECK, SCREEN_DEFEAT, SCREEN_MAP, SCREEN_REST,
  SCREEN_REWARD, SCREEN_TITLE, SCREEN_TREASURE, SCREEN_VICTORY,
} from './world.js';

const TAU = Math.PI * 2;

/** Round-rect path helper. */
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', font = '600 %dpx system-ui, sans-serif') {
  ctx.fillStyle = color;
  ctx.font = font.replace('%d', size);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function serif(ctx, str, x, y, size, color, align = 'center') {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** A soft radial glow, the lantern's light. */
function glow(ctx, x, y, radius, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

/** Drifting ember particles, seeded so a staged screenshot is stable. */
function embers(ctx, time, seed, count, area) {
  for (let i = 0; i < count; i += 1) {
    const s = Math.sin(seed * 13.7 + i * 2.399) * 43758.5453;
    const frac = s - Math.floor(s);
    const x = area.x + frac * area.w;
    const speed = 12 + (frac * 37) % 20;
    const y = area.y + area.h - ((time * speed + i * 53) % area.h);
    const r = 1 + (frac * 3) % 2.5;
    ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(time + i));
    ctx.fillStyle = i % 3 === 0 ? PALETTE.emberHot : PALETTE.ember;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- vector icons (no emoji: headless fonts may lack them) ----

function flamePath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 0.3, x + s * 0.55, y + s * 0.5, x, y + s * 0.6);
  ctx.bezierCurveTo(x - s * 0.55, y + s * 0.5, x - s * 0.7, y - s * 0.3, x, y - s);
  ctx.closePath();
}

function drawFlame(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  flamePath(ctx, x, y, s);
  ctx.fill();
  ctx.fillStyle = PALETTE.emberHot;
  flamePath(ctx, x, y + s * 0.15, s * 0.45);
  ctx.fill();
}

function drawShield(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s * 0.8, y - s * 0.6);
  ctx.lineTo(x + s * 0.8, y + s * 0.2);
  ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.8, x, y + s);
  ctx.quadraticCurveTo(x - s * 0.8, y + s * 0.8, x - s * 0.8, y + s * 0.2);
  ctx.lineTo(x - s * 0.8, y - s * 0.6);
  ctx.closePath();
  ctx.fill();
}

function drawSword(ctx, x, y, s, color) {
  // One diagonal sword: blade, crossguard, grip, pommel.
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.2;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.55, y + s * 0.55);
  ctx.lineTo(x + s * 0.75, y - s * 0.75);
  ctx.stroke();
  ctx.lineWidth = s * 0.24;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.62, y + s * 0.08);
  ctx.lineTo(x - s * 0.08, y + s * 0.62);
  ctx.stroke();
  ctx.lineWidth = s * 0.26;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.42, y + s * 0.42);
  ctx.lineTo(x - s * 0.78, y + s * 0.78);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x - s * 0.82, y + s * 0.82, s * 0.14, 0, TAU);
  ctx.fill();
}

/** The icon for an intent type, drawn at (x, y) with size `s`. */
function drawIntentIcon(ctx, type, x, y, s) {
  if (type === 'attack' || type === 'big') {
    drawSword(ctx, x, y, s, type === 'big' ? PALETTE.danger : PALETTE.ink);
  } else if (type === 'block') {
    drawShield(ctx, x, y, s, PALETTE.block);
  } else if (type === 'buff') {
    drawFlame(ctx, x, y, s, PALETTE.ember);
  } else if (type === 'hex') {
    // A small skull: circle, two eyes, jaw.
    ctx.fillStyle = '#c98cff';
    ctx.beginPath();
    ctx.arc(x, y - s * 0.15, s * 0.62, 0, TAU);
    ctx.fill();
    ctx.fillRect(x - s * 0.35, y + s * 0.3, s * 0.7, s * 0.35);
    ctx.fillStyle = PALETTE.bg;
    ctx.beginPath();
    ctx.arc(x - s * 0.22, y - s * 0.2, s * 0.14, 0, TAU);
    ctx.arc(x + s * 0.22, y - s * 0.2, s * 0.14, 0, TAU);
    ctx.fill();
  }
}

/** The icon for a map node kind. */
function drawKindIcon(ctx, kind, x, y, s) {
  if (kind === 'fight') drawSword(ctx, x, y, s, PALETTE.ink);
  else if (kind === 'elite') drawSword(ctx, x, y, s * 1.15, PALETTE.danger);
  else if (kind === 'rest') drawFlame(ctx, x, y, s, PALETTE.ember);
  else if (kind === 'treasure') {
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s, y);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'boss') {
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `700 ${Math.round(s * 2)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♛', x, y + 1);
  }
}

// ---- card art ----

function drawCardArt(ctx, art, x, y, s) {
  if (art === 'shield' || art === 'wall') {
    drawShield(ctx, x, y, s, PALETTE.block);
    if (art === 'wall') {
      ctx.strokeStyle = PALETTE.bg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.5, y);
      ctx.lineTo(x + s * 0.5, y);
      ctx.moveTo(x, y - s * 0.5);
      ctx.lineTo(x, y + s * 0.4);
      ctx.stroke();
    }
  } else if (art === 'surge') {
    ctx.fillStyle = PALETTE.emberHot;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.2, y - s);
    ctx.lineTo(x - s * 0.5, y + s * 0.1);
    ctx.lineTo(x - s * 0.05, y + s * 0.1);
    ctx.lineTo(x - s * 0.25, y + s);
    ctx.lineTo(x + s * 0.55, y - s * 0.15);
    ctx.lineTo(x + s * 0.05, y - s * 0.15);
    ctx.closePath();
    ctx.fill();
  } else if (art === 'burst') {
    ctx.strokeStyle = PALETTE.emberHot;
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3);
      ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
      ctx.stroke();
    }
    drawFlame(ctx, x, y, s * 0.5, PALETTE.flame);
  } else if (art === 'lure') {
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - s * 0.2, s * 0.45, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.arc(x, y - s * 0.2, s * 0.16, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.25);
    ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.6, x - s * 0.1, y + s * 0.9);
    ctx.stroke();
  } else if (art === 'oil') {
    ctx.fillStyle = '#8a6fd6';
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.1, x + s * 0.45, y + s * 0.6);
    ctx.quadraticCurveTo(x, y + s, x - s * 0.45, y + s * 0.6);
    ctx.quadraticCurveTo(x - s * 0.8, y + s * 0.1, x, y - s);
    ctx.fill();
  } else if (art === 'bank') {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    rr(ctx, x - s * 0.55, y - s * 0.4, s * 1.1, s * 1.2, 6);
    ctx.stroke();
    drawFlame(ctx, x, y + s * 0.1, s * 0.42, PALETTE.ember);
  } else if (art === 'twin') {
    drawFlame(ctx, x - s * 0.4, y + s * 0.1, s * 0.55, PALETTE.flame);
    drawFlame(ctx, x + s * 0.4, y + s * 0.1, s * 0.55, PALETTE.ember);
  } else if (art === 'veil') {
    ctx.fillStyle = '#9a8fc0';
    for (const [dx, dy, r] of [[-0.45, 0.2, 0.42], [0, -0.25, 0.55], [0.45, 0.2, 0.42], [0, 0.3, 0.5]]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU);
      ctx.fill();
    }
  } else if (art === 'stoke' || art === 'kindle') {
    drawFlame(ctx, x, y, s * 0.8, PALETTE.flame);
    ctx.fillStyle = PALETTE.emberHot;
    for (const [dx, dy] of [[-0.7, -0.5], [0.7, -0.6], [0.9, 0.3]]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, s * 0.12, 0, TAU);
      ctx.fill();
    }
  } else {
    drawFlame(ctx, x, y, s, PALETTE.flame);
  }
}

// ---- enemy creatures ----

function drawCreature(ctx, art, x, y, s, flash) {
  ctx.save();
  if (flash > 0) {
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(flash * 20);
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 24 * flash;
  }
  if (art === 'moth') {
    ctx.fillStyle = '#c97e2e';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + side * s * 0.55, y - s * 0.1, s * 0.62, s * 0.42, side * 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#8a5a24';
    ctx.beginPath();
    ctx.ellipse(x, y + s * 0.15, s * 0.28, s * 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * s * 0.1, y - s * 0.35);
      ctx.quadraticCurveTo(x + side * s * 0.4, y - s * 0.9, x + side * s * 0.55, y - s * 0.75);
      ctx.stroke();
    }
    drawFlame(ctx, x, y - s * 0.55, s * 0.22, PALETTE.ember);
  } else if (art === 'hound') {
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.9, y + s * 0.5);
    ctx.lineTo(x - s * 0.7, y - s * 0.2);
    ctx.lineTo(x + s * 0.4, y - s * 0.35);
    ctx.lineTo(x + s * 0.9, y + s * 0.1);
    ctx.lineTo(x + s * 0.9, y + s * 0.55);
    ctx.lineTo(x + s * 0.4, y + s * 0.55);
    ctx.lineTo(x - s * 0.2, y + s * 0.35);
    ctx.lineTo(x - s * 0.9, y + s * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d362b';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.55, y - s * 0.3);
    ctx.lineTo(x + s * 0.75, y - s * 0.75);
    ctx.lineTo(x + s * 0.95, y - s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(x + s * 0.68, y - s * 0.35, s * 0.09, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#7a4a3a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.85, y + s * 0.1);
    ctx.quadraticCurveTo(x - s * 1.25, y - s * 0.4, x - s * 0.9, y - s * 0.7);
    ctx.stroke();
  } else if (art === 'bell') {
    ctx.fillStyle = '#5f7d7a';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.7, y + s * 0.5);
    ctx.quadraticCurveTo(x - s * 0.75, y - s * 0.5, x, y - s * 0.7);
    ctx.quadraticCurveTo(x + s * 0.75, y - s * 0.5, x + s * 0.7, y + s * 0.5);
    ctx.quadraticCurveTo(x, y + s * 0.75, x - s * 0.7, y + s * 0.5);
    ctx.fill();
    ctx.fillStyle = '#3d5a57';
    ctx.fillRect(x - s * 0.75, y + s * 0.5, s * 1.5, s * 0.14);
    ctx.fillStyle = PALETTE.emberHot;
    ctx.beginPath();
    ctx.arc(x, y + s * 0.75, s * 0.14, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e8f0ee';
    ctx.beginPath();
    ctx.arc(x - s * 0.25, y - s * 0.1, s * 0.1, 0, TAU);
    ctx.arc(x + s * 0.25, y - s * 0.1, s * 0.1, 0, TAU);
    ctx.fill();
  } else if (art === 'warden') {
    ctx.fillStyle = '#4a4a58';
    ctx.fillRect(x - s * 0.55, y - s * 0.3, s * 1.1, s * 0.95);
    ctx.fillStyle = '#33333f';
    ctx.beginPath();
    ctx.arc(x, y - s * 0.5, s * 0.42, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c9c9d6';
    ctx.fillRect(x - s * 0.28, y - s * 0.62, s * 0.56, s * 0.1);
    ctx.fillStyle = '#ff5d5d';
    ctx.fillRect(x - s * 0.2, y - s * 0.52, s * 0.12, s * 0.06);
    ctx.fillRect(x + s * 0.08, y - s * 0.52, s * 0.12, s * 0.06);
    ctx.strokeStyle = '#8a6f4d';
    ctx.lineWidth = s * 0.14;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.7, y - s * 0.9);
    ctx.lineTo(x + s * 0.7, y + s * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#8a6f4d';
    ctx.fillRect(x + s * 0.45, y - s * 1.05, s * 0.5, s * 0.3);
  } else if (art === 'choir') {
    for (const [dx, h, flame] of [[-0.55, 0.8, 1], [0, 1.1, 1.3], [0.55, 0.8, 1]]) {
      ctx.fillStyle = '#e8dcc0';
      rr(ctx, x + dx * s - s * 0.2, y - h * s + s * 0.5, s * 0.4, h * s, 4);
      ctx.fill();
      drawFlame(ctx, x + dx * s, y - h * s + s * 0.35, s * 0.28 * flame, PALETTE.ember);
    }
    ctx.fillStyle = '#c98cff';
    ctx.beginPath();
    ctx.arc(x - s * 0.2, y - s * 0.1, s * 0.09, 0, TAU);
    ctx.arc(x + s * 0.25, y + s * 0.1, s * 0.09, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ---- shared pieces ----

function drawButton(ctx, x, y, w, h, label, opts = {}) {
  const hover = opts.hover ?? false;
  ctx.fillStyle = opts.primary ? (hover ? '#ff8a3c' : '#e8762a') : (hover ? '#332a4d' : PALETTE.panel);
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = opts.primary ? PALETTE.emberHot : PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size ?? 17, opts.primary ? '#1a1208' : PALETTE.ink);
  return { x, y, w, h };
}

function hit(rect, mouse) {
  return mouse && mouse.x >= rect.x && mouse.x <= rect.x + rect.w && mouse.y >= rect.y && mouse.y <= rect.y + rect.h;
}

function drawHpBar(ctx, x, y, w, hp, maxHp, block) {
  ctx.fillStyle = PALETTE.hpBack;
  rr(ctx, x, y, w, 18, 9);
  ctx.fill();
  const frac = Math.max(0, hp / maxHp);
  if (frac > 0) {
    ctx.fillStyle = PALETTE.hp;
    rr(ctx, x, y, w * frac, 18, 9);
    ctx.fill();
  }
  text(ctx, `${Math.ceil(hp)} / ${maxHp}`, x + w / 2, y + 9, 12, PALETTE.ink);
  if (block > 0) {
    drawShield(ctx, x + w + 18, y + 9, 11, PALETTE.block);
    text(ctx, `${block}`, x + w + 38, y + 9, 14, PALETTE.block, 'left');
  }
}

/** One hand card. Returns its rect. */
function drawCard(ctx, card, x, y, w, h, opts = {}) {
  const hover = opts.hover ?? false;
  const disabled = opts.disabled ?? false;
  const yy = hover ? y - 18 : y;
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.55;
  ctx.fillStyle = card.kind === 'attack' ? '#3a2418' : '#1d2b40';
  rr(ctx, x, yy, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = hover ? PALETTE.emberHot : PALETTE.cardEdge;
  ctx.lineWidth = hover ? 3 : 2;
  ctx.stroke();
  // Cost orb.
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.arc(x + 24, yy + 24, 16, 0, TAU);
  ctx.fill();
  text(ctx, `${card.cost}`, x + 24, yy + 25, 17, '#1a1208');
  // Name, centred in the space right of the cost orb.
  text(ctx, card.name, x + w / 2 + 12, yy + 26, 15, PALETTE.ink);
  // Art.
  drawCardArt(ctx, card.art, x + w / 2, yy + h * 0.42, 30);
  // Kind tag.
  text(ctx, card.kind === 'attack' ? 'ATTACK' : 'SKILL', x + w / 2, yy + h * 0.62, 11, PALETTE.inkDim);
  // Rules text, wrapped to two lines.
  const words = card.text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > 20) {
      lines.push(line.trim());
      line = word;
    } else line += ' ' + word;
  }
  lines.push(line.trim());
  lines.slice(0, 3).forEach((l, i) => text(ctx, l, x + w / 2, yy + h * 0.72 + i * 17, 12.5, PALETTE.ink));
  ctx.restore();
  return { x, y: yy, w, h };
}

function drawTopBar(ctx, world, mouse) {
  const layout = { buttons: [] };
  ctx.fillStyle = 'rgba(16,12,26,0.85)';
  ctx.fillRect(0, 0, VIEW.width, 52);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, 52, VIEW.width, 2);
  text(ctx, 'EMBER LANTERN', 24, 27, 19, PALETTE.emberHot, 'left');
  const run = world.run;
  if (run) {
    text(ctx, `HP ${Math.ceil(run.hp)}/${run.maxHp}   Deck ${run.deck.length}   Rooms ${run.rooms}`, 220, 27, 14, PALETTE.inkDim, 'left');
  }
  const deckBtn = drawButton(ctx, 1130, 9, 128, 34, 'Deck (D)', { hover: hit({ x: 1130, y: 9, w: 128, h: 34 }, mouse), size: 14 });
  layout.buttons.push({ id: 'deck', rect: deckBtn });
  return layout;
}

function drawToast(ctx, world, y = 78) {
  if (world.messageLife <= 0 || !world.message) return;
  ctx.globalAlpha = Math.min(1, world.messageLife);
  text(ctx, world.message, VIEW.width / 2, y, 15, PALETTE.inkDim);
  ctx.globalAlpha = 1;
}

// ---- screens ----

function drawTitle(ctx, world, best, mouse, time) {
  const layout = { buttons: [] };
  glow(ctx, 640, 330, 320, 'rgba(255,154,60,0.35)', 0.9);
  embers(ctx, time, world.seed, 40, { x: 0, y: 0, w: 1280, h: 720 });
  // The lantern.
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  rr(ctx, 590, 230, 100, 130, 12);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,196,107,0.16)';
  rr(ctx, 590, 230, 100, 130, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(606, 214, 68, 16);
  ctx.fillRect(606, 360, 68, 10);
  drawFlame(ctx, 640, 305, 34, PALETTE.flame);
  serif(ctx, 'EMBER LANTERN', 640, 470, 58, PALETTE.emberHot);
  text(ctx, 'A roguelike deckbuilder descent down the Sunken Stair', 640, 516, 18, PALETTE.inkDim);
  const btn = drawButton(ctx, 540, 552, 200, 50, 'Begin the Descent', {
    primary: true, hover: hit({ x: 540, y: 552, w: 200, h: 50 }, mouse), size: 18,
  });
  layout.buttons.push({ id: 'start', rect: btn });
  text(ctx, 'Click a card to play it · Keys 1-7 play cards · E ends turn · D views deck', 640, 632, 14, PALETTE.inkDim);
  if (best > 0) text(ctx, `Best descent: ${best} rooms cleared`, 640, 660, 14, PALETTE.gold);
  text(ctx, 'Fight, rest, gather cards — and silence the Sunken Choir at the bottom.', 640, 686, 13, PALETTE.inkDim);
  return layout;
}

function mapNodePos(node) {
  const x = 480 + node.col * 220;
  const y = 110 + node.row * 58;
  return { x, y };
}

function drawMap(ctx, world, mouse, time) {
  const layout = { buttons: [], nodes: [] };
  const run = world.run;
  embers(ctx, time, world.seed, 24, { x: 360, y: 0, w: 920, h: 720 });
  serif(ctx, 'The Sunken Stair', 800, 46, 30, PALETTE.ink);
  text(ctx, 'Choose a room. The stair ends at the Choir.', 800, 78, 15, PALETTE.inkDim);
  // Left panel: the lamplighter.
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, 36, 110, 300, 300, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawFlame(ctx, 186, 190, 40, PALETTE.flame);
  text(ctx, 'Wren, Lamplighter', 186, 258, 17, PALETTE.ink);
  drawHpBar(ctx, 66, 286, 200, run.hp, run.maxHp, 0);
  text(ctx, `Deck: ${run.deck.length} cards`, 186, 330, 14, PALETTE.inkDim);
  text(ctx, `Rooms cleared: ${run.rooms}`, 186, 356, 14, PALETTE.inkDim);
  text(ctx, `Cards played: ${run.cardsPlayed}`, 186, 382, 14, PALETTE.inkDim);
  const deckBtn = drawButton(ctx, 86, 440, 200, 44, 'View Deck (D)', { hover: hit({ x: 86, y: 440, w: 200, h: 44 }, mouse) });
  layout.buttons.push({ id: 'deck', rect: deckBtn });
  // Links.
  ctx.strokeStyle = 'rgba(87,68,126,0.9)';
  ctx.lineWidth = 3;
  for (const node of run.map.nodes) {
    if (node.kind === 'boss') continue;
    const a = mapNodePos(node);
    for (const nextId of node.next) {
      const other = run.map.nodes.find((n) => n.id === nextId);
      if (!other) continue;
      const b = mapNodePos(other);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // Nodes.
  for (const node of run.map.nodes) {
    const { x, y } = mapNodePos(node);
    const rect = { x: x - 26, y: y - 26, w: 52, h: 52 };
    const hover = node.available && !node.visited && hit(rect, mouse);
    ctx.fillStyle = node.visited ? '#3a2d1a' : node.available ? (hover ? '#4a3520' : '#33241a') : '#1c1626';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = node.visited ? PALETTE.gold : node.available ? PALETTE.ember : PALETTE.panelEdge;
    ctx.lineWidth = node.available ? 3 : 2;
    ctx.stroke();
    drawKindIcon(ctx, node.kind, x, y, 13);
    if (node.available && !node.visited) layout.nodes.push({ id: node.id, rect });
  }
  // Room labels in a second pass, so no label hides under the next row.
  for (const node of run.map.nodes) {
    if (!node.available || node.visited) continue;
    const { x, y } = mapNodePos(node);
    text(ctx, kindLabel(node.kind), x, y + 40, 12, hit({ x: x - 26, y: y - 26, w: 52, h: 52 }, mouse) ? PALETTE.emberHot : PALETTE.inkDim);
  }
  drawToast(ctx, world, 660);
  return layout;
}

function drawCombat(ctx, world, mouse, time) {
  const layout = { buttons: [], cards: [], enemies: [] };
  const combat = world.combat;
  const run = world.run;
  if (!combat) return layout;
  const top = drawTopBar(ctx, world, mouse);
  layout.buttons.push(...top.buttons);

  // Combat log, top-left.
  combat.log.slice(-4).forEach((line, i) => text(ctx, line, 24, 84 + i * 20, 13, PALETTE.inkDim, 'left'));

  // Enemies.
  const alive = combat.enemies.filter((e) => !e.dead);
  const n = combat.enemies.length;
  combat.enemies.forEach((enemy, i) => {
    const cx = 640 + (i - (n - 1) / 2) * 240;
    const cy = 250;
    const rect = { x: cx - 90, y: cy - 95, w: 180, h: 220 };
    if (!enemy.dead) layout.enemies.push({ index: i, rect });
    if (enemy.dead) {
      ctx.globalAlpha = 0.35;
      drawCreature(ctx, enemy.art, cx, cy, 52, 0);
      ctx.globalAlpha = 1;
      text(ctx, 'Defeated', cx, cy + 108, 13, PALETTE.inkDim);
      return;
    }
    const selected = world.targetIndex === i;
    if (selected) glow(ctx, cx, cy, 110, 'rgba(255,154,60,0.4)', 0.9);
    // Intent bubble.
    ctx.fillStyle = enemy.intent && enemy.intent.type === 'big' ? '#4a1f2a' : PALETTE.panel;
    rr(ctx, cx - 78, 108, 156, 40, 10);
    ctx.fill();
    ctx.strokeStyle = enemy.intent && enemy.intent.type === 'big' ? PALETTE.danger : PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (enemy.intent) {
      drawIntentIcon(ctx, enemy.intent.type, cx - 56, 128, 11);
      text(ctx, intentLabel(enemy.intent), cx + 12, 129, 14, PALETTE.ink, 'left');
    }
    drawCreature(ctx, enemy.art, cx, cy, 56, enemy.hitFlash);
    if (enemy.strength > 0) text(ctx, `Strength +${enemy.strength}`, cx, cy + 62, 13, PALETTE.emberHot);
    if (enemy.burn > 0) text(ctx, `Burn ${enemy.burn}`, cx, cy + 82, 13, PALETTE.flame);
    drawHpBar(ctx, cx - 75, cy + 92, 150, enemy.hp, enemy.maxHp, enemy.block);
    text(ctx, enemy.name, cx, cy - 88, 16, enemy.elite || enemy.boss ? PALETTE.danger : PALETTE.ink);
    if (enemy.boss) text(ctx, 'BOSS', cx, cy - 108, 12, PALETTE.danger);
    if (enemy.elite) text(ctx, 'ELITE', cx, cy - 108, 12, PALETTE.danger);
  });

  // Floating combat text.
  for (const f of combat.floats) {
    let fx = 640;
    let fy = 420;
    if (f.target === 'player') {
      fx = 300;
      fy = 395;
    } else if (typeof f.target === 'object') {
      const idx = combat.enemies.indexOf(f.target);
      fx = 640 + (idx - (n - 1) / 2) * 240 + 105;
      fy = 215;
    }
    ctx.globalAlpha = Math.max(0, f.life);
    text(ctx, f.text, fx, fy - (1 - f.life) * 46, 20, f.color);
    ctx.globalAlpha = 1;
  }

  // Player panel, left column above the energy orb: name, HP, Weak, turn.
  text(ctx, 'Wren', 40, 400, 17, PALETTE.ink, 'left');
  drawHpBar(ctx, 40, 420, 190, combat.hp, combat.maxHp, combat.block);
  if (combat.weakTurns > 0) text(ctx, `Weak (${combat.weakTurns}) — you deal less damage`, 40, 452, 13, '#c98cff', 'left');
  text(ctx, `Turn ${combat.turn}`, 40, 474, 13, PALETTE.inkDim, 'left');

  // Energy orb, bottom-left.
  const energyPulse = 1 + 0.06 * Math.sin(time * 3);
  ctx.save();
  ctx.translate(110, 545);
  ctx.scale(energyPulse, energyPulse);
  glow(ctx, 0, 0, 64, 'rgba(255,154,60,0.5)', 0.8);
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = PALETTE.emberHot;
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, `${combat.energy}`, 0, 1, 30, '#1a1208');
  ctx.restore();
  text(ctx, 'ENERGY', 110, 596, 12, PALETTE.inkDim);

  // Draw / discard piles.
  const drawRect = { x: 1150, y: 520, w: 76, h: 96 };
  const discRect = { x: 1150, y: 626, w: 76, h: 96 };
  for (const [rect, count, label] of [[drawRect, combat.drawPile.length, 'Draw'], [discRect, combat.discardPile.length, 'Discard']]) {
    ctx.fillStyle = PALETTE.cardBack;
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.cardEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, `${count}`, rect.x + rect.w / 2, rect.y + rect.h / 2 - 8, 22, PALETTE.ink);
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 18, 11, PALETTE.inkDim);
  }

  // End Turn button.
  const endRect = { x: 1120, y: 428, w: 124, h: 46 };
  const endBtn = drawButton(ctx, endRect.x, endRect.y, endRect.w, endRect.h, 'End Turn (E)', {
    primary: true, hover: hit(endRect, mouse), size: 15,
  });
  layout.buttons.push({ id: 'endTurn', rect: endBtn });

  // Hand of cards.
  const hand = combat.hand;
  const cw = 150;
  const ch = 205;
  const gap = hand.length > 6 ? 4 : 10;
  const total = hand.length * cw + (hand.length - 1) * gap;
  const startX = Math.max(200, 640 - total / 2);
  const cy0 = 480;
  hand.forEach((card, i) => {
    const x = startX + i * (cw + gap);
    const rect0 = { x, y: cy0, w: cw, h: ch };
    const hover = hit(rect0, mouse) || hit({ x, y: cy0 - 18, w: cw, h: ch + 18 }, mouse);
    const rect = drawCard(ctx, card, x, cy0, cw, ch, {
      hover, disabled: card.cost > combat.energy,
    });
    layout.cards.push({ index: i, rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } });
    if (i < 7) text(ctx, `${i + 1}`, x + cw / 2, cy0 + ch + 14, 11, PALETTE.inkDim);
  });
  if (hand.length === 0) text(ctx, 'No cards in hand — end your turn.', 640, 560, 15, PALETTE.inkDim);

  drawToast(ctx, world);
  return layout;
}

function drawReward(ctx, world, mouse) {
  const layout = { buttons: [], cards: [] };
  drawTopBar(ctx, world, mouse);
  serif(ctx, 'Spoils of the Stair', 640, 110, 32, PALETTE.ink);
  text(ctx, 'Take one card into your deck — or leave them all.', 640, 150, 16, PALETTE.inkDim);
  const cw = 170;
  const ch = 235;
  const gap = 30;
  const total = world.rewardChoices.length * cw + (world.rewardChoices.length - 1) * gap;
  const startX = 640 - total / 2;
  world.rewardChoices.forEach((card, i) => {
    const x = startX + i * (cw + gap);
    const rect = drawCard(ctx, card, x, 220, cw, ch, { hover: hit({ x, y: 220, w: cw, h: ch }, mouse) });
    layout.cards.push({ index: i, rect });
  });
  const skip = drawButton(ctx, 565, 520, 150, 48, 'Skip', { hover: hit({ x: 565, y: 520, w: 150, h: 48 }, mouse) });
  layout.buttons.push({ id: 'skip', rect: skip });
  return layout;
}

function drawRest(ctx, world, mouse) {
  const layout = { buttons: [] };
  drawTopBar(ctx, world, mouse);
  glow(ctx, 640, 300, 200, 'rgba(255,154,60,0.35)', 0.8);
  drawFlame(ctx, 640, 300, 60, PALETTE.flame);
  serif(ctx, 'A Fire in the Stairwell', 640, 120, 32, PALETTE.ink);
  text(ctx, 'The stair is quiet here. Choose one.', 640, 160, 16, PALETTE.inkDim);
  const heal = drawButton(ctx, 440, 420, 400, 64, `Rest — recover ${Math.floor(world.run.maxHp * 0.3)} HP`, {
    primary: true, hover: hit({ x: 440, y: 420, w: 400, h: 64 }, mouse),
  });
  layout.buttons.push({ id: 'restHeal', rect: heal });
  const burn = drawButton(ctx, 440, 504, 400, 64, 'Burn a card — remove one from your deck', {
    hover: hit({ x: 440, y: 504, w: 400, h: 64 }, mouse),
  });
  layout.buttons.push({ id: 'restRemove', rect: burn });
  return layout;
}

function drawTreasure(ctx, world, mouse) {
  const layout = { buttons: [] };
  drawTopBar(ctx, world, mouse);
  serif(ctx, 'A Hidden Cache', 640, 110, 32, PALETTE.gold);
  text(ctx, 'Behind a loose stone: a card, and a little strength.', 640, 150, 16, PALETTE.inkDim);
  if (world.treasureCard) drawCard(ctx, world.treasureCard, 555, 220, 170, 235, {});
  text(ctx, `+10 HP — the cache held dried rations, too.`, 640, 500, 15, PALETTE.inkDim);
  const cont = drawButton(ctx, 565, 540, 150, 48, 'Carry On', {
    primary: true, hover: hit({ x: 565, y: 540, w: 150, h: 48 }, mouse),
  });
  layout.buttons.push({ id: 'continue', rect: cont });
  return layout;
}

function drawEnd(ctx, world, mouse, won) {
  const layout = { buttons: [] };
  const run = world.run;
  ctx.fillStyle = 'rgba(16,12,26,0.92)';
  rr(ctx, 340, 120, 600, 460, 18);
  ctx.fill();
  ctx.strokeStyle = won ? PALETTE.ember : PALETTE.danger;
  ctx.lineWidth = 3;
  ctx.stroke();
  serif(ctx, won ? 'The Choir Is Silent' : 'The Light Goes Out', 640, 190, 34, won ? PALETTE.emberHot : PALETTE.danger);
  text(ctx, won
    ? 'The last candle gutters out. Dawn reaches the stair at last.'
    : 'Wren falls. Another lamplighter will have to try.', 640, 236, 15, PALETTE.inkDim);
  const stats = [
    ['Rooms cleared', `${run.rooms}`],
    ['Cards played', `${run.cardsPlayed}`],
    ['Damage dealt', `${run.damageDealt}`],
    ['Turns fought', `${run.turns}`],
    ['Deck size', `${run.deck.length} cards`],
    ['Best descent', `${world.bestDepth} rooms`],
  ];
  stats.forEach(([label, value], i) => {
    text(ctx, label, 460, 300 + i * 36, 16, PALETTE.inkDim, 'left');
    text(ctx, value, 820, 300 + i * 36, 16, PALETTE.ink, 'right');
  });
  const btn = drawButton(ctx, 520, 492, 240, 52, won ? 'Descend Again' : 'Try Again', {
    primary: true, hover: hit({ x: 520, y: 492, w: 240, h: 52 }, mouse),
  });
  layout.buttons.push({ id: 'again', rect: btn });
  text(ctx, 'Press Enter to play again', 640, 566, 13, PALETTE.inkDim);
  return layout;
}

function drawDeck(ctx, world, mouse) {
  const layout = { buttons: [], cards: [] };
  const run = world.run;
  drawTopBar(ctx, world, mouse);
  serif(ctx, world.deckMode === 'remove' ? 'Burn a Card' : 'Your Deck', 640, 100, 30, PALETTE.ink);
  text(ctx, world.deckMode === 'remove'
    ? 'Click a card to burn it in the fire. It leaves your deck for good.'
    : `${run.deck.length} cards · Click a card to inspect it · D or Esc to close`, 640, 136, 15, PALETTE.inkDim);
  const cw = 150;
  const ch = 205;
  const perRow = 5;
  const gapX = 14;
  const gapY = 18;
  const totalW = perRow * cw + (perRow - 1) * gapX;
  const startX = 640 - totalW / 2;
  run.deck.forEach((card, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const x = startX + col * (cw + gapX);
    const y = 170 + row * (ch + gapY);
    const rect = drawCard(ctx, card, x, y, cw, ch, { hover: hit({ x, y, w: cw, h: ch }, mouse) });
    layout.cards.push({ index: i, rect });
  });
  const close = drawButton(ctx, 1140, 84, 104, 38, 'Close', { hover: hit({ x: 1140, y: 84, w: 104, h: 38 }, mouse), size: 14 });
  layout.buttons.push({ id: 'closeDeck', rect: close });
  return layout;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function paintBackground(time) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, '#1d1530');
    g.addColorStop(0.6, PALETTE.bg);
    g.addColorStop(1, PALETTE.bgDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Vignette.
    const v = ctx.createRadialGradient(640, 360, 300, 640, 360, 820);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    void time;
  }

  return {
    draw(world, best, mouse, time) {
      ctx.save();
      if (world.shake > 0) {
        const mag = world.shake * 7;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }
      paintBackground(time);
      let layout;
      switch (world.screen) {
        case SCREEN_TITLE: layout = drawTitle(ctx, world, best, mouse, time); break;
        case SCREEN_MAP: layout = drawMap(ctx, world, mouse, time); break;
        case SCREEN_COMBAT: layout = drawCombat(ctx, world, mouse, time); break;
        case SCREEN_REWARD: layout = drawReward(ctx, world, mouse); break;
        case SCREEN_REST: layout = drawRest(ctx, world, mouse); break;
        case SCREEN_TREASURE: layout = drawTreasure(ctx, world, mouse); break;
        case SCREEN_VICTORY: layout = drawEnd(ctx, world, mouse, true); break;
        case SCREEN_DEFEAT: layout = drawEnd(ctx, world, mouse, false); break;
        case SCREEN_DECK: layout = drawDeck(ctx, world, mouse); break;
        default: layout = drawTitle(ctx, world, best, mouse, time);
      }
      ctx.restore();
      return layout;
    },
  };
}
