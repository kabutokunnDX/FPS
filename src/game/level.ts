import * as THREE from 'three';
import { GameTextures } from './textures';
import { ConveyorEntity, DoorEntity, GRID_SIZE, LavaEntity, LiftEntity } from './types';

export interface LevelData {
  hm: Float32Array;
  hu: Float32Array;
  ch: Float32Array;
  lf: Uint8Array;
  solid: Uint8Array;
  cv: Int8Array;
  ac: Uint8Array;
  oa: Uint8Array;
  jp: Uint8Array;
  tps: [number, number, number, number][];
  lifts: LiftEntity[];
  convs: ConveyorEntity[];
  lavas: LavaEntity[];
  doors: DoorEntity[];
  enemySpawns: [number, number, boolean?, boolean?][];
  itemSpawns: [number, number, string, boolean?][];
  treasureSpawns: [number, number, number, number][];
  playerStart: [number, number];
}

export function buildLevel(scene: THREE.Scene, textures: GameTextures): LevelData {
  const N = GRID_SIZE;
  const M: string[][] = Array.from({ length: N }, () => Array<string>(N).fill('#'));
  const hm = new Float32Array(N * N);
  const hu = new Float32Array(N * N);
  const ch = new Float32Array(N * N).fill(3.2);
  const lf = new Uint8Array(N * N);
  const solid = new Uint8Array(N * N);
  const cv = new Int8Array(N * N * 2);
  const ac = new Uint8Array(N * N);
  const oa = new Uint8Array(N * N);
  const jp = new Uint8Array(N * N);
  const outs: [number, number, number, number][] = [];
  const lifts: LiftEntity[] = [];
  const convs: ConveyorEntity[] = [];
  const lavas: LavaEntity[] = [];
  const tps: [number, number, number, number][] = [];

  const room = (a: number, b: number, c: number, d: number) => {
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) M[y][x] = '.';
  };
  const put = (x: number, y: number, c: string) => {
    M[y][x] = c;
  };
  const plat = (a: number, b: number, c: number, d: number, h: number) => {
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) hm[y * N + x] = h;
  };
  const stairs = (
    x: number,
    y: number,
    dx: number,
    dy: number,
    n: number,
    w: number,
    st: number
  ) => {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < w; k++) {
        hm[(y + dy * i + (dx ? k : 0)) * N + x + dx * i + (dy ? k : 0)] = (i + 1) * st;
      }
    }
  };

  room(1, 1, 8, 8);
  room(10, 1, 20, 12);
  room(22, 1, 30, 9);
  room(1, 14, 24, 30);
  room(26, 22, 30, 30);

  put(9, 4, 'D');
  put(21, 4, 'R');
  put(15, 13, 'D');
  put(25, 26, 'B');
  put(31, 26, 'X');

  plat(13, 4, 17, 7, 1.2);
  stairs(14, 11, 0, -1, 4, 3, 0.3);
  put(11, 2, '#');
  put(19, 2, '#');
  put(11, 9, '#');
  put(19, 9, '#');

  plat(27, 1, 30, 3, 1.2);
  stairs(24, 2, 1, 0, 3, 2, 0.4);

  plat(9, 19, 18, 26, 0.4);
  plat(11, 20, 16, 25, 0.8);
  plat(12, 21, 15, 24, 1.2);
  plat(2, 28, 7, 30, 0.6);
  stairs(9, 28, -1, 0, 2, 3, 0.3);
  plat(28, 22, 30, 24, 0.8);
  stairs(27, 22, 1, 0, 1, 3, 0.4);

  [
    [5, 17],
    [5, 26],
    [21, 17],
    [21, 26],
  ].forEach((p) => put(p[0], p[1], '#'));

  put(2, 2, 'P');
  put(6, 6, 'a');
  put(15, 5, 's');
  put(15, 10, 'h');
  put(23, 8, 'c');
  put(30, 8, 'a');
  put(29, 2, 'b');
  put(13, 22, 'r');
  put(4, 29, 'h');
  put(3, 15, 'a');
  put(22, 15, 'h');
  put(21, 28, 'a');
  put(29, 27, 'h');

  [
    [12, 2],
    [19, 3],
    [11, 10],
    [19, 10],
    [24, 6],
    [28, 7],
    [26, 5],
    [3, 16],
    [22, 17],
    [7, 23],
    [20, 23],
    [12, 28],
    [18, 16],
    [5, 20],
    [22, 28],
  ].forEach((p) => put(p[0], p[1], 'E'));

  const outd = (a: number, b: number, c: number, d: number) => {
    outs.push([a, b, c, d]);
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) oa[y * N + x] = 1;
  };

  const jpadMat = new THREE.MeshPhongMaterial({
    color: 0x22ddff,
    emissive: 0x1188aa,
  });
  const jpadGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20);
  const jpad = (x: number, y: number) => {
    jp[y * N + x] = 1;
    const m = new THREE.Mesh(jpadGeo, jpadMat);
    m.position.set(x + 0.5, hm[y * N + x] + 0.04, y + 0.5);
    scene.add(m);
  };

  const crate = (x: number, y: number) => plat(x, y, x, y, 1);

  const liftMat = new THREE.MeshPhongMaterial({
    map: textures.walls[2],
    emissive: 0x113322,
  });

  const lift = (
    a: number,
    b: number,
    c: number,
    d: number,
    hi: number,
    per: number,
    ph: number
  ) => {
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) lf[y * N + x] = 1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(c - a + 1, 1, d - b + 1), liftMat);
    m.position.set((a + c + 1) / 2, 0.01, (b + d + 1) / 2);
    m.scale.y = 0.02;
    scene.add(m);
    lifts.push({ a, b, c, d, hi, per, ph, h: 0, m });
  };

  const conv = (a: number, b: number, c: number, d: number, dx: number, dz: number) => {
    const w = c - a + 1;
    const h = d - b + 1;
    const t = textures.conveyor.clone();
    t.repeat.set(w, h);
    t.needsUpdate = true;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshPhongMaterial({ map: t, emissive: 0x222211 })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(a + w / 2, 0.03, b + h / 2);
    scene.add(m);
    convs.push({ t, dx });
    for (let y = b; y <= d; y++) {
      for (let x = a; x <= c; x++) {
        cv[(y * N + x) * 2] = dx;
        cv[(y * N + x) * 2 + 1] = dz;
      }
    }
  };

  const slimeMat = new THREE.MeshBasicMaterial({
    color: 0x33ee55,
    transparent: true,
    opacity: 0.75,
  });

  const slime = (a: number, b: number, c: number, d: number) => {
    const w = c - a + 1;
    const h = d - b + 1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), slimeMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(a + w / 2, 0.06, b + h / 2);
    scene.add(m);
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) ac[y * N + x] = 1;
  };

  put(31, 26, 'D');
  put(31, 5, 'D');
  put(39, 15, 'D');
  put(12, 31, 'D');
  put(36, 31, 'D');

  room(32, 1, 46, 14);
  outd(32, 1, 46, 14);
  room(32, 16, 46, 30);
  room(2, 32, 46, 46);

  stairs(43, 9, 0, -1, 4, 2, 0.3);
  plat(40, 2, 45, 5, 1.8);
  lift(38, 3, 39, 4, 1.8, 6, 0);
  [
    [36, 4],
    [37, 4],
    [36, 5],
    [42, 9],
    [43, 12],
    [34, 11],
  ].forEach((p) => crate(p[0], p[1]));
  slime(34, 7, 37, 9);
  plat(35, 6, 36, 10, 0.3);
  conv(33, 12, 45, 12, 1, 0);
  conv(33, 13, 45, 13, -1, 0);

  plat(34, 22, 44, 23, 1.5);
  lift(36, 20, 37, 21, 1.5, 6, 0);
  lift(41, 20, 42, 21, 1.5, 6, 1.5);
  conv(33, 25, 45, 25, 1, 0);
  conv(33, 26, 45, 26, -1, 0);
  slime(36, 27, 42, 29);
  plat(38, 27, 40, 29, 0.3);
  [
    [35, 18],
    [43, 18],
    [34, 28],
    [45, 24],
  ].forEach((p) => crate(p[0], p[1]));

  for (let y = 32; y <= 46; y++) {
    put(8, y, '#');
    put(39, y, '#');
  }
  put(8, 39, 'D');
  put(39, 39, 'D');

  stairs(22, 32, 0, 1, 5, 4, 0.3);
  stairs(22, 46, 0, -1, 4, 4, 0.3);
  plat(20, 37, 27, 42, 1.5);
  lift(33, 37, 34, 38, 1.2, 5, 0);
  plat(33, 34, 38, 36, 1.2);
  [
    [13, 35],
    [13, 41],
    [34, 41],
    [34, 44],
    [13, 44],
    [17, 38],
  ].forEach((p) => put(p[0], p[1], '#'));
  crate(30, 40);
  crate(31, 40);

  [
    [42, 3],
    [34, 2],
    [42, 7],
    [36, 13],
    [34, 17],
    [45, 17],
    [39, 22],
    [33, 29],
    [12, 34],
    [35, 43],
    [36, 35],
    [4, 36],
    [43, 37],
    [43, 43],
    [30, 34],
    [24, 44],
  ].forEach((p) => put(p[0], p[1], 'E'));

  (
    [
      [33, 5, 'a'],
      [46, 7, 'h'],
      [43, 3, 'a'],
      [44, 4, 'h'],
      [33, 18, 'a'],
      [40, 22, 'h'],
      [45, 29, 'a'],
      [4, 34, 'h'],
      [43, 34, 'h'],
      [4, 44, 'a'],
      [44, 45, 'a'],
      [23, 39, 'h'],
      [24, 39, 'a'],
      [24, 40, 'a'],
      [36, 36, 'a'],
      [20, 45, 'h'],
    ] as [number, number, string][]
  ).forEach((p) => put(p[0], p[1], p[2]));

  const sc2 = (a: number, b: number, c: number, d: number, n: number, chChar: string) => {
    for (let k = 0, t = 0; k < n && t < 999; t++) {
      const x = (a + Math.random() * (c - a + 1)) | 0;
      const y = (b + Math.random() * (d - b + 1)) | 0;
      const i = y * N + x;
      if (M[y][x] === '.' && !hm[i] && !ac[i] && !cv[i * 2] && !cv[i * 2 + 1]) {
        M[y][x] = chChar;
        k++;
      }
    }
  };

  const crates2 = (a: number, b: number, c: number, d: number, n: number) => {
    for (let k = 0, t = 0; k < n && t < 999; t++) {
      const x = (a + Math.random() * (c - a + 1)) | 0;
      const y = (b + Math.random() * (d - b + 1)) | 0;
      const i = y * N + x;
      if (
        M[y][x] === '.' &&
        !hm[i] &&
        !ac[i] &&
        !cv[i * 2] &&
        !cv[i * 2 + 1] &&
        !lifts.some((l) => x >= l.a - 1 && x <= l.c + 1 && y >= l.b - 1 && y <= l.d + 1)
      ) {
        hm[i] = 1;
        k++;
      }
    }
  };

  outd(48, 1, 70, 30);
  room(48, 1, 70, 30);
  room(48, 32, 70, 46);
  room(2, 48, 46, 70);
  room(48, 48, 70, 70);

  [
    [47, 7],
    [47, 24],
    [55, 31],
    [47, 39],
    [24, 47],
    [10, 47],
    [40, 47],
  ].forEach((p) => put(p[0], p[1], 'D'));

  slime(53, 8, 66, 12);
  plat(59, 8, 60, 12, 0.3);
  stairs(62, 20, 1, 0, 2, 3, 0.6);
  plat(64, 15, 70, 28, 1.2);
  lift(66, 13, 67, 14, 1.2, 5, 0);
  conv(49, 18, 60, 18, 1, 0);
  conv(49, 19, 60, 19, -1, 0);
  crates2(50, 3, 69, 29, 24);
  sc2(50, 2, 69, 29, 8, '#');

  [54, 60, 66].forEach((x) => {
    for (let y = 32; y <= 46; y++) put(x, y, '#');
    put(x, 35, 'D');
    put(x, 43, 'D');
  });
  plat(55, 38, 59, 42, 1.2);
  lift(57, 36, 58, 37, 1.2, 5, 0);
  slime(61, 36, 65, 42);
  plat(62, 36, 64, 42, 0.3);
  stairs(68, 46, 0, -1, 4, 2, 0.3);
  plat(67, 38, 70, 42, 1.5);
  conv(49, 38, 53, 38, 1, 0);

  stairs(4, 56, 0, -1, 5, 2, 0.3);
  plat(4, 50, 44, 51, 1.5);
  lift(30, 52, 31, 53, 1.5, 6, 0);
  conv(6, 60, 40, 60, 1, 0);
  conv(6, 61, 40, 61, -1, 0);
  slime(14, 64, 20, 68);
  plat(16, 64, 18, 68, 0.3);
  slime(28, 64, 34, 68);
  plat(30, 64, 32, 68, 0.3);
  crates2(8, 53, 44, 68, 40);

  plat(54, 56, 64, 66, 0.4);
  plat(56, 58, 62, 64, 0.8);
  plat(58, 60, 60, 62, 1.2);
  [
    [52, 52],
    [66, 52],
    [52, 68],
    [66, 68],
    [59, 53],
    [59, 69],
  ].forEach((p) => put(p[0], p[1], '#'));

  [
    [50, 2, 69, 29, 6, 3, 4],
    [3, 52, 45, 69, 7, 4, 6],
    [50, 50, 69, 69, 6, 4, 4],
  ].forEach((r) => {
    sc2(r[0], r[1], r[2], r[3], r[4], 'E');
    sc2(r[0], r[1], r[2], r[3], r[5], 'h');
    sc2(r[0], r[1], r[2], r[3], r[6], 'a');
  });
  [
    [49, 33, 53, 45, 1],
    [55, 33, 59, 45, 2],
    [61, 33, 65, 45, 2],
    [67, 33, 70, 45, 1],
  ].forEach((r) => sc2(r[0], r[1], r[2], r[3], r[4], 'E'));
  sc2(49, 33, 70, 45, 3, 'h');
  sc2(49, 33, 70, 45, 4, 'a');

  // Dead-end secret weapon rooms, Sniper tower, Boss door & Boss
  room(26, 11, 30, 19);
  put(28, 10, 'D');
  (
    [
      [27, 13, 'm'],
      [29, 13, 'a'],
      [28, 15, 'a'],
      [27, 17, 'h'],
      [29, 17, 'h'],
      [28, 18, 'a'],
      [30, 12, 'a'],
    ] as [number, number, string][]
  ).forEach((p) => put(p[0], p[1], p[2]));

  room(2, 10, 7, 12);
  put(4, 9, 'D');
  (
    [
      [3, 11, 'k'],
      [5, 11, 'a'],
      [6, 11, 'a'],
      [4, 12, 'h'],
      [6, 12, 'h'],
    ] as [number, number, string][]
  ).forEach((p) => put(p[0], p[1], p[2]));

  put(29, 23, 'l');
  put(27, 28, 'a');
  put(29, 28, 'a');
  put(28, 26, 'h');

  plat(51, 21, 58, 28, 1.2);
  stairs(49, 23, 1, 0, 2, 3, 0.6);
  stairs(52, 23, 1, 0, 1, 4, 1.8);
  plat(53, 23, 56, 26, 2.4);
  plat(54, 24, 55, 25, 3.6);
  jpad(53, 25);
  put(54, 24, 'n');

  plat(60, 24, 63, 27, 4.8);
  lift(60, 28, 61, 29, 4.8, 9, 0);
  (
    [
      [61, 25, 'h'],
      [62, 25, 'a'],
      [61, 26, 'a'],
      [62, 26, 'a'],
    ] as [number, number, string][]
  ).forEach((p) => put(p[0], p[1], p[2]));

  put(47, 60, 'G');
  put(59, 61, 'W');
  (
    [
      [5, 10, 'v'],
      [29, 11, 'v'],
      [28, 22, 'v'],
      [44, 58, 'v'],
      [44, 63, 'v'],
      [63, 25, 'v'],
      [45, 44, 'v'],
      [10, 45, 'v'],
      [4, 40, 'v'],
      [38, 60, 'v'],
    ] as [number, number, string][]
  ).forEach((p) => put(p[0], p[1], p[2]));

  // Upper decks & tall chambers
  const tall = (a: number, b: number, c: number, d: number, h: number) => {
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) ch[y * N + x] = h;
  };
  const deck = (a: number, b: number, c: number, d: number, h: number) => {
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) hu[y * N + x] = h;
  };
  const upperSpawns: [number, number, string][] = [];
  const up = (x: number, y: number, c: string) => upperSpawns.push([x, y, c]);
  const wallH = (x: number, y: number) => {
    let h = 3.2;
    for (const [a, b] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const yy = y + b;
      const xx = x + a;
      if (M[yy] && M[yy][xx] && M[yy][xx] !== '#') {
        h = Math.max(h, ch[yy * N + xx]);
      }
    }
    return h;
  };

  tall(10, 1, 20, 12, 8);
  tall(9, 32, 38, 46, 10);
  tall(2, 48, 46, 70, 10);

  put(11, 9, '.');
  put(11, 2, '.');
  put(19, 2, '.');
  stairs(10, 12, 0, -1, 8, 2, 0.5);
  deck(10, 1, 20, 4, 4.2);
  (
    [
      [15, 2, 'E'],
      [18, 3, 'a'],
      [12, 2, 'h'],
      [18, 2, 'v'],
    ] as [number, number, string][]
  ).forEach((p) => up(p[0], p[1], p[2]));

  stairs(9, 33, 1, 0, 8, 2, 0.5);
  deck(17, 33, 38, 36, 4.2);
  (
    [
      [30, 34, 'a'],
      [34, 35, 'h'],
      [36, 33, 'v'],
      [28, 35, 'E'],
      [33, 34, 'E'],
    ] as [number, number, string][]
  ).forEach((p) => up(p[0], p[1], p[2]));

  stairs(8, 69, 1, 0, 8, 2, 0.5);
  deck(16, 66, 40, 70, 4.2);
  (
    [
      [24, 68, 'a'],
      [30, 69, 'h'],
      [36, 67, 'v'],
      [20, 69, 'E'],
      [34, 68, 'E'],
      [38, 70, 'a'],
    ] as [number, number, string][]
  ).forEach((p) => up(p[0], p[1], p[2]));

  {
    const dk: number[] = [];
    for (let i = 0; i < N * N; i++) if (hu[i] > 0) dk.push(i);
    const im = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.3, 1),
      new THREE.MeshPhongMaterial({ map: textures.walls[2], color: 0x999999 }),
      dk.length || 1
    );
    const o = new THREE.Object3D();
    dk.forEach((i, j) => {
      o.position.set((i % N) + 0.5, hu[i] - 0.15, ((i / N) | 0) + 0.5);
      o.updateMatrix();
      im.setMatrixAt(j, o.matrix);
    });
    im.count = dk.length;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.name = 'deck';
    scene.add(im);
  }

  // Lava Realm (Eastern Platforming Sector: x 72..94, y 1..40) with animated 2-layer lava
  const lava = (a: number, b: number, c: number, d: number) => {
    const w = c - a + 1;
    const h = d - b + 1;
    const baseTex = textures.lava.clone();
    baseTex.repeat.set(w / 4, h / 4);
    baseTex.needsUpdate = true;
    const baseMat = new THREE.MeshBasicMaterial({
      map: baseTex,
      color: 0xffece0,
    });
    const baseMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), baseMat);
    baseMesh.rotation.x = -Math.PI / 2;
    baseMesh.position.set(a + w / 2, 0.055, b + h / 2);
    baseMesh.name = 'lava';
    scene.add(baseMesh);

    const glowTex = textures.lavaGlow.clone();
    glowTex.repeat.set(w / 5.5, h / 5.5);
    glowTex.needsUpdate = true;
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff8833,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowMat);
    glowMesh.rotation.x = -Math.PI / 2;
    glowMesh.position.set(a + w / 2, 0.072, b + h / 2);
    glowMesh.name = 'lavaGlow';
    scene.add(glowMesh);

    const baseU0 = (a / 4) % 1;
    const glowU0 = (a / 5.5) % 1;
    baseTex.offset.set(baseU0, 0);
    glowTex.offset.set(glowU0, 0);

    lavas.push({
      baseTex,
      glowTex,
      glowMat,
      baseU0,
      glowU0,
      phase: lavas.length * 1.7,
    });
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) ac[y * N + x] = 2;
  };
  const tpadMat = new THREE.MeshPhongMaterial({
    color: 0xaa44ff,
    emissive: 0x6622aa,
  });
  const tpad = (x: number, y: number, tx: number, tz: number) => {
    tps.push([x + 0.5, y + 0.5, tx, tz]);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20), tpadMat);
    m.position.set(x + 0.5, hm[y * N + x] + 0.04, y + 0.5);
    m.name = 'teleporter';
    scene.add(m);
  };

  room(72, 1, 94, 40);
  tall(72, 1, 94, 40, 12);
  put(71, 6, 'D');
  lava(77, 1, 94, 40);
  lava(72, 13, 76, 40);

  [
    [78, 5, 79, 6, 0.6],
    [81, 5, 82, 6, 0.6],
    [84, 5, 85, 6, 1.2],
    [87, 5, 88, 6, 1.2],
    [90, 5, 91, 6, 1.8],
    [90, 8, 91, 9, 2.4],
    [90, 11, 91, 12, 3],
    [90, 14, 91, 15, 3.6],
    [90, 17, 91, 18, 4.2],
    [87, 17, 88, 18, 4.8],
    [84, 17, 85, 18, 4.8],
    [81, 17, 82, 18, 5.4],
    [78, 17, 79, 18, 5.4],
    [78, 24, 82, 28, 5.4],
    [84, 26, 84, 27, 6],
    [86, 26, 86, 27, 6.6],
    [88, 23, 94, 30, 6.6],
  ].forEach((p) => plat(p[0], p[1], p[2], p[3], p[4]));
  lift(78, 19, 79, 20, 5.4, 6, 0);
  lift(78, 22, 79, 23, 5.4, 6, 0.3);

  (
    [
      [73, 3, 'a'],
      [75, 3, 'h'],
      [74, 10, 'v'],
      [76, 10, 'a'],
      [91, 12, 'E'],
      [82, 18, 'E'],
      [80, 26, 'E'],
      [91, 26, 'E'],
      [93, 29, 'E'],
      [90, 24, 'l'],
      [92, 24, 'v'],
      [93, 26, 'v'],
      [90, 29, 'a'],
      [91, 29, 'a'],
      [92, 29, 'h'],
      [94, 24, 'n'],
    ] as [number, number, string][]
  ).forEach((p) => put(p[0], p[1], p[2]));
  tpad(91, 27, 73.5, 6.5);

  // Expand wide doors (including Boss Door 'G')
  {
    const ds: [number, number, string][] = [];
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        if ('DRBG'.includes(M[y][x])) ds.push([x, y, M[y][x]]);
      }
    }
    const fx = (x: number, y: number) =>
      Boolean(M[y] && M[y][x] && M[y][x] !== '#' && !'DRBG'.includes(M[y][x]));
    for (const [x, y, c] of ds) {
      const h = fx(x, y - 1) && fx(x, y + 1);
      const ax = h ? 1 : 0;
      const ay = h ? 0 : 1;
      for (const sg of [-1, 1]) {
        for (let k = 1; k <= 2; k++) {
          const px = x + ax * sg * k;
          const py = y + ay * sg * k;
          if (M[py][px] !== '#' || !fx(px + ay, py + ax) || !fx(px - ay, py - ax)) break;
          M[py][px] = c;
        }
      }
    }
  }

  // Sky / moon / directional + hemisphere lighting
  const dl0 = new THREE.DirectionalLight(0xaac4ff, 0.75);
  dl0.position.set(5, 10, 3);
  scene.add(dl0);
  scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x6a5544, 0.85));

  {
    const starPositions: number[] = [];
    for (let i = 0; i < 500; i++) {
      const a = Math.random() * 6.28;
      const b = Math.random() * 1.3 + 0.15;
      starPositions.push(
        N / 2 + Math.cos(a) * Math.cos(b) * 60,
        Math.sin(b) * 60,
        N / 2 + Math.sin(a) * Math.cos(b) * 60
      );
    }
    const gm = new THREE.BufferGeometry();
    gm.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    scene.add(
      new THREE.Points(
        gm,
        new THREE.PointsMaterial({ size: 0.6, fog: false, color: 0xbbccff })
      )
    );
    const moon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: textures.glow, color: 0xaaccff, fog: false })
    );
    moon.scale.setScalar(10);
    moon.position.set(N / 2 + 25, 40, N / 2 - 30);
    scene.add(moon);
  }

  [
    [0xaa22ff, 1.8, 22, 24, 2.8, 40],
    [0xff6a1a, 1.6, 20, 39, 2.6, 22],
    [0xff5522, 1.8, 20, 15, 2.6, 6],
    [0x3366ff, 1.5, 18, 27, 2.4, 5],
    [0xff2200, 2.0, 24, 13, 2.6, 22],
    [0x22ff66, 1.4, 16, 29, 2.4, 26],
  ].forEach((l) => {
    const p = new THREE.PointLight(l[0], l[1], l[2], 0.8);
    p.position.set(l[3], l[4], l[5]);
    scene.add(p);
  });

  const enemySpawns: [number, number, boolean?, boolean?][] = [];
  const itemSpawns: [number, number, string, boolean?][] = [];
  const doors: DoorEntity[] = [];
  let playerStart: [number, number] = [2.5, 2.5];

  const dm = new THREE.Object3D();
  const wallCells: [number, number][][] = [[], [], [], []];
  const platCells: number[] = [];
  const DC: Record<string, [number, number, number]> = {
    D: [210, 170, 20],
    R: [220, 30, 30],
    B: [40, 90, 240],
    X: [40, 230, 70],
    G: [170, 40, 230],
  };

  const doorGeo = new THREE.BoxGeometry(1, 3.2, 1);
  const doorMaterials: Record<string, THREE.MeshPhongMaterial> = {};
  for (const [key, rgb] of Object.entries(DC)) {
    doorMaterials[key] = new THREE.MeshPhongMaterial({
      map: textures.getDoorTexture(key, rgb),
      emissive: 0x111111,
    });
  }

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const c = M[y][x];
      const i = y * N + x;
      const wallKind = x >= 32 ? (y > 14 ? 2 : 1) : y > 13 ? 3 : x > 21 ? 2 : 1;
      if (c === '#') {
        solid[i] = 1;
        if (
          [M[y - 1]?.[x], M[y + 1]?.[x], M[y][x - 1], M[y][x + 1]].some(
            (v) => v && v !== '#'
          )
        ) {
          wallCells[wallKind].push([x, y]);
        }
      } else if (DC[c]) {
        solid[i] = 2;
        const m = new THREE.Mesh(doorGeo, doorMaterials[c]);
        m.position.set(x + 0.5, 1.6, y + 0.5);
        scene.add(m);
        doors.push({ m, i, x: x + 0.5, z: y + 0.5, t: c, o: 0 });
        const hh = wallH(x, y);
        if (hh > 3.25) {
          const lintel = new THREE.Mesh(
            new THREE.BoxGeometry(1, hh - 3.2, 1),
            new THREE.MeshPhongMaterial({ map: textures.walls[wallKind] })
          );
          lintel.position.set(x + 0.5, 3.2 + (hh - 3.2) / 2, y + 0.5);
          lintel.name = 'lintel';
          scene.add(lintel);
        }
      } else if (c === 'E') {
        enemySpawns.push([x + 0.5, y + 0.5, false, false]);
      } else if (c === 'W') {
        enemySpawns.push([x + 0.5, y + 0.5, true, false]);
      } else if (c === 'P') {
        playerStart = [x + 0.5, y + 0.5];
      } else if (c !== '.') {
        itemSpawns.push([x + 0.5, y + 0.5, c, false]);
      }
      if (hm[i] > 0) platCells.push(i);
    }
  }

  upperSpawns.forEach((u) => {
    if (u[2] === 'E') {
      enemySpawns.push([u[0] + 0.5, u[1] + 0.5, false, true]);
    } else {
      itemSpawns.push([u[0] + 0.5, u[1] + 0.5, u[2], true]);
    }
  });

  const treasureSpawns: [number, number, number, number][] = [];
  for (let n = 0, tries = 0; n < 260 && tries < 9000; tries++) {
    const x = (1 + Math.random() * (N - 2)) | 0;
    const y = (1 + Math.random() * (N - 2)) | 0;
    const i = y * N + x;
    if (
      M[y][x] !== '.' ||
      ac[i] ||
      cv[i * 2] ||
      cv[i * 2 + 1] ||
      lifts.some((l) => x >= l.a && x <= l.c && y >= l.b && y <= l.d)
    ) {
      continue;
    }
    const r = Math.random();
    treasureSpawns.push([x + 0.5, y + 0.5, 0, r < 0.55 ? 0 : r < 0.85 ? 1 : r < 0.95 ? 2 : 3]);
    n++;
  }
  [
    [79, 5],
    [82, 5],
    [85, 5],
    [88, 5],
    [91, 5],
    [91, 9],
    [91, 12],
    [91, 15],
    [91, 18],
    [88, 18],
    [85, 18],
    [82, 18],
    [79, 18],
    [80, 26],
    [94, 24],
    [93, 28],
  ].forEach((p, k) => treasureSpawns.push([p[0] + 0.5, p[1] + 0.5, 0, 1 + (k % 3)]));

  const wallGeo = new THREE.BoxGeometry(1, 3.2, 1);
  const uv = wallGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 3);

  for (let k = 1; k < 4; k++) {
    const cells = wallCells[k];
    const im = new THREE.InstancedMesh(
      wallGeo,
      new THREE.MeshPhongMaterial({ map: textures.walls[k] }),
      cells.length
    );
    cells.forEach((p, j) => {
      const hh = wallH(p[0], p[1]);
      dm.position.set(p[0] + 0.5, hh / 2, p[1] + 0.5);
      dm.scale.set(1, hh / 3.2, 1);
      dm.updateMatrix();
      im.setMatrixAt(j, dm.matrix);
    });
    dm.scale.set(1, 1, 1);
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    scene.add(im);
  }

  {
    const im = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshPhongMaterial({ map: textures.walls[2], color: 0xbbbbbb }),
      platCells.length
    );
    platCells.forEach((i, j) => {
      const h = hm[i];
      dm.position.set((i % N) + 0.5, h / 2, ((i / N) | 0) + 0.5);
      dm.scale.set(1, h, 1);
      dm.updateMatrix();
      im.setMatrixAt(j, dm.matrix);
    });
    dm.scale.set(1, 1, 1);
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    scene.add(im);
  }

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(N, N),
    new THREE.MeshPhongMaterial({ map: textures.floor })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(N / 2, 0, N / 2);
  scene.add(floorMesh);

  outs.forEach((o) => {
    const w = o[2] - o[0] + 1;
    const h = o[3] - o[1] + 1;
    const t = textures.dirt.clone();
    t.repeat.set(w, h);
    t.needsUpdate = true;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshPhongMaterial({ map: t })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(o[0] + w / 2, 0.01, o[1] + h / 2);
    scene.add(m);
  });

  {
    const ceilPositions: [number, number][] = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!outs.some((o) => x >= o[0] && x <= o[2] && y >= o[1] && y <= o[3])) {
          ceilPositions.push([x, y]);
        }
      }
    }
    const g2 = new THREE.PlaneGeometry(1, 1);
    g2.rotateX(Math.PI / 2);
    const tc = textures.ceiling.clone();
    tc.repeat.set(1, 1);
    tc.needsUpdate = true;
    const im = new THREE.InstancedMesh(
      g2,
      new THREE.MeshPhongMaterial({ map: tc }),
      ceilPositions.length
    );
    ceilPositions.forEach((p, j) => {
      dm.position.set(p[0] + 0.5, ch[p[1] * N + p[0]], p[1] + 0.5);
      dm.updateMatrix();
      im.setMatrixAt(j, dm.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    scene.add(im);
  }

  return {
    hm,
    hu,
    ch,
    lf,
    solid,
    cv,
    ac,
    oa,
    jp,
    tps,
    lifts,
    convs,
    lavas,
    doors,
    enemySpawns,
    itemSpawns,
    treasureSpawns,
    playerStart,
  };
}
