import {
  CustomTouchLayout,
  DoorEntity,
  GamePhase,
  GRID_SIZE,
  MonsterEntity,
  PlayerState,
  WEAPONS,
} from './types';

export const FIRE_ICON_SRC = '/src/assets/images/fire_gun_icon_1796535767436.jpg';
export const JUMP_ICON_SRC = '/src/assets/images/jump_icon_1796616651668.jpg';
export const FACE_SHEET_SRC = '/src/assets/images/hud_face_sheet_1796549675901.jpg';

export interface TouchLayout {
  joyX: number;
  joyY: number;
  joyR: number;
  knobR: number;
  fireX: number;
  fireY: number;
  fireR: number;
  jumpX: number;
  jumpY: number;
  jumpR: number;
  swapX: number;
  swapY: number;
  swapR: number;
  healX: number;
  healY: number;
  healR: number;
  toggleX: number;
  toggleY: number;
  toggleR: number;
  settingsX: number;
  settingsY: number;
  settingsR: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function getHudBarHeight(cssWidth: number, cssHeight: number): number {
  const s = cssHeight / 720;
  const barScale = Math.min(s, cssWidth / 890);
  return 104 * barScale;
}

export function getTouchLayout(
  cssWidth: number,
  cssHeight: number,
  custom?: CustomTouchLayout
): TouchLayout {
  const minDim = Math.min(cssWidth, cssHeight);
  const barH = getHudBarHeight(cssWidth, cssHeight);

  let joyR = clamp(minDim * 0.115, 42, 74);
  let fireR = clamp(minDim * 0.115, 44, 78);
  let jumpR = clamp(minDim * 0.082, 30, 56);
  let swapR = clamp(minDim * 0.08, 30, 56);
  // Compact quick-heal button
  let healR = clamp(minDim * 0.048, 20, 32);
  const toggleR = clamp(minDim * 0.046, 21, 34);
  const settingsR = clamp(minDim * 0.042, 19, 30);

  const edgePadX = Math.max(14, cssWidth * 0.035);
  let joyX = edgePadX + joyR;
  let joyY = cssHeight - barH - joyR - Math.max(14, minDim * 0.04);

  let fireX = cssWidth - edgePadX - fireR;
  let fireY = cssHeight - barH - fireR - Math.max(16, minDim * 0.045);

  let jumpX = Math.min(cssWidth - jumpR - 12, fireX + fireR * 0.18);
  let jumpY = Math.max(jumpR + 48, fireY - fireR - jumpR - Math.max(12, minDim * 0.025));

  const swapGap = Math.max(12, minDim * 0.03);
  let swapX = Math.max(joyX + joyR + swapR + 12, fireX - fireR - swapR - swapGap);
  let swapY = cssHeight - barH - swapR - Math.max(12, minDim * 0.03);

  let healX = swapX;
  let healY = Math.max(healR + 50, swapY - swapR - healR - Math.max(10, minDim * 0.022));

  if (custom?.joy) {
    joyR = clamp(joyR * clamp(custom.joy.scale, 0.5, 1.8), 26, 110);
    joyX = clamp(custom.joy.x * cssWidth, joyR + 6, Math.max(joyR + 6, cssWidth - joyR - 6));
    joyY = clamp(custom.joy.y * cssHeight, joyR + 6, Math.max(joyR + 6, cssHeight - joyR - 6));
  }
  const knobR = joyR * 0.46;

  if (custom?.fire) {
    fireR = clamp(fireR * clamp(custom.fire.scale, 0.5, 1.8), 26, 120);
    fireX = clamp(custom.fire.x * cssWidth, fireR + 6, Math.max(fireR + 6, cssWidth - fireR - 6));
    fireY = clamp(custom.fire.y * cssHeight, fireR + 6, Math.max(fireR + 6, cssHeight - fireR - 6));
  }

  if (custom?.jump) {
    jumpR = clamp(jumpR * clamp(custom.jump.scale, 0.5, 1.8), 22, 96);
    jumpX = clamp(custom.jump.x * cssWidth, jumpR + 6, Math.max(jumpR + 6, cssWidth - jumpR - 6));
    jumpY = clamp(custom.jump.y * cssHeight, jumpR + 6, Math.max(jumpR + 6, cssHeight - jumpR - 6));
  }

  if (custom?.swap) {
    swapR = clamp(swapR * clamp(custom.swap.scale, 0.5, 1.8), 22, 96);
    swapX = clamp(custom.swap.x * cssWidth, swapR + 6, Math.max(swapR + 6, cssWidth - swapR - 6));
    swapY = clamp(custom.swap.y * cssHeight, swapR + 6, Math.max(swapR + 6, cssHeight - swapR - 6));
  }

  if (custom?.heal) {
    healR = clamp(healR * clamp(custom.heal.scale, 0.5, 1.8), 16, 72);
    healX = clamp(custom.heal.x * cssWidth, healR + 6, Math.max(healR + 6, cssWidth - healR - 6));
    healY = clamp(custom.heal.y * cssHeight, healR + 6, Math.max(healR + 6, cssHeight - healR - 6));
  }

  const toggleX = cssWidth / 2;
  const toggleY = toggleR + 10;

  const settingsX = toggleX + toggleR + settingsR + 10;
  const settingsY = toggleY;

  return {
    joyX,
    joyY,
    joyR,
    knobR,
    fireX,
    fireY,
    fireR,
    jumpX,
    jumpY,
    jumpR,
    swapX,
    swapY,
    swapR,
    healX,
    healY,
    healR,
    toggleX,
    toggleY,
    toggleR,
    settingsX,
    settingsY,
    settingsR,
  };
}

export interface HudDrawParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
  phase: GamePhase;
  player: PlayerState;
  wp: number;
  have: boolean[];
  med: number;
  keysHeld: { r?: boolean; b?: boolean };
  kills: number;
  totalEnemies: number;
  score: number;
  treasuresCollected: number;
  totalTreasures: number;
  hurtFlash: number;
  pickFlash: number;
  fireTimer: number;
  elapsed: number;
  minimapEnabled: boolean;
  solid: Uint8Array;
  hm: Float32Array;
  hu: Float32Array;
  jp: Uint8Array;
  doors: DoorEntity[];
  enemies: MonsterEntity[];
  msg: string;
  msgTimer: number;
  touchEnabled: boolean;
  touchControlsVisible: boolean;
  firing: boolean;
  swapSpin: number;
  joystick: { id: number | null; x: number; y: number };
  hudLayout?: CustomTouchLayout;
}

// Preload generated images
let fireIconImage: HTMLImageElement | null = null;
let fireIconLoaded = false;

function getFireIcon(): HTMLImageElement | null {
  if (!fireIconImage && typeof Image !== 'undefined') {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      fireIconLoaded = true;
    };
    img.src = FIRE_ICON_SRC;
    fireIconImage = img;
  }
  return fireIconLoaded ? fireIconImage : null;
}

let jumpIconImage: HTMLImageElement | null = null;
let jumpIconLoaded = false;

function getJumpIcon(): HTMLImageElement | null {
  if (!jumpIconImage && typeof Image !== 'undefined') {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      jumpIconLoaded = true;
    };
    img.src = JUMP_ICON_SRC;
    jumpIconImage = img;
  }
  return jumpIconLoaded ? jumpIconImage : null;
}

let faceSheetImage: HTMLImageElement | null = null;
let faceSheetLoaded = false;

function getFaceSheet(): HTMLImageElement | null {
  if (!faceSheetImage && typeof Image !== 'undefined') {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      faceSheetLoaded = true;
    };
    img.src = FACE_SHEET_SRC;
    faceSheetImage = img;
  }
  return faceSheetLoaded ? faceSheetImage : null;
}

getFireIcon();
getJumpIcon();
getFaceSheet();

// Cached static minimap canvas so we don't draw 9000+ fillRects every frame
let cachedMinimapCanvas: HTMLCanvasElement | null = null;
let cachedCellSize = 0;

function getMinimapBase(
  solid: Uint8Array,
  hm: Float32Array,
  hu: Float32Array,
  jp: Uint8Array,
  cellSize: number
): HTMLCanvasElement {
  const N = GRID_SIZE;
  const pxSize = Math.ceil(N * cellSize);
  if (
    cachedMinimapCanvas &&
    Math.abs(cachedCellSize - cellSize) < 0.01 &&
    cachedMinimapCanvas.width === pxSize
  ) {
    return cachedMinimapCanvas;
  }

  const canvas = cachedMinimapCanvas || document.createElement('canvas');
  canvas.width = pxSize;
  canvas.height = pxSize;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, pxSize, pxSize);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, pxSize, pxSize);

  for (let i = 0; i < N * N; i++) {
    if (solid[i] === 1) {
      ctx.fillStyle = '#887';
      ctx.fillRect((i % N) * cellSize, ((i / N) | 0) * cellSize, cellSize, cellSize);
    } else if (jp[i]) {
      ctx.fillStyle = '#2df';
      ctx.fillRect((i % N) * cellSize, ((i / N) | 0) * cellSize, cellSize, cellSize);
    } else if (hu[i] > 0) {
      ctx.fillStyle = '#a6c';
      ctx.fillRect((i % N) * cellSize, ((i / N) | 0) * cellSize, cellSize, cellSize);
    } else if (solid[i] !== 2 && hm[i] > 0) {
      ctx.fillStyle = '#356';
      ctx.fillRect((i % N) * cellSize, ((i / N) | 0) * cellSize, cellSize, cellSize);
    }
  }

  cachedMinimapCanvas = canvas;
  cachedCellSize = cellSize;
  return canvas;
}

export function invalidateMinimapCache() {
  cachedMinimapCanvas = null;
  cachedCellSize = 0;
}

function drawHeartPlusIcon(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  g.save();
  // Shift heart slightly left/down so the '+' fits harmoniously at upper-right like "♡+"
  const hx = cx - size * 0.14;
  const hy = cy + size * 0.08;
  const hs = size * 0.72;

  g.beginPath();
  g.moveTo(hx, hy + hs * 0.42);
  g.bezierCurveTo(hx - hs * 0.78, hy - hs * 0.05, hx - hs * 0.56, hy - hs * 0.68, hx, hy - hs * 0.25);
  g.bezierCurveTo(hx + hs * 0.56, hy - hs * 0.68, hx + hs * 0.78, hy - hs * 0.05, hx, hy + hs * 0.42);
  g.closePath();

  g.fillStyle = 'rgba(255, 88, 120, 0.24)';
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(1.8, size * 0.13);
  g.lineJoin = 'round';
  g.stroke();

  // Crisp "+" symbol at upper-right
  const px = cx + size * 0.38;
  const py = cy - size * 0.24;
  const arm = size * 0.24;
  g.strokeStyle = '#7dff9c';
  g.lineWidth = Math.max(2, size * 0.15);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(px - arm, py);
  g.lineTo(px + arm, py);
  g.moveTo(px, py - arm);
  g.lineTo(px, py + arm);
  g.stroke();

  g.restore();
}

function drawRecycleArrows(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number
) {
  g.save();
  g.translate(cx, cy);
  g.rotate(rotation);

  const arcR = radius * 0.56;
  const lineW = Math.max(2.5, radius * 0.14);
  const headLen = radius * 0.24;
  const headSpread = radius * 0.17;
  const arcSpan = (Math.PI * 2) / 3 - 0.56;

  g.strokeStyle = '#ffd24c';
  g.fillStyle = '#ffd24c';
  g.lineWidth = lineW;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (let i = 0; i < 3; i++) {
    const startAngle = i * ((Math.PI * 2) / 3);
    const endAngle = startAngle + arcSpan;

    g.beginPath();
    g.arc(0, 0, arcR, startAngle, endAngle);
    g.stroke();

    const tipX = Math.cos(endAngle) * arcR;
    const tipY = Math.sin(endAngle) * arcR;
    const tx = -Math.sin(endAngle);
    const ty = Math.cos(endAngle);
    const nx = Math.cos(endAngle);
    const ny = Math.sin(endAngle);

    g.beginPath();
    g.moveTo(tipX + tx * (headLen * 0.55), tipY + ty * (headLen * 0.55));
    g.lineTo(
      tipX - tx * (headLen * 0.45) + nx * headSpread,
      tipY - ty * (headLen * 0.45) + ny * headSpread
    );
    g.lineTo(
      tipX - tx * (headLen * 0.45) - nx * headSpread,
      tipY - ty * (headLen * 0.45) - ny * headSpread
    );
    g.closePath();
    g.fill();
  }

  g.restore();
}

function drawFaceFallback(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  hp: number,
  hurtF: number,
  fireT: number,
  tm: number
) {
  const r = 34 * s;
  const hv = hurtF > 0;
  const op = hv || fireT < 0.25;
  const lk = Math.sin(tm * 0.7) * 3 * s;
  const dd = hp <= 0;
  const an = hv || hp < 45;
  const Q = (a: number, b: number, c: number, d: number) => g.quadraticCurveTo(a, b, c, d);

  const q = g.createRadialGradient(x - 6 * s, y - 8 * s, 4 * s, x, y, r * 1.15);
  q.addColorStop(0, '#f0c29a');
  q.addColorStop(0.7, '#d49a72');
  q.addColorStop(1, '#92583c');
  g.fillStyle = q;
  g.beginPath();
  g.moveTo(x - r * 0.78, y - r * 0.55);
  Q(x - r * 0.9, y + r * 0.35, x - r * 0.45, y + r * 0.85);
  Q(x, y + r * 1.05, x + r * 0.45, y + r * 0.85);
  Q(x + r * 0.9, y + r * 0.35, x + r * 0.78, y - r * 0.55);
  Q(x, y - r * 1.1, x - r * 0.78, y - r * 0.55);
  g.fill();

  g.fillStyle = '#2a1a10';
  g.beginPath();
  g.moveTo(x - r * 0.8, y - r * 0.4);
  Q(x - r * 0.7, y - r * 1.15, x, y - r * 1.1);
  Q(x + r * 0.7, y - r * 1.15, x + r * 0.8, y - r * 0.4);
  Q(x + r * 0.4, y - r * 0.7, x, y - r * 0.62);
  Q(x - r * 0.4, y - r * 0.7, x - r * 0.8, y - r * 0.4);
  g.fill();

  for (const e of [-1, 1]) {
    const ex = x + e * r * 0.36;
    const ey = y - r * 0.12;
    g.fillStyle = '#f4eee6';
    g.beginPath();
    g.ellipse(ex, ey, r * 0.17, dd ? r * 0.03 : r * (an ? 0.09 : 0.12), 0, 0, Math.PI * 2);
    g.fill();
    if (!dd) {
      g.fillStyle = '#3a6a8a';
      g.beginPath();
      g.arc(ex + lk * 0.4, ey, r * 0.075, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#000';
      g.beginPath();
      g.arc(ex + lk * 0.4, ey, r * 0.035, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = '#2a1a10';
    g.lineWidth = r * 0.09;
    g.beginPath();
    g.moveTo(ex - e * r * 0.2, ey - r * (an ? 0.1 : 0.26));
    g.lineTo(ex + e * r * 0.2, ey - r * (an ? 0.26 : 0.28));
    g.stroke();
  }

  g.fillStyle = '#3a1010';
  g.beginPath();
  g.ellipse(x, y + r * 0.5, r * 0.27, r * (op ? 0.15 : 0.035), 0, 0, Math.PI * 2);
  g.fill();
}

function drawAnimatedFace(
  g: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  bs: number,
  hp: number,
  hurtF: number,
  fireT: number,
  tm: number
) {
  const sheet = getFaceSheet();
  const cx = boxX + boxW / 2;
  const cy = boxY + boxH / 2;

  g.save();
  g.beginPath();
  g.rect(boxX + 2 * bs, boxY + 2 * bs, boxW - 4 * bs, boxH - 4 * bs);
  g.clip();

  if (!sheet) {
    drawFaceFallback(g, cx, cy + 4 * bs, bs, hp, hurtF, fireT, tm);
    g.restore();
    return;
  }

  // Pick expression quadrant from the 2x2 generated sheet:
  // (0,0) = Calm alert, (1,0) = Firing battle-cry, (0,1) = Hurt wince, (1,1) = Bruised battle-damaged
  let col = 0;
  let row = 0;
  const firingAnim = fireT < 0.26;
  const hurtAnim = hurtF > 0;
  const dead = hp <= 0;

  if (dead) {
    col = 0;
    row = 1;
  } else if (hurtAnim) {
    col = hp < 45 && ((tm * 12) | 0) % 2 === 1 ? 1 : 0;
    row = 1;
  } else if (firingAnim) {
    col = 1;
    row = 0;
  } else if (hp < 50) {
    col = 1;
    row = 1;
  } else {
    col = 0;
    row = 0;
  }

  const cellW = sheet.width / 2;
  const cellH = sheet.height / 2;

  // Tightly frame head, face, and upper armor collar inside each quadrant
  const sx = col * cellW + cellW * 0.18;
  const sy = row * cellH + cellH * 0.03;
  const sw = cellW * 0.64;
  const sh = cellH * 0.65;

  // Continuous live motion: breathing, head look sway, firing recoil, hurt shake
  const breathY = dead ? 6 * bs : Math.sin(tm * 2.4) * 1.4 * bs;
  const lookX = dead ? 0 : Math.sin(tm * 1.05) * 3.2 * bs;
  const lookRot = dead ? 0.18 : Math.sin(tm * 1.05) * 0.045;
  const recoilKick = firingAnim && !dead ? Math.sin((fireT / 0.26) * Math.PI) : 0;
  const hurtShakeX = hurtAnim ? Math.sin(tm * 48) * hurtF * 6 * bs : 0;
  const hurtShakeY = hurtAnim ? Math.cos(tm * 40) * hurtF * 4 * bs : 0;

  g.translate(cx + lookX + hurtShakeX, cy + breathY - recoilKick * 2.5 * bs + hurtShakeY);
  g.rotate(lookRot + (firingAnim ? -0.04 * recoilKick : 0));

  const drawSize = Math.max(boxW, boxH) * 1.08;
  if (dead) {
    g.filter = 'grayscale(75%) brightness(65%)';
  }
  g.drawImage(sheet, sx, sy, sw, sh, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  g.filter = 'none';

  // Natural idle blinking + subtle eye glance shimmer
  const blinkCycle = tm % 3.6;
  if (!dead && col === 0 && row === 0 && blinkCycle < 0.13) {
    const lidAlpha = Math.sin((blinkCycle / 0.13) * Math.PI) * 0.85;
    g.fillStyle = `rgba(38, 26, 20, ${lidAlpha})`;
    g.fillRect(-drawSize * 0.26, -drawSize * 0.13, drawSize * 0.52, drawSize * 0.09);
  }

  // Warm muzzle-flash glow reflection on face when firing
  if (firingAnim && !dead) {
    g.fillStyle = `rgba(255, 175, 70, ${0.22 * recoilKick})`;
    g.fillRect(-drawSize / 2, -drawSize / 2, drawSize, drawSize);
  }

  // Red hurt overlay when damaged or dead
  if (hurtAnim || dead) {
    const redAlpha = dead ? 0.35 : Math.min(0.45, hurtF * 0.9);
    g.fillStyle = `rgba(210, 15, 15, ${redAlpha})`;
    g.fillRect(-drawSize / 2, -drawSize / 2, drawSize, drawSize);
  }

  g.restore();

  // Subtle dark inner vignette to seat portrait into metallic HUD panel
  const vig = g.createRadialGradient(cx, cy, boxW * 0.25, cx, cy, boxW * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = vig;
  g.fillRect(boxX + 2 * bs, boxY + 2 * bs, boxW - 4 * bs, boxH - 4 * bs);
}

export function drawHud(p: HudDrawParams) {
  const { ctx: g, width: W, height: H, cssWidth, cssHeight } = p;
  const s = H / 720;
  const uiScale = Math.min(s, W / 640);
  g.clearRect(0, 0, W, H);
  if (p.phase === 'title') return;

  if (p.hurtFlash > 0) {
    const q = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.8);
    q.addColorStop(0, '#f000');
    q.addColorStop(1, `rgba(220,0,0,${p.hurtFlash * 1.3})`);
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
  }
  if (p.pickFlash > 0) {
    g.fillStyle = `rgba(255,230,120,${p.pickFlash * 0.6})`;
    g.fillRect(0, 0, W, H);
  }

  // Sniper Rifle Scope Overlay
  if (p.wp === 5) {
    const scopeR = Math.min(W, H) * 0.34;
    const q = g.createRadialGradient(W / 2, H / 2, scopeR * 0.94, W / 2, H / 2, scopeR);
    q.addColorStop(0, '#0000');
    q.addColorStop(1, '#000f');
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);

    g.strokeStyle = '#000';
    g.lineWidth = Math.max(1.5, 2 * s);
    g.beginPath();
    g.moveTo(W / 2 - scopeR, H / 2);
    g.lineTo(W / 2 + scopeR, H / 2);
    g.moveTo(W / 2, H / 2 - scopeR);
    g.lineTo(W / 2, H / 2 + scopeR);
    g.stroke();
  }

  // Crosshair
  g.strokeStyle = '#fd6';
  g.lineWidth = Math.max(1.5, 2 * s);
  g.beginPath();
  g.moveTo(W / 2 - 12 * s, H / 2);
  g.lineTo(W / 2 - 4 * s, H / 2);
  g.moveTo(W / 2 + 4 * s, H / 2);
  g.lineTo(W / 2 + 12 * s, H / 2);
  g.moveTo(W / 2, H / 2 - 12 * s);
  g.lineTo(W / 2, H / 2 - 4 * s);
  g.moveTo(W / 2, H / 2 + 4 * s);
  g.lineTo(W / 2, H / 2 + 12 * s);
  g.stroke();

  // Score & Treasure Counter
  g.font = `${Math.max(18, 34 * uiScale)}px Impact`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#000';
  g.fillText(`SCORE ${p.score}`, 17 * uiScale, 45 * uiScale);
  g.fillStyle = '#fc3';
  g.fillText(`SCORE ${p.score}`, 15 * uiScale, 43 * uiScale);
  g.font = `${Math.max(13, 18 * uiScale)}px sans-serif`;
  g.fillStyle = '#fe9';
  g.fillText(`宝 ${p.treasuresCollected} / ${p.totalTreasures}`, 16 * uiScale, 70 * uiScale);

  // Flexible Bottom Status Bar
  const bs = Math.min(s, W / 890);
  const bh = 104 * bs;
  const y0 = H - bh;
  const cx = W / 2;
  const barGrad = g.createLinearGradient(0, y0, 0, H);
  barGrad.addColorStop(0, '#6a665e');
  barGrad.addColorStop(1, '#2c2a26');
  g.fillStyle = barGrad;
  g.fillRect(0, y0, W, bh);
  g.fillStyle = '#111';
  g.fillRect(0, y0, W, 3 * bs);
  g.fillStyle = '#9a968c';
  g.fillRect(0, y0 + 3 * bs, W, 2 * bs);

  const panel = (x: number, w: number, t: string) => {
    g.fillStyle = '#14120f';
    g.fillRect(cx + x * bs, y0 + 14 * bs, w * bs, 82 * bs);
    g.strokeStyle = '#8a867c';
    g.lineWidth = Math.max(1, 2 * bs);
    g.strokeRect(cx + x * bs, y0 + 14 * bs, w * bs, 82 * bs);
    if (t) {
      g.font = `bold ${13 * bs}px sans-serif`;
      g.fillStyle = '#d8c9a8';
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.fillText(t, cx + (x + w / 2) * bs, y0 + 30 * bs);
    }
  };
  const digit = (v: string | number, x: number, w: number, c: string, f = 58) => {
    g.font = `${f * bs}px Impact,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText(String(v), cx + (x + w / 2) * bs + 3 * bs, y0 + 67 * bs);
    g.fillStyle = c;
    g.fillText(String(v), cx + (x + w / 2) * bs, y0 + 64 * bs);
  };

  const ammo = p.player.am[p.wp];
  const weaponName = WEAPONS[p.wp]?.name ?? 'AMMO';
  panel(-430, 170, weaponName);
  digit(ammo, -430, 170, ammo > 10 ? '#d21' : '#f60');

  panel(-250, 190, 'HEALTH');
  digit(`${p.player.hp}%`, -250, 190, p.player.hp > 30 ? '#d21' : '#f80');
  g.fillStyle = '#123';
  g.fillRect(cx - 245 * bs, y0 + 16 * bs, 180 * bs, 4 * bs);
  g.fillStyle = '#38f';
  g.fillRect(cx - 245 * bs, y0 + 16 * bs, 180 * bs * (clamp(p.player.armor, 0, 100) / 100), 4 * bs);
  g.font = `bold ${10.5 * bs}px sans-serif`;
  g.fillStyle = '#9cf';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillText(`ARMOR ${p.player.armor | 0}`, cx - 245 * bs, y0 + 32 * bs);
  if (p.med > 0) {
    // Icon-only Heart+ stored indicator (no text)
    drawHeartPlusIcon(g, cx - 76 * bs, y0 + 28 * bs, 15 * bs);
  }

  // Animated AI-Generated Marine Face Panel
  panel(-50, 100, '');
  drawAnimatedFace(
    g,
    cx - 50 * bs,
    y0 + 14 * bs,
    100 * bs,
    82 * bs,
    bs,
    p.player.hp,
    p.hurtFlash,
    p.fireTimer,
    p.elapsed
  );

  // 7-Weapon ARMS Panel (4 top + 3 bottom)
  panel(70, 110, 'ARMS');
  for (let i = 0; i < 7; i++) {
    const wx = cx + (84 + (i % 4) * 27) * bs;
    const wy = y0 + (51 + (i >> 2) * 26) * bs;
    g.font = `${17 * bs}px Impact`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = p.have[i] ? (p.wp === i ? '#fff' : '#fc3') : '#555';
    g.fillText(String(i + 1), wx, wy);
    g.font = `${10 * bs}px sans-serif`;
    g.fillText(p.have[i] ? String(p.player.am[i]) : '-', wx, wy + 11 * bs);
  }

  panel(195, 110, 'KILLS');
  digit(`${p.kills}/${p.totalEnemies}`, 195, 110, '#d21', 38);

  panel(315, 115, 'KEYS');
  g.fillStyle = p.keysHeld.r ? '#e22' : '#2a1010';
  g.fillRect(cx + 335 * bs, y0 + 42 * bs, 28 * bs, 40 * bs);
  g.fillStyle = p.keysHeld.b ? '#38f' : '#101830';
  g.fillRect(cx + 375 * bs, y0 + 42 * bs, 28 * bs, 40 * bs);

  // Boss HP Bar ("WARDEN COMMANDER")
  const boss = p.enemies.find((e) => e.boss && !e.dead && e.st);
  if (boss) {
    const bw = Math.min(W * 0.48, 500 * s);
    const b0 = (W - bw) / 2;
    const dpr = W / Math.max(1, cssWidth);
    const L = p.touchEnabled ? getTouchLayout(cssWidth, cssHeight, p.hudLayout) : null;
    const bossTop = L ? (L.toggleY + L.toggleR) * dpr + 26 * uiScale : H * 0.06;

    g.fillStyle = '#000a';
    g.fillRect(b0 - 3, bossTop - 3, bw + 6, 20 * uiScale);
    g.fillStyle = '#600';
    g.fillRect(b0, bossTop, bw, 14 * uiScale);
    g.fillStyle = '#e22';
    g.fillRect(b0, bossTop, bw * Math.max(0, boss.hp / boss.maxHp), 14 * uiScale);
    g.font = `${Math.max(12, 16 * uiScale)}px Impact`;
    g.fillStyle = '#fc8';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText('WARDEN COMMANDER', W / 2, bossTop - 6 * uiScale);
  }

  // Fast Cached Minimap
  if (p.minimapEnabled) {
    const N = GRID_SIZE;
    const c = Math.min(2.2 * s, (W * 0.28) / N);
    const ox = W - N * c - 14 * uiScale;
    const oy = 14 * uiScale;
    const base = getMinimapBase(p.solid, p.hm, p.hu, p.jp, c);
    g.globalAlpha = 0.72;
    g.fillStyle = '#000';
    g.fillRect(ox - 3, oy - 3, N * c + 6, N * c + 6);
    g.drawImage(base, ox, oy);

    for (const d of p.doors) {
      if (p.solid[d.i] === 2) {
        g.fillStyle =
          d.t === 'G' ? '#c4f' : d.t === 'R' ? '#e33' : d.t === 'B' ? '#48f' : '#fa0';
        g.fillRect(ox + (d.i % N) * c, oy + ((d.i / N) | 0) * c, c, c);
      }
    }

    for (const e of p.enemies) {
      if (!e.dead) {
        const dotR = e.boss ? 3.5 * uiScale : 2 * uiScale;
        g.fillStyle = e.boss ? '#ff33cc' : '#f33';
        g.fillRect(ox + e.x * c - dotR, oy + e.z * c - dotR, dotR * 2, dotR * 2);
      }
    }
    g.fillStyle = '#4f4';
    g.save();
    g.translate(ox + p.player.x * c, oy + p.player.z * c);
    g.rotate(p.player.a);
    g.beginPath();
    g.moveTo(5 * uiScale, 0);
    g.lineTo(-4 * uiScale, -3.5 * uiScale);
    g.lineTo(-4 * uiScale, 3.5 * uiScale);
    g.fill();
    g.restore();
    g.globalAlpha = 1;
  }

  // Center Status Message
  if (p.msgTimer > 0) {
    g.globalAlpha = Math.min(1, p.msgTimer);
    g.font = `${Math.max(20, 34 * uiScale)}px Impact`;
    g.fillStyle = '#fe8';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(p.msg, W / 2, H * 0.22);
    g.globalAlpha = 1;
  }

  // Responsive Touch Controls
  if (p.touchEnabled && p.phase === 'play') {
    const dpr = W / Math.max(1, cssWidth);
    const L = getTouchLayout(cssWidth, cssHeight, p.hudLayout);

    const tx = L.toggleX * dpr;
    const ty = L.toggleY * dpr;
    const tr = L.toggleR * dpr;

    g.globalAlpha = 0.55;
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(tx, ty, tr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#888';
    g.lineWidth = Math.max(1.5, 1.5 * dpr);
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `bold ${Math.round(tr * 0.52)}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(p.touchControlsVisible ? '操作' : 'OFF', tx, ty);

    // Top Settings Button
    const stx = L.settingsX * dpr;
    const sty = L.settingsY * dpr;
    const str = L.settingsR * dpr;
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(stx, sty, str, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#998';
    g.lineWidth = Math.max(1.5, 1.5 * dpr);
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `bold ${Math.round(str * 0.52)}px sans-serif`;
    g.fillText('設定', stx, sty);

    if (p.touchControlsVisible) {
      drawTouchControlsLayer(g, dpr, L, {
        joystick: p.joystick,
        firing: p.firing,
        elapsed: p.elapsed,
        swapSpin: p.swapSpin,
        airborne: p.player.y > p.player.fh + 1.15,
        showHeal: p.med > 0,
      });
    }
    g.globalAlpha = 1;
  }
}

export function drawTouchControlsLayer(
  g: CanvasRenderingContext2D,
  dpr: number,
  L: TouchLayout,
  opts: {
    joystick?: { id: number | null; x: number; y: number };
    firing?: boolean;
    elapsed?: number;
    swapSpin?: number;
    airborne?: boolean;
    showHeal?: boolean;
  }
) {
  const joystick = opts.joystick ?? { id: null, x: 0, y: 0 };
  const firing = Boolean(opts.firing);
  const elapsed = opts.elapsed ?? 0;
  const swapSpin = opts.swapSpin ?? 0;
  const airborne = Boolean(opts.airborne);
  const showHeal = opts.showHeal ?? true;

  // 1) Virtual Joystick
  const jx = L.joyX * dpr;
  const jy = L.joyY * dpr;
  const jr = L.joyR * dpr;
  const kr = L.knobR * dpr;

  g.globalAlpha = 0.36;
  g.fillStyle = '#181614';
  g.beginPath();
  g.arc(jx, jy, jr, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.6;
  g.strokeStyle = '#d8c9a8';
  g.lineWidth = Math.max(2, 2.5 * dpr);
  g.stroke();

  g.globalAlpha = 0.25;
  g.beginPath();
  g.arc(jx, jy, jr * 0.5, 0, Math.PI * 2);
  g.stroke();

  const joyDist = Math.hypot(joystick.x, joystick.y);
  const maxOffset = L.joyR;
  const scaleOff = joyDist > maxOffset ? maxOffset / joyDist : 1;
  const clampedDx = joystick.x * scaleOff * dpr;
  const clampedDy = joystick.y * scaleOff * dpr;
  g.globalAlpha = joystick.id !== null ? 0.85 : 0.62;
  const knobGrad = g.createRadialGradient(
    jx + clampedDx - kr * 0.2,
    jy + clampedDy - kr * 0.2,
    kr * 0.1,
    jx + clampedDx,
    jy + clampedDy,
    kr
  );
  knobGrad.addColorStop(0, '#ffe4a8');
  knobGrad.addColorStop(1, '#c88030');
  g.fillStyle = knobGrad;
  g.beginPath();
  g.arc(jx + clampedDx, jy + clampedDy, kr, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#fff5';
  g.lineWidth = Math.max(1.5, 2 * dpr);
  g.stroke();

  // 2) Fire Button with AI-Generated Gun Icon
  const fx = L.fireX * dpr;
  const fy = L.fireY * dpr;
  const fr = L.fireR * dpr;
  const fireIcon = getFireIcon();

  g.globalAlpha = firing ? 0.96 : 0.82;
  g.save();
  g.beginPath();
  g.arc(fx, fy, fr, 0, Math.PI * 2);
  g.clip();
  if (fireIcon) {
    const drawR = fr * 1.13;
    g.drawImage(fireIcon, fx - drawR, fy - drawR, drawR * 2, drawR * 2);
  } else {
    g.fillStyle = '#a21';
    g.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }
  if (firing) {
    g.fillStyle = 'rgba(255, 200, 100, 0.25)';
    g.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }
  g.restore();

  g.globalAlpha = firing ? 1 : 0.85;
  g.strokeStyle = firing ? '#ffe088' : '#e42';
  g.lineWidth = Math.max(2.5, 3 * dpr);
  g.beginPath();
  g.arc(fx, fy, fr, 0, Math.PI * 2);
  g.stroke();

  // 3) Weapon Switch Button (Circular Rotating Recycle-Style Arrows)
  const sx = L.swapX * dpr;
  const sy = L.swapY * dpr;
  const sr = L.swapR * dpr;

  g.globalAlpha = 0.78;
  const swapGrad = g.createRadialGradient(sx, sy - sr * 0.2, sr * 0.1, sx, sy, sr);
  swapGrad.addColorStop(0, '#3a2c16');
  swapGrad.addColorStop(1, '#161008');
  g.fillStyle = swapGrad;
  g.beginPath();
  g.arc(sx, sy, sr, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = '#ffbb33';
  g.lineWidth = Math.max(2, 2.5 * dpr);
  g.stroke();

  g.globalAlpha = 0.92;
  const spinAngle = elapsed * 0.55 + swapSpin;
  drawRecycleArrows(g, sx, sy, sr, spinAngle);

  // 4) Jump Button with AI-Generated Jump Icon
  const jbx = L.jumpX * dpr;
  const jby = L.jumpY * dpr;
  const jbr = L.jumpR * dpr;
  const jumpIcon = getJumpIcon();

  g.globalAlpha = airborne ? 0.96 : 0.84;
  g.save();
  g.beginPath();
  g.arc(jbx, jby, jbr, 0, Math.PI * 2);
  g.clip();
  if (jumpIcon) {
    const drawR = jbr * 1.18;
    g.drawImage(jumpIcon, jbx - drawR, jby - drawR, drawR * 2, drawR * 2);
  } else {
    g.fillStyle = '#184b78';
    g.fillRect(jbx - jbr, jby - jbr, jbr * 2, jbr * 2);
  }
  if (airborne) {
    g.fillStyle = 'rgba(100, 220, 255, 0.22)';
    g.fillRect(jbx - jbr, jby - jbr, jbr * 2, jbr * 2);
  }
  g.restore();

  g.globalAlpha = airborne ? 1 : 0.85;
  g.strokeStyle = airborne ? '#a8f0ff' : '#44aaff';
  g.lineWidth = Math.max(2, 2.5 * dpr);
  g.beginPath();
  g.arc(jbx, jby, jbr, 0, Math.PI * 2);
  g.stroke();

  // 5) Compact Stored Medkit Button (Heart+ icon only, no text)
  if (showHeal) {
    const hx = L.healX * dpr;
    const hy = L.healY * dpr;
    const hr = L.healR * dpr;

    g.globalAlpha = 0.78;
    const healGrad = g.createRadialGradient(hx, hy - hr * 0.2, hr * 0.1, hx, hy, hr);
    healGrad.addColorStop(0, '#2a6b42');
    healGrad.addColorStop(1, '#0d2918');
    g.fillStyle = healGrad;
    g.beginPath();
    g.arc(hx, hy, hr, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = '#66ff99';
    g.lineWidth = Math.max(1.8, 2 * dpr);
    g.stroke();

    g.globalAlpha = 0.96;
    drawHeartPlusIcon(g, hx, hy, hr * 1.15);
  }
}
