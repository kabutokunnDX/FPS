import * as THREE from 'three';
import { GRID_SIZE } from './types';

function hash2d(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5;
  return h - Math.floor(h);
}

function createCanvasTexture(
  fn: (x: number, y: number) => [number, number, number],
  maxAnisotropy: number,
  smooth = false
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const im = ctx.createImageData(64, 64);
  for (let j = 0; j < 64; j++) {
    for (let i = 0; i < 64; i++) {
      const [r, g, b] = fn(i, j);
      const idx = (j * 64 + i) * 4;
      im.data[idx] = Math.min(255, Math.max(0, r));
      im.data[idx + 1] = Math.min(255, Math.max(0, g));
      im.data[idx + 2] = Math.min(255, Math.max(0, b));
      im.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  if (!smooth) {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function loadImageTexture(
  loader: THREE.TextureLoader,
  url: string,
  maxAnisotropy: number
): THREE.Texture {
  const tex = loader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface GameTextures {
  walls: [null, THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  floor: THREE.CanvasTexture;
  ceiling: THREE.CanvasTexture;
  conveyor: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  lava: THREE.CanvasTexture;
  lavaGlow: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
  gunSteel: THREE.Texture;
  gunWood: THREE.Texture;
  gunPolymer: THREE.CanvasTexture;
  brassMetal: THREE.Texture;
  tacticalCase: THREE.Texture;
  getDoorTexture: (key: string, rgb: [number, number, number]) => THREE.CanvasTexture;
  dispose: () => void;
}

export function createGameTextures(maxAnisotropy: number): GameTextures {
  const disposable: THREE.Texture[] = [];
  const doorTexCache = new Map<string, THREE.CanvasTexture>();
  const loader = new THREE.TextureLoader();

  const track = <T extends THREE.Texture>(t: T): T => {
    disposable.push(t);
    return t;
  };

  const brickTex = track(
    createCanvasTexture((x, y) => {
      const r = y >> 4;
      const o = (x + (r & 1) * 16) & 31;
      const m = y & 15;
      const k =
        m < 2 || o < 2
          ? 58
          : 132 + hash2d(x, y) * 38 + hash2d(x >> 2, y >> 2) * 28 - (m > 12 ? 14 : 0);
      return [k, k * 0.92, k * 0.84];
    }, maxAnisotropy)
  );

  const techTex = track(
    createCanvasTexture((x, y) => {
      const a = x & 31;
      const b = y & 31;
      let v = 122 + hash2d(x, y) * 24;
      if (a < 2 || b < 2) v = 54;
      else if (a > 29 || b > 29) v = 152;
      let r = v * 0.78;
      let g = v * 0.92;
      let bb = v * 1.18;
      if ((a === 5 || a === 26) && (b === 5 || b === 26)) {
        r = g = bb = 210;
      }
      if (y >= 44 && y < 48) {
        r = 35;
        g = 215 + hash2d(x >> 3, 0) * 40;
        bb = 165;
      }
      return [r, g, bb];
    }, maxAnisotropy)
  );

  const hellTex = track(
    createCanvasTexture((x, y) => {
      const r = y >> 3;
      const o = (x + (r & 1) * 8) & 15;
      const m = y & 7;
      const v =
        m < 1 || o < 1 ? 42 : 124 + hash2d(x, y) * 48 + hash2d(x >> 1, y >> 1) * 32;
      return Math.sin(x * 0.4 + Math.sin(y * 0.25) * 3) > 0.92
        ? [240, 50, 30]
        : [v * 1.12, v * 0.4, v * 0.34];
    }, maxAnisotropy)
  );

  const floor = track(
    createCanvasTexture((x, y) => {
      const a = x & 31;
      const b = y & 31;
      const v = a < 1 || b < 1 ? 48 : 96 + hash2d(x, y) * 26 + ((a + b) % 8 < 2 ? 12 : 0);
      return [v * 0.95, v * 0.9, v * 0.85];
    }, maxAnisotropy)
  );
  floor.repeat.set(GRID_SIZE, GRID_SIZE);

  const ceiling = track(
    createCanvasTexture((x, y) => {
      const a = x & 31;
      const b = y & 31;
      const v = a < 2 || b < 2 ? 36 : 72 + hash2d(x, y) * 18;
      return [v * 0.85, v * 0.85, v * 1.05];
    }, maxAnisotropy)
  );
  ceiling.repeat.set(GRID_SIZE, GRID_SIZE);

  const conveyor = track(
    createCanvasTexture(
      (x) => ((x >> 3) & 1 ? [230, 190, 45] : [75, 75, 82]),
      maxAnisotropy
    )
  );

  const dirt = track(
    createCanvasTexture((x, y) => {
      const v = 104 + hash2d(x, y) * 34 + hash2d(x >> 2, y >> 2) * 24;
      return [v * 0.86, v * 0.72, v * 0.54];
    }, maxAnisotropy)
  );

  const buildPeriodicLava = (
    cells: number,
    seed: number,
    isGlowOverlay: boolean
  ): THREE.CanvasTexture => {
    const S = 128;
    const pts: [number, number][] = [];
    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        pts.push([
          0.18 + hash2d(cx * 17 + seed, cy * 31 + seed * 3) * 0.64,
          0.18 + hash2d(cx * 29 + seed * 5, cy * 13 + seed * 7) * 0.64,
        ]);
      }
    }
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d')!;
    const im = ctx.createImageData(S, S);
    const tau = Math.PI * 2;
    const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

    for (let j = 0; j < S; j++) {
      const v = j / S;
      for (let i = 0; i < S; i++) {
        const u = i / S;
        const wu =
          u +
          0.048 * Math.sin(tau * (v * 2 + 0.15 * seed)) +
          0.022 * Math.cos(tau * (u * 3 - v * 2 + 0.4));
        const wv =
          v +
          0.048 * Math.cos(tau * (u * 2 + 0.35 * seed)) +
          0.022 * Math.sin(tau * (u * 2 + v * 3 + 0.7));

        const gx = (((wu % 1) + 1) % 1) * cells;
        const gy = (((wv % 1) + 1) % 1) * cells;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);

        let min1 = 99;
        let min2 = 99;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = (ix + ox + cells) % cells;
            const ny = (iy + oy + cells) % cells;
            const [fx, fy] = pts[ny * cells + nx];
            const dx = ix + ox + fx - gx;
            const dy = iy + oy + fy - gy;
            const d2 = dx * dx + dy * dy;
            if (d2 < min1) {
              min2 = min1;
              min1 = d2;
            } else if (d2 < min2) {
              min2 = d2;
            }
          }
        }

        const edge = Math.sqrt(min2) - Math.sqrt(min1);
        const swirl =
          0.5 +
          0.28 * Math.sin(tau * (wu * 2 + wv + 0.2 * seed)) +
          0.14 * Math.cos(tau * (wu * 3 - wv * 4 + 0.3)) +
          0.08 * Math.sin(tau * (wu * 5 + wv * 5));
        const grit = hash2d(i, j) * 0.55 + hash2d(i >> 1, j >> 1) * 0.45;

        const crackW = 0.17 + 0.08 * swirl;
        const crack = clamp01(1 - edge / crackW);
        const pool = clamp01((swirl - 0.68) / 0.3) * 0.72;
        const rim = Math.pow(clamp01(1 - edge / 0.36), 2.1) * 0.38;
        const heat = clamp01(Math.pow(crack, 1.3) + pool + rim * 0.45);

        let r = 0;
        let g = 0;
        let b = 0;
        if (isGlowOverlay) {
          const glowH = clamp01((heat - 0.32) / 0.68);
          r = glowH * 255;
          g = Math.pow(glowH, 1.35) * 185;
          b = Math.pow(glowH, 2.2) * 65;
        } else if (heat < 0.24) {
          const t = heat / 0.24;
          const rock = 28 + grit * 26 + t * 24;
          r = rock * 1.15 + t * 28;
          g = rock * 0.38 + t * 6;
          b = rock * 0.28;
        } else if (heat < 0.52) {
          const t = (heat - 0.24) / 0.28;
          r = 62 + t * 155;
          g = 18 + t * 28;
          b = 11 - t * 3;
        } else if (heat < 0.8) {
          const t = (heat - 0.52) / 0.28;
          r = 217 + t * 38;
          g = 46 + t * 104;
          b = 8 + t * 12;
        } else {
          const t = (heat - 0.8) / 0.2;
          r = 255;
          g = 150 + t * 96;
          b = 20 + t * 145;
        }

        const idx = (j * S + i) * 4;
        im.data[idx] = Math.min(255, Math.max(0, r));
        im.data[idx + 1] = Math.min(255, Math.max(0, g));
        im.data[idx + 2] = Math.min(255, Math.max(0, b));
        im.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = maxAnisotropy;
    return track(tex);
  };

  const lava = buildPeriodicLava(6, 3, false);
  const lavaGlow = buildPeriodicLava(5, 11, true);

  // Realistic stippled/knurled matte tactical polymer texture (procedural fallback)
  const gunPolymer = track(
    createCanvasTexture(
      (x, y) => {
        const d1 = ((x + y) & 3) === 0 ? 1 : 0;
        const d2 = ((x - y + 64) & 3) === 0 ? 1 : 0;
        const knurl = d1 || d2 ? -10 : 6;
        const grain = (hash2d(x, y) - 0.5) * 18;
        const base = 54 + knurl + grain;
        return [base * 0.96, base * 0.98, base * 1.05];
      },
      maxAnisotropy,
      true
    )
  );

  // AI-generated photorealistic surface textures for weapons & accessories
  const gunSteel = track(
    loadImageTexture(loader, '/src/assets/images/gun_steel_tex_1796545034699.jpg', maxAnisotropy)
  );
  const gunWood = track(
    loadImageTexture(loader, '/src/assets/images/gun_wood_tex_1796545035221.jpg', maxAnisotropy)
  );
  const brassMetal = track(
    loadImageTexture(loader, '/src/assets/images/brass_metal_tex_1796545035457.jpg', maxAnisotropy)
  );
  const tacticalCase = track(
    loadImageTexture(loader, '/src/assets/images/tactical_case_tex_1796545036401.jpg', maxAnisotropy)
  );

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gCtx = glowCanvas.getContext('2d')!;
  const grad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.3, '#fd4');
  grad.addColorStop(0.7, '#f40a');
  grad.addColorStop(1, '#f400');
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, 64, 64);
  const glow = track(new THREE.CanvasTexture(glowCanvas));
  glow.colorSpace = THREE.SRGBColorSpace;

  const getDoorTexture = (key: string, rgb: [number, number, number]) => {
    const existing = doorTexCache.get(key);
    if (existing) return existing;
    const tex = track(
      createCanvasTexture((x, y) => {
        const v = 115 + hash2d(x, y) * 22;
        let r = v * 0.85;
        let g = v * 0.9;
        let b = v;
        if (x < 3 || x > 60 || y < 3 || y > 60) {
          r = g = b = 46;
        } else if (y > 26 && y < 38) {
          const q = ((x + y) >> 3) & 1;
          r = q ? rgb[0] : 40;
          g = q ? rgb[1] : 40;
          b = q ? rgb[2] : 40;
        } else if (Math.abs(x - 32) < 2) {
          r = g = b = 36;
        }
        return [r, g, b];
      }, maxAnisotropy)
    );
    doorTexCache.set(key, tex);
    return tex;
  };

  return {
    walls: [null, brickTex, techTex, hellTex],
    floor,
    ceiling,
    conveyor,
    dirt,
    lava,
    lavaGlow,
    glow,
    gunSteel,
    gunWood,
    gunPolymer,
    brassMetal,
    tacticalCase,
    getDoorTexture,
    dispose: () => {
      disposable.forEach((t) => t.dispose());
      doorTexCache.clear();
    },
  };
}
