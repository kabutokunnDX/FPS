import * as THREE from 'three';

export const GRID_SIZE = 96;

export type GamePhase = 'title' | 'play' | 'pause' | 'dead' | 'win';

export type TouchControlId = 'joy' | 'fire' | 'jump' | 'swap' | 'heal';

export interface TouchControlOverride {
  x: number;
  y: number;
  scale: number;
}

export type CustomTouchLayout = Partial<Record<TouchControlId, TouchControlOverride>>;

export type KeyBindAction =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'jump'
  | 'sprint'
  | 'fire'
  | 'swap'
  | 'heal'
  | 'minimap'
  | 'pause';

export type KeyBindings = Record<KeyBindAction, string>;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  forward: 'w',
  backward: 's',
  left: 'a',
  right: 'd',
  jump: 'e',
  sprint: 'Shift',
  fire: ' ',
  swap: 'q',
  heal: 'h',
  minimap: 'm',
  pause: 'p',
};

export interface GameSettings {
  bob: number;
  fov: number;
  sens: number;
  bgm: number;
  sfx: number;
  inv: number;
  rb: number;
  q: number;
  touchControls?: boolean;
  keyBinds?: Partial<KeyBindings>;
  hudLayout?: CustomTouchLayout;
}

export const DEFAULT_SETTINGS: GameSettings = {
  bob: 1,
  fov: 78,
  sens: 1,
  bgm: 0.8,
  sfx: 1,
  inv: 0,
  rb: 0,
  q: 1.5,
  keyBinds: { ...DEFAULT_KEY_BINDINGS },
  hudLayout: {},
};

export interface WeaponDef {
  name: string;
  cd: number;
  pellets: number;
  damage: number;
  spread: number;
  muzzleZ: number;
}

export const WEAPONS: readonly WeaponDef[] = [
  { name: 'PISTOL', cd: 0.28, pellets: 1, damage: 24, spread: 0.015, muzzleZ: -0.3 },
  { name: 'SHOTGUN', cd: 0.55, pellets: 8, damage: 16, spread: 0.14, muzzleZ: -0.64 },
  { name: 'CHAINGUN', cd: 0.09, pellets: 1, damage: 11, spread: 0.07, muzzleZ: -0.8 },
  { name: 'AK-47', cd: 0.11, pellets: 1, damage: 20, spread: 0.04, muzzleZ: -0.82 },
  { name: 'SMG', cd: 0.07, pellets: 1, damage: 11, spread: 0.06, muzzleZ: -0.55 },
  { name: 'SNIPER', cd: 1.0, pellets: 1, damage: 150, spread: 0.002, muzzleZ: -1.0 },
  { name: 'ROCKET', cd: 1.1, pellets: 0, damage: 0, spread: 0, muzzleZ: -0.8 },
];

export const WEAPON_PICKUP_MAP: Record<string, number> = {
  s: 1,
  c: 2,
  k: 3,
  m: 4,
  n: 5,
  l: 6,
};

export const WEAPON_PICKUP_AMMO = [0, 8, 40, 40, 60, 8, 5] as const;
export const AMMO_BOX_AMOUNTS = [15, 6, 30, 24, 36, 5, 2] as const;

export interface PlayerState {
  x: number;
  z: number;
  y: number;
  vy: number;
  dip: number;
  foot: number;
  fh: number;
  a: number;
  pitch: number;
  hp: number;
  armor: number;
  am: number[];
}

export interface MonsterEntity {
  G: THREE.Group;
  mt: THREE.MeshPhongMaterial[];
  lL: THREE.Group;
  lR: THREE.Group;
  kL: THREE.Group;
  kR: THREE.Group;
  aL: THREE.Group;
  aR: THREE.Group;
  eL: THREE.Group;
  eR: THREE.Group;
  x: number;
  z: number;
  big: boolean;
  boss: boolean;
  sc: number;
  k2: number;
  hp: number;
  maxHp: number;
  st: number;
  cd: number;
  fl: number;
  pn: number;
  att: number;
  dead: number;
  dt: number;
  ph: number;
  vt: number;
  sn: boolean;
  cs: boolean;
  lost: number;
  pt: number;
  pi: number;
  stt: number;
  sx: number;
  sz: number;
  lk: [number, number, number] | null;
  path: [number, number][] | null;
  r: number;
  fh: number;
  sd?: number;
  bn?: number;
  bt?: number;
  hsx?: boolean;
}

export interface ItemEntity {
  m: THREE.Group;
  x: number;
  z: number;
  t: string;
  got: number;
  fh: number;
}

export interface TreasureEntity {
  m: THREE.Group;
  x: number;
  z: number;
  fh: number;
  v: number;
  got: number;
}

export interface DoorEntity {
  m: THREE.Mesh;
  i: number;
  x: number;
  z: number;
  t: string;
  o: number;
}

export interface LiftEntity {
  a: number;
  b: number;
  c: number;
  d: number;
  hi: number;
  per: number;
  ph: number;
  h: number;
  m: THREE.Mesh;
}

export interface ConveyorEntity {
  t: THREE.CanvasTexture;
  dx: number;
}

export interface LavaEntity {
  baseTex: THREE.CanvasTexture;
  glowTex: THREE.CanvasTexture;
  glowMat: THREE.MeshBasicMaterial;
  baseU0: number;
  glowU0: number;
  phase: number;
}

export interface ProjectileEntity {
  m: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  dm: number;
}

export interface RocketEntity {
  m: THREE.Sprite;
  v: THREE.Vector3;
}

export interface BlastFlashEntity {
  m: THREE.Sprite;
  t: number;
}

export interface BloodParticle {
  m: THREE.Mesh;
  v: THREE.Vector3;
  on: number;
  h?: number;
}

export interface OverlaySummary {
  phase: GamePhase;
  kills: number;
  totalEnemies: number;
  score: number;
  timeSec: number;
  treasures: number;
  totalTreasures: number;
  openSettings?: boolean;
}
