import * as THREE from 'three';
import { GameAudio } from './audio';
import { drawHud, getTouchLayout, invalidateMinimapCache } from './hud';
import { buildLevel, LevelData } from './level';
import { createModelBank, ModelBank } from './models';
import { createGameTextures, GameTextures } from './textures';
import {
  AMMO_BOX_AMOUNTS,
  BlastFlashEntity,
  BloodParticle,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_SETTINGS,
  GamePhase,
  GameSettings,
  GRID_SIZE,
  ItemEntity,
  KeyBindings,
  MonsterEntity,
  OverlaySummary,
  PlayerState,
  ProjectileEntity,
  RocketEntity,
  TreasureEntity,
  WEAPON_PICKUP_AMMO,
  WEAPON_PICKUP_MAP,
  WEAPONS,
} from './types';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class HellboundEngine {
  private container: HTMLElement;
  private hudCanvas: HTMLCanvasElement;
  private hudCtx: CanvasRenderingContext2D;
  private onOverlayChange: (summary: OverlaySummary | null) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: GameTextures;
  private models: ModelBank;
  private level: LevelData;
  private audio: GameAudio;

  private gun: THREE.Group;
  private gunViews: THREE.Group[];
  private pump: THREE.Mesh;
  private bar: THREE.Group;
  private flashSprite: THREE.Sprite;
  private flashLight: THREE.PointLight;

  private bp: BloodParticle[] = [];
  private dc: THREE.Mesh[] = [];
  private di = 0;

  private touchEnabled = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  private phase: GamePhase = 'title';
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private player: PlayerState = {
    x: 2.5,
    z: 2.5,
    y: 1,
    vy: 0,
    dip: 0,
    foot: 0,
    fh: 0,
    a: 0,
    pitch: 0,
    hp: 100,
    armor: 0,
    am: [50, 0, 0, 0, 0, 0, 0],
  };

  private enemies: MonsterEntity[] = [];
  private items: ItemEntity[] = [];
  private treasures: TreasureEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private rockets: RocketEntity[] = [];
  private blastFlashes: BlastFlashEntity[] = [];
  private have: boolean[] = [true, false, false, false, false, false, false];
  private wp = 0;
  private med = 0;
  private keysHeld: { r?: boolean; b?: boolean } = {};
  private kills = 0;
  private tm = 0;
  private fireT = 9;
  private flash = 0;
  private bob = 0;
  private mv = 0;
  private smoothMv = 0;
  private sprintBlend = 0;
  private strafeTilt = 0;
  private dipTarget = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private shakeTime = 0;
  private lookSwayX = 0;
  private lookSwayY = 0;
  private hurtF = 0;
  private pickF = 0;
  private msg = '';
  private msgT = 0;
  private mm = true;
  private shake = 0;
  private endT = 0;
  private fs = 0;
  private hbT = 0;
  private ac2 = 0;
  private dt = 0.016;
  private score = 0;
  private tg = 0;
  private tc = true;
  private swapSpin = 0;
  private sprintNow = false;
  private overlayShown = true;
  private keyCaptureActive = false;

  private readonly navVisited = new Int32Array(GRID_SIZE * GRID_SIZE * 2);
  private readonly navParent = new Int32Array(GRID_SIZE * GRID_SIZE * 2);
  private readonly navQueue = new Int32Array(GRID_SIZE * GRID_SIZE * 2);
  private navStamp = 0;

  private keys: Record<string, boolean> = {};
  private firing = false;
  private pointerLockWasActive = false;
  private dragLookActive = false;
  private dragLastX = 0;
  private dragLastY = 0;

  private joystick: { id: number | null; x0: number; y0: number; x: number; y: number } = {
    id: null,
    x0: 0,
    y0: 0,
    x: 0,
    y: 0,
  };
  private lookTouch: { id: number | null; x: number; y: number } = {
    id: null,
    x: 0,
    y: 0,
  };
  private fireTouch: { id: number | null; x: number; y: number } = {
    id: null,
    x: 0,
    y: 0,
  };

  private frameId = 0;
  private lastTime = performance.now();
  private disposed = false;

  private readonly _dir0 = new THREE.Vector3();
  private readonly _dir = new THREE.Vector3();
  private readonly _spread = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    hudCanvas: HTMLCanvasElement,
    onOverlayChange: (summary: OverlaySummary | null) => void
  ) {
    this.container = container;
    this.hudCanvas = hudCanvas;
    this.hudCtx = hudCanvas.getContext('2d')!;
    this.onOverlayChange = onOverlayChange;

    try {
      const saved = JSON.parse(localStorage.getItem('hb_st') || '{}') as Partial<GameSettings>;
      Object.assign(this.settings, saved);
    } catch {}
    if (typeof this.settings.touchControls === 'boolean') {
      this.touchEnabled = this.settings.touchControls;
    }

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.settings.q)
    );
    this.renderer.domElement.style.position = 'fixed';
    this.renderer.domElement.style.inset = '0';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.05, 120);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.scene.background = new THREE.Color(0x16121a);
    this.scene.fog = new THREE.FogExp2(0x16121a, 0.024);
    this.scene.add(new THREE.AmbientLight(0xd0c0c0, 1.1));
    this.camera.add(new THREE.PointLight(0xffe0b2, 2.2, 26, 0.7));

    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createGameTextures(maxAniso);
    this.models = createModelBank(this.textures);
    this.level = buildLevel(this.scene, this.textures);
    invalidateMinimapCache();

    const rig = this.models.createWeaponRig();
    this.gun = rig.gun;
    this.gunViews = rig.views;
    this.pump = rig.pump;
    this.bar = rig.bar;
    this.flashSprite = rig.flashSprite;
    this.flashLight = rig.flashLight;
    this.camera.add(this.gun);

    const bloodGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(bloodGeo, new THREE.MeshBasicMaterial({ color: 0xb00808 }));
      m.visible = false;
      this.scene.add(m);
      this.bp.push({ m, v: new THREE.Vector3(), on: 0, h: -1 });
    }
    const decalGeo = new THREE.CircleGeometry(0.2, 8);
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ color: 0x6a0606 }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.dc.push(m);
    }

    this.audio = new GameAudio(
      () => ({ x: this.player.x, z: this.player.z, a: this.player.a }),
      () => this.phase === 'play'
    );
    this.audio.setVolumes(this.settings.bgm, this.settings.sfx);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResize();
    this.resetGame();
    this.phase = 'title';
    this.emitOverlay('title');
    this.bindEvents();
    this.startLoop();
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public getTouchEnabled(): boolean {
    return this.touchEnabled;
  }

  public setKeyCaptureActive(active: boolean) {
    this.keyCaptureActive = active;
  }

  private getKeyBinds(): KeyBindings {
    return { ...DEFAULT_KEY_BINDINGS, ...(this.settings.keyBinds || {}) };
  }

  private isKeyBound(kb: KeyBindings, keyName: string): boolean {
    return Object.values(kb).includes(keyName);
  }

  public updateSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]) {
    this.settings[key] = value;
    try {
      localStorage.setItem('hb_st', JSON.stringify(this.settings));
    } catch {}
    if (key === 'q') {
      this.renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.settings.q)
      );
      this.handleResize();
    } else if (key === 'bgm' || key === 'sfx') {
      this.audio.setVolumes(this.settings.bgm, this.settings.sfx);
    } else if (key === 'touchControls') {
      this.touchEnabled = Boolean(value);
      if (this.touchEnabled) this.tc = true;
    }
  }

  private emitOverlay(phase: GamePhase | null, openSettings = false) {
    if (!phase) {
      this.overlayShown = false;
      this.onOverlayChange(null);
      return;
    }
    this.overlayShown = true;
    this.firing = false;
    this.joystick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
    this.lookTouch.id = null;
    this.fireTouch.id = null;
    this.onOverlayChange({
      phase,
      kills: this.kills,
      totalEnemies: this.enemies.length,
      score: this.score,
      timeSec: this.tm,
      treasures: this.tg,
      totalTreasures: this.treasures.length,
      openSettings,
    });
  }

  public unlockAudio() {
    this.audio.unlock();
  }

  public startOrResume() {
    this.audio.unlock();
    if (this.phase !== 'pause') {
      this.resetGame();
    }
    this.phase = 'play';
    this.emitOverlay(null);
    if (!this.touchEnabled) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | void;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {}
    }
  }

  public restart() {
    this.audio.unlock();
    this.resetGame();
    this.phase = 'play';
    this.emitOverlay(null);
    if (!this.touchEnabled) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | void;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {}
    }
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  private floorHeightAt(x: number, z: number): number {
    const N = GRID_SIZE;
    const ix = clamp(x | 0, 0, N - 1);
    const iz = clamp(z | 0, 0, N - 1);
    return this.level.hm[iz * N + ix];
  }

  private spawnFloorHeight(x: number, z: number, upper?: boolean): number {
    const N = GRID_SIZE;
    const ix = clamp(x | 0, 0, N - 1);
    const iz = clamp(z | 0, 0, N - 1);
    return upper ? this.level.hu[iz * N + ix] : this.level.hm[iz * N + ix];
  }

  private isBlocked(x: number, y: number, z: number): boolean {
    const N = GRID_SIZE;
    const ix = x | 0;
    const iz = z | 0;
    if (ix < 0 || ix >= N || iz < 0 || iz >= N) return true;
    const i = iz * N + ix;
    return (
      Boolean(this.level.solid[i]) ||
      y < this.level.hm[i] ||
      (this.level.hu[i] > 0 && y <= this.level.hu[i] + 0.04 && y >= this.level.hu[i] - 0.36) ||
      (y > this.level.ch[i] && !this.level.oa[i]) ||
      y > 60
    );
  }

  private rayMarch(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    max: number,
    step = 0.1
  ): number {
    for (let t = step; t < max; t += step) {
      if (this.isBlocked(ox + dx * t, oy + dy * t, oz + dz * t)) return t;
    }
    return max;
  }

  private groundHeight(x: number, z: number, r: number, ft = 0): number {
    const N = GRID_SIZE;
    let m = 0;
    for (const [a, b] of [
      [-r, -r],
      [r, -r],
      [-r, r],
      [r, r],
    ]) {
      const ix = (x + a) | 0;
      const iz = (z + b) | 0;
      if (ix < 0 || ix >= N || iz < 0 || iz >= N) return 99;
      const i = iz * N + ix;
      if (this.level.solid[i]) return 99;
      const v =
        this.level.hu[i] > 0 && ft >= this.level.hu[i] - 0.7
          ? this.level.hu[i]
          : this.level.hm[i];
      if (v > m) m = v;
    }
    return m;
  }

  private hasLavaUnder(x: number, z: number, r: number): boolean {
    const N = GRID_SIZE;
    for (const [a, b] of [
      [-r, -r],
      [r, -r],
      [-r, r],
      [r, r],
    ]) {
      const ix = clamp((x + a) | 0, 0, N - 1);
      const iz = clamp((z + b) | 0, 0, N - 1);
      const i = iz * N + ix;
      if (this.level.ac[i] === 2 && this.level.hm[i] < 0.25) return true;
    }
    return false;
  }

  private moveEntity(
    o: { x: number; z: number; fh: number; foot?: number },
    dx: number,
    dz: number,
    r: number
  ) {
    const isPlayer = o.foot !== undefined;
    const ft = isPlayer ? (o.foot ?? 0) : o.fh;
    const h = Math.max(this.groundHeight(o.x, o.z, r, ft), o.foot || 0);
    if (dx !== 0) {
      const gx = this.groundHeight(o.x + dx, o.z, r, ft);
      const canX = isPlayer
        ? gx <= h + 0.7
        : gx <= h + 0.7 && gx >= h - 0.85 && !(gx < 0.25 && this.hasLavaUnder(o.x + dx, o.z, r));
      if (canX) o.x += dx;
    }
    if (dz !== 0) {
      const gz = this.groundHeight(o.x, o.z + dz, r, ft);
      const canZ = isPlayer
        ? gz <= h + 0.7
        : gz <= h + 0.7 && gz >= h - 0.85 && !(gz < 0.25 && this.hasLavaUnder(o.x, o.z + dz, r));
      if (canZ) o.z += dz;
    }
    o.fh = this.groundHeight(o.x, o.z, r, ft);
  }

  private spawnBlood(x: number, y: number, z: number, n: number) {
    let rem = n;
    if (this.settings.rb) {
      rem = Math.min(this.bp.length, Math.ceil(n * 1.6));
      if (rem >= 40) this.audio.coin();
    }
    for (const p of this.bp) {
      if (rem <= 0) break;
      if (p.on) continue;
      rem--;
      p.on = 1;
      p.h = this.settings.rb ? Math.random() : -1;
      (p.m.material as THREE.MeshBasicMaterial).color.setHSL(
        p.h >= 0 ? p.h : 0,
        p.h >= 0 ? 1 : 0.9,
        p.h >= 0 ? 0.55 : 0.36
      );
      p.m.visible = true;
      p.m.position.set(x, y, z);
      p.v.set((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4);
    }
  }

  private resetGame() {
    this.enemies.forEach((e) => this.scene.remove(e.G));
    this.items.forEach((i) => this.scene.remove(i.m));
    this.projectiles.forEach((p) => this.scene.remove(p.m));
    this.rockets.forEach((r) => this.scene.remove(r.m));
    this.blastFlashes.forEach((b) => this.scene.remove(b.m));
    this.treasures.forEach((t) => this.scene.remove(t.m));

    this.level.doors.forEach((d) => {
      d.m.position.y = 1.6;
      d.o = 0;
      this.level.solid[d.i] = 2;
    });
    this.bp.forEach((p) => {
      p.on = 0;
      p.m.visible = false;
    });
    this.dc.forEach((m) => {
      m.visible = false;
    });

    this.player = {
      x: this.level.playerStart[0],
      z: this.level.playerStart[1],
      y: 1,
      vy: 0,
      dip: 0,
      foot: 0,
      fh: 0,
      a: 0,
      pitch: 0,
      hp: 100,
      armor: 0,
      am: [50, 0, 0, 0, 0, 0, 0],
    };

    this.enemies = this.level.enemySpawns.map((p, i) => {
      const boss = Boolean(p[2]);
      const upper = Boolean(p[3]);
      const big = boss || i % 3 === 1;
      const sc = boss ? 1.45 : big ? 0.72 : 0.62;
      const mo = this.models.createMonsterModel(big, boss);
      const fh = this.spawnFloorHeight(p[0], p[1], upper);
      mo.G.scale.setScalar(sc);
      mo.G.position.set(p[0], fh, p[1]);
      this.scene.add(mo.G);
      const maxHp = boss ? 1500 : big ? 100 : 60;
      return {
        ...mo,
        x: p[0],
        z: p[1],
        big,
        boss,
        sc,
        k2: (sc / 0.62) ** 2,
        hp: maxHp,
        maxHp,
        st: 0,
        cd: 1,
        fl: 0,
        pn: 0,
        att: 0,
        dead: 0,
        dt: 0,
        ph: 0,
        vt: 0,
        sn: false,
        cs: false,
        lost: 0,
        pt: 0,
        pi: 1,
        stt: 0,
        sx: p[0],
        sz: p[1],
        lk: null,
        path: null,
        r: big ? 0.7 : 0.55,
        fh,
      };
    });

    this.items = this.level.itemSpawns.map((p) => {
      const m = this.models.createItemModel(p[2]);
      const fh = this.spawnFloorHeight(p[0], p[1], Boolean(p[3]));
      m.position.set(p[0], fh + 0.5, p[1]);
      this.scene.add(m);
      return { m, x: p[0], z: p[1], t: p[2], got: 0, fh };
    });

    this.treasures = this.level.treasureSpawns.map((p) => {
      const m = this.models.createTreasureModel(p[3]);
      const fh = this.floorHeightAt(p[0], p[1]);
      m.position.set(p[0], fh + 0.5, p[1]);
      this.scene.add(m);
      return {
        m,
        x: p[0],
        z: p[1],
        fh,
        v: [50, 150, 300, 600][p[3]],
        got: 0,
      };
    });

    this.projectiles = [];
    this.rockets = [];
    this.blastFlashes = [];
    this.kills = 0;
    this.tm = 0;
    this.fireT = 9;
    this.hurtF = 0;
    this.pickF = 0;
    this.endT = 0;
    this.ac2 = 0;
    this.have = [true, false, false, false, false, false, false];
    this.wp = 0;
    this.med = 0;
    this.keysHeld = {};
    this.score = 0;
    this.tg = 0;
    this.msg = '';
    this.msgT = 0;
    this.sprintNow = false;
    this.smoothMv = 0;
    this.sprintBlend = 0;
    this.strafeTilt = 0;
    this.dipTarget = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.shake = 0;
    this.shakeTime = 0;
    this.lookSwayX = 0;
    this.lookSwayY = 0;
    this.firing = false;
    this.joystick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
    this.lookTouch = { id: null, x: 0, y: 0 };
    this.fireTouch = { id: null, x: 0, y: 0 };
  }

  private showMessage(t: string) {
    this.msg = t;
    this.msgT = 1.8;
  }

  private jump() {
    if (this.phase === 'play' && !this.player.vy && this.player.y <= this.player.fh + 1.08) {
      this.player.vy = 7.8;
      this.audio.jump();
    }
  }

  private useMed() {
    if (this.med > 0 && this.player.hp < 100 && this.phase === 'play') {
      this.med = 0;
      this.player.hp = Math.min(100, this.player.hp + 50);
      this.pickF = 0.25;
      this.audio.pickup();
      this.showMessage('MEDKIT USED +50');
    }
  }

  private damagePlayer(n: number) {
    if (this.phase !== 'play') return;
    if (this.player.armor > 0) {
      const a = Math.min(this.player.armor, Math.ceil(n * 0.6));
      this.player.armor -= a;
      n -= a;
    }
    this.player.hp -= n;
    this.hurtF = 0.5;
    this.shake = Math.max(this.shake, 0.45);
    this.audio.hurt();
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.phase = 'dead';
      this.endT = 1.4;
      this.audio.lose();
    }
  }

  private lineClear(
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    ty: number,
    tz: number
  ): boolean {
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.25) return true;
    return this.rayMarch(ox, oy, oz, dx / d, dy / d, dz / d, d, 0.1) >= d - 0.2;
  }

  private enemySeesPlayer(e: MonsterEntity): boolean {
    const ox = e.x;
    const oy = e.fh + 1.55 * e.sc;
    const oz = e.z;
    const c = this.camera.position;
    return (
      this.lineClear(ox, oy, oz, c.x, c.y, c.z) ||
      this.lineClear(ox, oy, oz, c.x, c.y - 0.5, c.z)
    );
  }

  private spawnRocket(d: THREE.Vector3) {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.glow,
        color: 0xffaa44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const c = this.camera.position;
    m.scale.setScalar(0.5);
    m.position.set(c.x + d.x * 0.7, c.y + d.y * 0.7 - 0.1, c.z + d.z * 0.7);
    this.scene.add(m);
    this.rockets.push({ m, v: d.clone().multiplyScalar(22) });
  }

  private explodeRocket(x: number, y: number, z: number) {
    this.audio.boom();
    this.shake = Math.max(this.shake, 0.72);
    const f = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.glow,
        color: 0xff8833,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    f.scale.setScalar(2);
    f.position.set(x, y, z);
    this.scene.add(f);
    this.blastFlashes.push({ m: f, t: 0.35 });

    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.fh + 0.7 - y, e.z - z);
      if (d < 4.5) {
        e.hp -= 170 * (1 - d / 4.5) + 20;
        e.fl = 0.15;
        e.st = 1;
        e.pn = e.boss ? 0 : 0.3;
        this.spawnBlood(e.x, e.fh + 0.7, e.z, 8);
        if (e.hp <= 0) {
          e.dead = 1;
          this.kills++;
          this.score += e.boss ? 3000 : e.big ? 300 : 150;
          this.audio.die(e.x, e.z);
          this.spawnBlood(e.x, e.fh + 0.7, e.z, 35);
        }
      }
    }

    const dp = Math.hypot(this.player.x - x, this.camera.position.y - y, this.player.z - z);
    if (dp < 3) {
      this.damagePlayer(Math.round(35 * (1 - dp / 3)) + 5);
    }
  }

  private fire() {
    const w = WEAPONS[this.wp];
    if (this.phase !== 'play' || this.fireT < w.cd) return;
    if (this.player.am[this.wp] <= 0) {
      this.audio.click();
      this.fireT = 0;
      return;
    }

    this.player.am[this.wp]--;
    this.fireT = 0;
    this.recoilPitch = Math.min(
      0.08,
      this.recoilPitch +
        (this.wp === 5 ? 0.045 : this.wp === 6 ? 0.04 : this.wp === 1 ? 0.032 : this.wp === 2 ? 0.007 : 0.015)
    );
    this.recoilYaw += (Math.random() - 0.5) * (this.wp === 2 ? 0.005 : 0.009);
    this.shake = Math.max(this.shake, this.wp === 6 ? 0.28 : this.wp === 1 ? 0.16 : 0.06);
    this.flash = 0.06;
    this.audio.shot(this.wp);

    // Sound alert nearby idle enemies on the same connected elevation tier
    const playerFoot = Math.max(0, this.player.y - 1);
    for (const e of this.enemies) {
      if (e.dead || e.st) continue;
      if (
        Math.hypot(e.x - this.player.x, e.z - this.player.z) < 22 &&
        Math.abs(e.fh - playerFoot) < 2.2 &&
        (this.enemySeesPlayer(e) ||
          this.navPath(e, this.player.x, playerFoot, this.player.z, 350) !== null)
      ) {
        e.st = 1;
        e.cd = 1;
        e.lk = [this.player.x, playerFoot, this.player.z];
      }
    }

    const c = this.camera.position;
    this.camera.getWorldDirection(this._dir0);

    if (this.wp === 6) {
      this.spawnRocket(this._dir0);
      return;
    }

    for (let i = 0; i < w.pellets; i++) {
      this._spread.set(
        (Math.random() - 0.5) * w.spread,
        (Math.random() - 0.5) * w.spread,
        (Math.random() - 0.5) * w.spread
      );
      this._dir.copy(this._dir0).add(this._spread).normalize();

      const wd = this.rayMarch(c.x, c.y, c.z, this._dir.x, this._dir.y, this._dir.z, 40, 0.1);
      let best: MonsterEntity | null = null;
      let bt = wd;

      for (const e of this.enemies) {
        if (e.dead) continue;
        for (const [hh, rr] of [
          [0.4, 0.34],
          [1, 0.4],
          [1.58, 0.26],
        ]) {
          const cx = e.x - c.x;
          const cy = e.fh + hh * e.sc - c.y;
          const cz = e.z - c.z;
          const t = cx * this._dir.x + cy * this._dir.y + cz * this._dir.z;
          if (t <= 0 || t >= bt) continue;
          const a = cx - this._dir.x * t;
          const b = cy - this._dir.y * t;
          const q = cz - this._dir.z * t;
          if (a * a + b * b + q * q < rr * rr * 1.5 * e.k2) {
            bt = t;
            best = e;
            e.hsx = hh > 1.5;
          }
        }
      }

      if (best) {
        best.hp -= w.damage * (best.hsx ? 2 : 1) * Math.max(0.3, 1.25 - bt * 0.07);
        best.fl = 0.12;
        best.st = 1;
        best.lk = [this.player.x, playerFoot, this.player.z];
        best.pn = best.boss ? 0 : 0.25;
        this.spawnBlood(
          c.x + this._dir.x * bt,
          c.y + this._dir.y * bt,
          c.z + this._dir.z * bt,
          5
        );
        if (best.hp <= 0) {
          best.dead = 1;
          this.kills++;
          this.score += (best.boss ? 3000 : best.big ? 300 : 150) + (best.hsx ? 100 : 0);
          if (best.hsx) this.showMessage('HEADSHOT +100');
          this.audio.die(best.x, best.z);
          this.spawnBlood(best.x, best.fh + 0.7, best.z, 35);
        } else {
          this.audio.hit(best.x, best.z);
        }
      }
    }
  }

  private enemyShoot(e: MonsterEntity) {
    const ox = e.x + (this.player.x - e.x) * 0.05;
    const oy = e.fh + 1.27 * e.sc;
    const oz = e.z + (this.player.z - e.z) * 0.05;
    const n = e.boss ? 5 : e.big ? 3 : 1;
    this.audio.enemyGun(e.x, e.z);
    for (let i = 0; i < n; i++) {
      const ex =
        this.camera.position.x - ox + (Math.random() - 0.5) * (e.big ? 2.2 : 1.2);
      const ey = this.camera.position.y - oy - 0.35 + (Math.random() - 0.5) * 0.8;
      const ez =
        this.camera.position.z - oz + (Math.random() - 0.5) * (e.big ? 2.2 : 1.2);
      const l = Math.hypot(ex, ey, ez) || 1;
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.glow,
          color: 0xffdd66,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      m.scale.setScalar(0.2);
      m.position.set(ox, oy, oz);
      this.scene.add(m);
      this.projectiles.push({
        m,
        vx: (ex / l) * 24,
        vy: (ey / l) * 24,
        vz: (ez / l) * 24,
        dm: e.boss ? 5 : e.big ? 4 : 5,
      });
    }
  }

  private navPath(
    e: MonsterEntity,
    tx: number,
    ty: number,
    tz: number,
    maxNodes = 5000
  ): [number, number][] | null {
    const N = GRID_SIZE;
    const cx = clamp(e.x | 0, 0, N - 1);
    const cz = clamp(e.z | 0, 0, N - 1);
    const tix = clamp(tx | 0, 0, N - 1);
    const tiz = clamp(tz | 0, 0, N - 1);
    const ci = cz * N + cx;
    const sl = this.level.hu[ci] > 0 && e.fh >= this.level.hu[ci] - 0.7 ? 1 : 0;
    const s = ci * 2 + sl;
    const ti = tiz * N + tix;
    const tl = this.level.hu[ti] > 0 && ty >= this.level.hu[ti] - 0.7 ? 1 : 0;

    this.navStamp++;
    const st = this.navStamp;
    let qh = 0;
    let qt = 0;
    let found = -1;
    this.navQueue[qt++] = s;
    this.navVisited[s] = st;
    this.navParent[s] = -1;

    while (qh < qt) {
      const n = this.navQueue[qh++];
      const i = n >> 1;
      const l = n & 1;
      const h = l ? this.level.hu[i] : this.level.hm[i];
      if (i === ti && l === tl) {
        found = n;
        break;
      }
      if (qt > maxNodes) break;
      const x = i % N;
      const z = (i / N) | 0;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const xx = x + a;
        const zz = z + b;
        if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
        const j = zz * N + xx;
        if (this.level.solid[j]) continue;
        for (const lj of l ? [1, 0] : [0, 1]) {
          if (lj && !this.level.hu[j]) continue;
          if (!lj && (this.level.ac[j] || this.level.lf[j])) continue;
          const hj = lj ? this.level.hu[j] : this.level.hm[j];
          if (lj === 0 && this.level.hu[j] > 0 && this.level.hu[j] - hj < 1.5) continue;
          if (hj - h > 0.7 || h - hj > 0.85) continue;
          const m = j * 2 + lj;
          if (this.navVisited[m] === st) continue;
          this.navVisited[m] = st;
          this.navParent[m] = n;
          this.navQueue[qt++] = m;
          break;
        }
      }
    }

    if (found < 0) return null;
    const p: [number, number][] = [];
    for (let n = found; n >= 0; n = this.navParent[n]) {
      const i = n >> 1;
      p.push([(i % N) + 0.5, ((i / N) | 0) + 0.5]);
    }
    return p.reverse();
  }

  private gotoTarget(
    e: MonsterEntity,
    tx: number,
    ty: number,
    tz: number,
    sp: number,
    dt: number,
    er: number
  ): number {
    e.pt -= dt;
    if (!e.path || e.pt <= 0) {
      e.path = this.navPath(e, tx, ty, tz);
      e.pt = 0.5 + Math.random() * 0.3;
      e.pi = 1;
    }
    const p = e.path;
    if (!p) {
      if (e.sn && Math.abs(e.fh - ty) < 1.0) {
        const dx = tx - e.x;
        const dz = tz - e.z;
        const l = Math.hypot(dx, dz) || 1;
        if (l < 0.15) return 0;
        this.moveEntity(e, (dx / l) * sp * dt, (dz / l) * sp * dt, er);
        return 1;
      }
      return 0;
    }
    while (
      e.pi < p.length - 1 &&
      Math.hypot(p[e.pi][0] - e.x, p[e.pi][1] - e.z) < 0.45
    ) {
      e.pi++;
    }
    const q = p[Math.min(e.pi, p.length - 1)];
    const dx = q[0] - e.x;
    const dz = q[1] - e.z;
    const l = Math.hypot(dx, dz) || 1;
    if (l < 0.1) return 0;
    this.moveEntity(e, (dx / l) * sp * dt, (dz / l) * sp * dt, er);
    return 1;
  }

  private updateEnemies(dt: number) {
    const playerFoot = Math.max(0, this.player.y - 1);
    for (const e of this.enemies) {
      const G = e.G;
      if (e.dead) {
        if (e.dt < 1.2) {
          e.dt += dt;
          G.rotation.x = Math.max(-1.45, -e.dt * 4);
          G.position.y += (e.fh - 0.05 - G.position.y) * 0.2;
        }
        continue;
      }

      const vx = this.player.x - e.x;
      const vz = this.player.z - e.z;
      const dSq = vx * vx + vz * vz;
      if (!e.st && dSq > 400) continue;

      if (e.fl > 0) {
        e.fl -= dt;
        const hex = e.fl > 0 ? 0x993322 : 0;
        e.mt[0].emissive.setHex(hex);
        e.mt[1].emissive.setHex(hex);
        e.mt[2].emissive.setHex(hex);
      }

      e.cd -= dt;
      e.att -= dt;
      e.vt -= dt;

      const d = Math.sqrt(dSq) || 1;
      const ox = e.x;
      const oz = e.z;
      const er = e.big ? 0.34 : 0.3;
      let mvd = 0;

      if (e.vt <= 0) {
        e.vt = 0.1 + Math.random() * 0.08;
        e.sn = d < (e.st ? 26 : 16) && this.enemySeesPlayer(e);
        e.cs =
          e.sn &&
          d < 15 &&
          this.lineClear(
            e.x,
            e.fh + 1.27 * e.sc,
            e.z,
            this.camera.position.x,
            this.camera.position.y - 0.35,
            this.camera.position.z
          );
      }

      if (e.sn) {
        if (!e.st) {
          e.st = 1;
          e.cd = 0.9;
          this.audio.grow(e.x, e.z);
        }
        e.lk = [this.player.x, playerFoot, this.player.z];
        e.lost = 0;
      } else if (e.st) {
        e.lost += dt;
      }

      if (e.st) {
        if (!e.lk) e.lk = [this.player.x, playerFoot, this.player.z];
        const ux = vx / d;
        const uz = vz / d;
        const sd = e.sd || 1;
        const spd = e.boss ? 1.5 : 2;

        if (e.pn > 0) {
          e.pn -= dt;
        } else if (e.sn) {
          G.rotation.y = Math.atan2(vx, vz);
          const far = e.boss ? 9 : e.big ? 5 : 7;
          if (d > far) {
            mvd = this.gotoTarget(e, this.player.x, playerFoot, this.player.z, spd, dt, er);
          } else if (d < 3) {
            this.moveEntity(e, -ux * 1.6 * dt, -uz * 1.6 * dt, er);
            mvd = e.x !== ox || e.z !== oz ? 1 : 0;
          } else {
            this.moveEntity(e, -uz * sd * 1.2 * dt, ux * sd * 1.2 * dt, er);
            mvd = e.x !== ox || e.z !== oz ? 1 : 0;
            if (!mvd) e.sd = -sd;
          }
          if (Math.random() < dt * 0.3) e.sd = -sd;
          if (e.cd <= 0 && e.cs) {
            e.bn = e.boss ? 6 : e.big ? 2 : 3;
            e.bt = 0;
            e.cd = (e.boss ? 1.3 : 1.6) + Math.random() * 1.2;
          }
        } else if (
          Math.hypot(e.lk[0] - e.x, e.lk[2] - e.z) > 0.6 ||
          Math.abs(e.lk[1] - e.fh) > 1.0
        ) {
          mvd = this.gotoTarget(e, e.lk[0], e.lk[1], e.lk[2], spd, dt, er);
          if (!mvd && e.lost > 2.5) e.st = 0;
        } else if (e.lost > 5) {
          e.st = 0;
        }

        if ((e.bn || 0) > 0) {
          e.bt = (e.bt || 0) - dt;
          if (e.bt <= 0) {
            if (e.sn && e.cs) {
              this.enemyShoot(e);
              e.att = 0.15;
            }
            e.bt = e.boss ? 0.16 : e.big ? 0.4 : 0.13;
            e.bn = (e.bn || 0) - 1;
          }
        }

        if (!e.sn && mvd) {
          const fx = e.x - ox;
          const fz = e.z - oz;
          if (fx || fz) G.rotation.y = Math.atan2(fx, fz);
        }

        e.stt += dt;
        if (e.stt > 0.7) {
          if (mvd && Math.hypot(e.x - e.sx, e.z - e.sz) < 0.12) {
            e.pt = 0;
            this.moveEntity(e, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, er);
          }
          e.sx = e.x;
          e.sz = e.z;
          e.stt = 0;
        }
      }

      G.position.y += (e.fh - G.position.y) * Math.min(1, dt * 12);
      G.position.x = e.x;
      G.position.z = e.z;
      if (mvd) e.ph += dt * 8;
      const sw = mvd ? Math.sin(e.ph) * 0.75 : 0;
      e.lL.rotation.x = sw;
      e.lR.rotation.x = -sw;
      e.kL.rotation.x = Math.max(0, -sw) * 1.2;
      e.kR.rotation.x = Math.max(0, sw) * 1.2;
      const rc = e.att > 0 ? -0.25 : 0;
      e.aL.rotation.x = -0.9 + rc;
      e.aR.rotation.x = -0.9 + rc;
    }
  }

  private update(dt: number) {
    this.dt = dt;
    if (this.phase === 'dead' || this.phase === 'win') {
      this.endT -= dt;
      if (this.endT < 0 && !this.overlayShown) {
        this.emitOverlay(this.phase);
      }
      return;
    }

    this.tm += dt;
    this.shakeTime += dt;
    this.dipTarget = Math.max(0, this.dipTarget - dt * 0.85);
    this.player.dip += (this.dipTarget - this.player.dip) * (1 - Math.exp(-22 * dt));
    this.recoilPitch *= Math.exp(-15 * dt);
    this.recoilYaw *= Math.exp(-15 * dt);
    this.lookSwayX *= Math.exp(-12 * dt);
    this.lookSwayY *= Math.exp(-12 * dt);
    this.fireT += dt;
    this.flash -= dt;
    this.hurtF = Math.max(0, this.hurtF - dt);
    this.pickF = Math.max(0, this.pickF - dt);
    this.shake = Math.max(0, this.shake - dt * 1.45);
    this.msgT -= dt;

    let f = 0;
    let s = 0;
    let tn = 0;
    const kb = this.getKeyBinds();
    if (this.keys[kb.forward] || (!this.isKeyBound(kb, 'ArrowUp') && this.keys.ArrowUp)) f++;
    if (this.keys[kb.backward] || (!this.isKeyBound(kb, 'ArrowDown') && this.keys.ArrowDown)) f--;
    if (this.keys[kb.right]) s++;
    if (this.keys[kb.left]) s--;
    if (!this.isKeyBound(kb, 'ArrowLeft') && this.keys.ArrowLeft) tn--;
    if (!this.isKeyBound(kb, 'ArrowRight') && this.keys.ArrowRight) tn++;

    const { joyR } = getTouchLayout(
      window.innerWidth,
      window.innerHeight,
      this.settings.hudLayout
    );
    if (this.joystick.id !== null) {
      f -= this.joystick.y / joyR;
      s += this.joystick.x / joyR;
      f = clamp(f, -1, 1);
      s = clamp(s, -1, 1);
    } else if (this.joystick.x !== 0 || this.joystick.y !== 0) {
      const k = Math.exp(-26 * dt);
      this.joystick.x *= k;
      this.joystick.y *= k;
      if (Math.abs(this.joystick.x) < 0.5) this.joystick.x = 0;
      if (Math.abs(this.joystick.y) < 0.5) this.joystick.y = 0;
    }

    this.player.a += tn * 2.2 * dt;
    this.sprintNow =
      Boolean(this.keys[kb.sprint] && (f || s)) ||
      (this.joystick.id !== null && Math.hypot(this.joystick.x, this.joystick.y) > joyR * 0.92);

    const l = Math.hypot(f, s) || 1;
    const sp = 3.6 * dt * Math.min(1, l) * (this.sprintNow ? 1.55 : 1);
    const dx = Math.cos(this.player.a);
    const dz = Math.sin(this.player.a);
    this.mv = Math.min(1, l) * (f || s ? 1 : 0);

    this.player.foot = this.player.y - 1;
    this.moveEntity(
      this.player,
      ((dx * f - dz * s) / l) * sp,
      ((dz * f + dx * s) / l) * sp,
      0.18
    );

    const tgy = this.player.fh + 1;
    if (this.player.vy || this.player.y > tgy + 0.05) {
      this.player.vy = (this.player.vy || 0) - 24 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= tgy && this.player.vy <= 0) {
        if (this.player.vy < -4) {
          this.dipTarget = Math.min(0.16, -this.player.vy * 0.012);
          this.audio.step();
        }
        this.player.y = tgy;
        this.player.vy = 0;
      }
    } else {
      this.player.y += (tgy - this.player.y) * Math.min(1, dt * 20);
    }
    this.player.y = Math.max(this.player.y, this.player.fh + 0.75);

    const grounded = !this.player.vy && this.player.y <= this.player.fh + 1.12 ? 1 : 0;
    const targetMv = this.mv * grounded;
    this.smoothMv += (targetMv - this.smoothMv) * (1 - Math.exp(-(targetMv > this.smoothMv ? 9 : 12) * dt));
    const targetSprint = this.sprintNow && grounded && this.mv > 0.1 ? 1 : 0;
    this.sprintBlend += (targetSprint - this.sprintBlend) * (1 - Math.exp(-8 * dt));
    const strafeNorm = f || s ? s / l : 0;
    const targetTilt =
      -strafeNorm * 0.011 * (1 + 0.3 * this.sprintBlend) * clamp(this.settings.bob, 0, 1.5);
    this.strafeTilt += (targetTilt - this.strafeTilt) * (1 - Math.exp(-9 * dt));

    this.bob += this.smoothMv * dt * (8.5 + 4.0 * this.sprintBlend);

    if (this.mv && !this.player.vy) {
      this.fs -= dt * (1 + 0.45 * this.sprintBlend);
      if (this.fs < 0) {
        this.fs = 0.36;
        this.audio.step();
      }
    }

    if (this.player.hp < 30 && this.player.hp > 0) {
      this.hbT -= dt;
      if (this.hbT < 0) {
        this.hbT = 0.9;
        this.audio.heartbeat();
      }
    }

    const N = GRID_SIZE;
    for (const lift of this.level.lifts) {
      let u = (this.tm / lift.per + lift.ph) % 2;
      u = u > 1 ? 2 - u : u;
      u = clamp(u * 1.6 - 0.3, 0, 1);
      u = u * u * (3 - 2 * u);
      lift.h = u * lift.hi;
      for (let y = lift.b; y <= lift.d; y++) {
        for (let x = lift.a; x <= lift.c; x++) {
          this.level.hm[y * N + x] = lift.h;
        }
      }
      lift.m.scale.y = Math.max(0.02, lift.h);
      lift.m.position.y = lift.h / 2;
    }

    this.player.fh = this.groundHeight(this.player.x, this.player.z, 0.18, this.player.y - 1);
    const px = clamp(this.player.x | 0, 0, N - 1);
    const pz = clamp(this.player.z | 0, 0, N - 1);

    if (this.level.jp[pz * N + px] && !this.player.vy && this.player.y <= this.player.fh + 1.08) {
      this.player.vy = 11.5;
      this.audio.pad();
    }

    for (const t of this.level.tps) {
      if (
        Math.abs(this.player.x - t[0]) < 0.6 &&
        Math.abs(this.player.z - t[1]) < 0.6 &&
        !this.player.vy &&
        this.player.y <= this.player.fh + 1.1
      ) {
        this.player.x = t[2];
        this.player.z = t[3];
        this.player.fh = this.groundHeight(this.player.x, this.player.z, 0.18, 0);
        this.player.y = this.player.fh + 1;
        this.showMessage('TELEPORT');
        this.audio.pad();
      }
    }

    for (const c of this.level.convs) {
      c.t.offset.x -= c.dx * dt * 0.6;
    }

    for (const lv of this.level.lavas) {
      lv.baseTex.offset.x = (lv.baseU0 + this.tm * 0.032) % 1;
      lv.baseTex.offset.y = (this.tm * 0.021) % 1;
      lv.glowTex.offset.x = (((lv.glowU0 - this.tm * 0.024) % 1) + 1) % 1;
      lv.glowTex.offset.y = (this.tm * 0.029) % 1;
      lv.glowMat.opacity = 0.36 + Math.sin(this.tm * 2.1 + lv.phase) * 0.14;
    }

    const ci = (pz * N + px) * 2;
    if (this.player.fh < 0.1 && (this.level.cv[ci] || this.level.cv[ci + 1])) {
      this.moveEntity(
        this.player,
        this.level.cv[ci] * 2.4 * dt,
        this.level.cv[ci + 1] * 2.4 * dt,
        0.18
      );
    }

    const av = this.level.ac[pz * N + px];
    if (av && this.player.fh < 0.15 && this.player.y <= this.player.fh + 1.12) {
      if (av === 2) {
        this.damagePlayer(Math.min(15, Math.max(1, this.player.hp - 1)));
        this.player.x = 73.5;
        this.player.z = 6.5;
        this.player.fh = 0;
        this.player.y = 1;
        this.player.vy = 0;
        this.showMessage('FELL IN LAVA!');
      } else {
        this.ac2 += dt;
        if (this.ac2 > 0.45) {
          this.ac2 = 0;
          this.damagePlayer(4);
          this.showMessage('TOXIC SLIME!');
        }
      }
    }

    if (this.firing || this.keys[kb.fire]) {
      this.fire();
    }

    for (const k of this.items) {
      if (k.got) continue;
      const distSq = (k.x - this.player.x) ** 2 + (k.z - this.player.z) ** 2;
      if (distSq < 625) {
        k.m.rotation.y += dt * 1.6;
        k.m.position.y = k.fh + 0.5 + Math.sin(this.tm * 3) * 0.07;
      }
      if (distSq < 0.4225 && Math.abs(k.fh + 1 - this.player.y) < 1) {
        const t = k.t;
        if (t === 'h' && this.player.hp < 100) {
          this.player.hp = Math.min(100, this.player.hp + 25);
          this.showMessage('+25 HEALTH');
        } else if (t === 'h' && !this.med) {
          this.med = 1;
          this.showMessage('MEDKIT STORED  [H]');
        } else if (t === 'v' && this.player.armor < 100) {
          this.player.armor = Math.min(100, this.player.armor + 50);
          this.showMessage('+50 ARMOR');
        } else if (t === 'a') {
          AMMO_BOX_AMOUNTS.forEach((amt, idx) => {
            if (this.have[idx]) this.player.am[idx] += amt;
          });
          this.showMessage('AMMO BOX');
        } else if (WEAPON_PICKUP_MAP[t] !== undefined) {
          const idx = WEAPON_PICKUP_MAP[t];
          this.have[idx] = true;
          this.wp = idx;
          this.player.am[idx] += WEAPON_PICKUP_AMMO[idx];
          this.fireT = 9;
          this.showMessage(`${WEAPONS[idx].name}!`);
        } else if (t === 'r' || t === 'b') {
          this.keysHeld[t] = true;
          this.showMessage(t === 'r' ? 'RED KEYCARD' : 'BLUE KEYCARD');
          this.audio.key();
        } else {
          continue;
        }
        k.got = 1;
        this.scene.remove(k.m);
        this.pickF = 0.25;
        this.audio.pickup();
      }
    }

    for (const k of this.treasures) {
      if (k.got) continue;
      const distSq = (k.x - this.player.x) ** 2 + (k.z - this.player.z) ** 2;
      if (distSq < 400) {
        k.m.rotation.y += dt * 2.5;
        k.m.position.y = k.fh + 0.5 + Math.sin(this.tm * 3 + k.x) * 0.06;
      }
      if (distSq < 0.49 && Math.abs(k.fh + 1 - this.player.y) < 1.2) {
        k.got = 1;
        this.scene.remove(k.m);
        this.score += k.v;
        this.tg++;
        this.showMessage(`+${k.v}`);
        this.audio.coin();
      }
    }

    for (const d of this.level.doors) {
      if (d.o) {
        if (d.m.position.y < 3.6) {
          d.m.position.y += dt * 2.4;
          if (d.m.position.y > 2.2) this.level.solid[d.i] = 0;
        }
        continue;
      }
      if (Math.hypot(d.x - this.player.x, d.z - this.player.z) > 1.5) continue;
      if (d.t === 'X') {
        this.phase = 'win';
        this.endT = 1.5;
        this.audio.win();
      } else if (
        (d.t === 'R' && !this.keysHeld.r) ||
        (d.t === 'B' && !this.keysHeld.b) ||
        (d.t === 'G' && !(this.keysHeld.r && this.keysHeld.b))
      ) {
        if (this.msgT <= 0) {
          this.showMessage(
            d.t === 'G'
              ? 'BOSS DOOR: RED+BLUE KEY'
              : `${d.t === 'R' ? 'RED' : 'BLUE'} KEYCARD REQUIRED`
          );
        }
      } else {
        d.o = 1;
        this.audio.door();
      }
    }

    this.updateEnemies(dt);

    if (this.enemies.some((e) => e.boss && e.dead)) {
      this.phase = 'win';
      this.endT = 1.5;
      this.audio.win();
      this.score += Math.max(0, 600 - (this.tm | 0)) * 5;
    }

    this.rockets = this.rockets.filter((r) => {
      const q = r.m.position;
      q.addScaledVector(r.v, dt);
      let hit = this.isBlocked(q.x, q.y, q.z);
      if (!hit) {
        for (const e of this.enemies) {
          if (!e.dead && Math.hypot(e.x - q.x, e.fh + e.sc - q.y, e.z - q.z) < 0.5 + e.sc * 0.6) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.explodeRocket(q.x, q.y, q.z);
        this.scene.remove(r.m);
        return false;
      }
      return true;
    });

    this.blastFlashes = this.blastFlashes.filter((b) => {
      b.t -= dt;
      b.m.scale.setScalar(2 + (0.35 - b.t) * 8);
      (b.m.material as THREE.SpriteMaterial).opacity = Math.max(0, b.t * 3);
      if (b.t <= 0) {
        this.scene.remove(b.m);
        return false;
      }
      return true;
    });

    this.projectiles = this.projectiles.filter((p) => {
      const q = p.m.position;
      q.x += p.vx * dt;
      q.y += p.vy * dt;
      q.z += p.vz * dt;
      if (this.isBlocked(q.x, q.y, q.z)) {
        this.scene.remove(p.m);
        return false;
      }
      if (q.distanceTo(this.camera.position) < 0.6) {
        this.damagePlayer(p.dm || 9);
        this.scene.remove(p.m);
        return false;
      }
      return true;
    });

    for (const p of this.bp) {
      if (!p.on) continue;
      const q = p.m.position;
      p.v.y -= 10 * dt;
      q.x += p.v.x * dt;
      q.y += p.v.y * dt;
      q.z += p.v.z * dt;
      const ix = clamp(q.x | 0, 0, N - 1);
      const iz = clamp(q.z | 0, 0, N - 1);
      const ci = iz * N + ix;
      const h =
        this.level.hu[ci] > 0 && q.y >= this.level.hu[ci] - 0.15
          ? this.level.hu[ci]
          : this.level.hm[ci];
      if (this.level.solid[ci]) {
        p.v.x = p.v.z = 0;
      }
      if (q.y <= h) {
        p.on = 0;
        p.m.visible = false;
        if (!this.level.solid[ci]) {
          const m = this.dc[this.di++ % this.dc.length];
          const hue = p.h ?? -1;
          (m.material as THREE.MeshBasicMaterial).color.setHSL(
            hue >= 0 ? hue : 0,
            hue >= 0 ? 1 : 0.88,
            hue >= 0 ? 0.5 : 0.22
          );
          m.position.set(q.x, h + 0.02, q.z);
          m.scale.setScalar(0.4 + Math.random() * 0.9);
          m.visible = true;
        }
      }
    }
  }

  private renderFrame() {
    const targetFov =
      this.wp === 5 && this.phase === 'play'
        ? 26
        : this.settings.fov + (this.phase === 'play' ? 6.5 * this.sprintBlend : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      const fovAlpha = 1 - Math.exp(-10 * this.dt);
      this.camera.fov += (targetFov - this.camera.fov) * fovAlpha;
      this.camera.updateProjectionMatrix();
    }

    const bobScale = this.settings.bob * this.smoothMv * (1 + 0.32 * this.sprintBlend);
    const bobWaveY = 0.5 - 0.5 * Math.cos(this.bob * 2);
    const bobWaveX = Math.sin(this.bob);
    const trauma = this.shake * this.shake;
    const traumaPitch =
      (Math.sin(this.shakeTime * 42) * 0.65 + Math.sin(this.shakeTime * 67) * 0.35) *
      trauma *
      0.032;
    const traumaYaw =
      (Math.cos(this.shakeTime * 37) * 0.65 + Math.sin(this.shakeTime * 59) * 0.35) *
      trauma *
      0.026;
    const traumaRoll = Math.sin(this.shakeTime * 31) * trauma * 0.02;

    this.camera.rotation.set(
      clamp(
        this.player.pitch +
          Math.sin(this.bob * 2) * 0.0032 * bobScale +
          this.recoilPitch +
          traumaPitch,
        -1.35,
        1.35
      ),
      -this.player.a - Math.PI / 2 + this.recoilYaw + traumaYaw,
      bobWaveX * 0.0045 * bobScale + this.strafeTilt + traumaRoll
    );
    this.camera.position.set(
      this.player.x,
      this.player.y - (this.player.dip || 0) + bobWaveY * 0.044 * bobScale,
      this.player.z
    );
    this.camera.translateX(bobWaveX * 0.018 * bobScale);

    this.gunViews.forEach((w, i) => {
      w.visible = i === this.wp;
    });

    const u = this.fireT / WEAPONS[this.wp].cd;
    const rec = u < 0.25 ? (1 - u * 4) * (this.wp === 2 ? 0.028 : 0.075) : 0;
    const gunBobScale = this.smoothMv * (1 + 0.35 * this.sprintBlend);
    this.gun.position.set(
      0.22 + bobWaveX * 0.014 * gunBobScale + this.lookSwayX,
      -0.24 - bobWaveY * 0.012 * gunBobScale - 0.024 * this.sprintBlend + this.lookSwayY,
      -0.5 + rec - 0.02 * this.sprintBlend
    );
    this.gun.rotation.set(
      -0.07 * this.sprintBlend - this.recoilPitch * 0.35,
      0.13 * this.sprintBlend,
      -0.05 * this.sprintBlend + bobWaveX * 0.014 * gunBobScale
    );
    this.gun.visible = this.phase !== 'title' && this.phase !== 'pause' && this.wp !== 5;

    if (this.wp === 1) {
      this.pump.position.z =
        -0.2 +
        (this.fireT > 0.15 && this.fireT < 0.5
          ? Math.sin(((this.fireT - 0.15) / 0.35) * Math.PI) * 0.1
          : 0);
    }
    if (this.wp === 2 && this.fireT < 0.3) {
      this.bar.rotation.z += this.dt * 30;
    }

    const mz = WEAPONS[this.wp].muzzleZ;
    this.flashSprite.position.set(0, 0.04, mz);
    this.flashLight.position.z = mz - 0.1;
    this.flashSprite.visible = this.flash > 0 && this.wp !== 5;
    this.flashLight.intensity = this.flash > 0 ? 5 : 0;
    this.renderer.render(this.scene, this.camera);

    drawHud({
      ctx: this.hudCtx,
      width: this.hudCanvas.width,
      height: this.hudCanvas.height,
      cssWidth: window.innerWidth,
      cssHeight: window.innerHeight,
      phase: this.phase,
      player: this.player,
      wp: this.wp,
      have: this.have,
      med: this.med,
      keysHeld: this.keysHeld,
      kills: this.kills,
      totalEnemies: this.enemies.length,
      score: this.score,
      treasuresCollected: this.tg,
      totalTreasures: this.treasures.length,
      hurtFlash: this.hurtF,
      pickFlash: this.pickF,
      fireTimer: this.fireT,
      elapsed: this.tm,
      minimapEnabled: this.mm,
      solid: this.level.solid,
      hm: this.level.hm,
      hu: this.level.hu,
      jp: this.level.jp,
      doors: this.level.doors,
      enemies: this.enemies,
      msg: this.msg,
      msgTimer: this.msgT,
      touchEnabled: this.touchEnabled,
      touchControlsVisible: this.tc,
      firing: this.firing,
      swapSpin: this.swapSpin,
      joystick: this.joystick,
      hudLayout: this.settings.hudLayout,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (this.phase === 'title' || this.phase === 'pause') {
        this.player.a += dt * 0.15;
        this.player.y = this.player.fh + 1;
      } else {
        this.update(dt);
      }

      this.renderFrame();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      tick();
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private nextWeapon() {
    do {
      this.wp = (this.wp + 1) % WEAPONS.length;
    } while (!this.have[this.wp]);
    this.fireT = 9;
    this.swapSpin += Math.PI * 0.9;
  }

  private handleResize = () => {
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.hudCanvas.width = window.innerWidth * d;
    this.hudCanvas.height = window.innerHeight * d;
  };

  private handlePointerLockChange = () => {
    if (document.pointerLockElement === this.renderer.domElement) {
      this.pointerLockWasActive = true;
    } else if (this.pointerLockWasActive && this.phase === 'play' && !this.touchEnabled) {
      this.pointerLockWasActive = false;
      this.firing = false;
      this.phase = 'pause';
      this.emitOverlay('pause');
    }
  };

  private handlePointerUnlock = () => {
    this.audio.unlock();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.keyCaptureActive) return;
    this.audio.unlock();
    const keyName = e.key.length > 1 ? e.key : e.key.toLowerCase();
    const kb = this.getKeyBinds();
    this.keys[keyName] = true;
    if (e.key === ' ' || keyName === kb.fire || e.key.startsWith('Arrow')) e.preventDefault();
    if (keyName === kb.minimap) this.mm = !this.mm;
    if (keyName === kb.pause || (keyName === 'Escape' && !document.pointerLockElement)) {
      if (this.phase === 'play') {
        this.firing = false;
        this.phase = 'pause';
        this.emitOverlay('pause');
      } else if (this.phase === 'pause') {
        this.startOrResume();
      }
    }
    if (this.phase === 'play') {
      const idx = Number(e.key) - 1;
      if (!this.isKeyBound(kb, keyName) && idx >= 0 && idx < WEAPONS.length && this.have[idx]) {
        this.wp = idx;
        this.fireT = 9;
      }
      if (keyName === kb.swap) this.nextWeapon();
      if (keyName === kb.heal) this.useMed();
      if (keyName === kb.jump || (!this.isKeyBound(kb, 'f') && kb.jump === 'e' && keyName === 'f')) {
        this.jump();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const keyName = e.key.length > 1 ? e.key : e.key.toLowerCase();
    this.keys[keyName] = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'play') return;
    const inv = this.settings.inv ? -1 : 1;
    const sens = this.settings.sens;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.player.a += e.movementX * 0.0025 * sens;
      this.player.pitch = clamp(this.player.pitch - inv * e.movementY * 0.0025 * sens, -1.2, 1.2);
      this.lookSwayX = clamp(this.lookSwayX - e.movementX * 0.00025 * sens, -0.02, 0.02);
      this.lookSwayY = clamp(this.lookSwayY + inv * e.movementY * 0.0002 * sens, -0.015, 0.015);
    } else if (this.dragLookActive) {
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.player.a += dx * 0.004 * sens;
      this.player.pitch = clamp(this.player.pitch - inv * dy * 0.004 * sens, -1.2, 1.2);
      this.lookSwayX = clamp(this.lookSwayX - dx * 0.0003 * sens, -0.02, 0.02);
      this.lookSwayY = clamp(this.lookSwayY + inv * dy * 0.00025 * sens, -0.015, 0.015);
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.audio.unlock();
    if (this.phase !== 'play') return;
    if (e.target !== this.renderer.domElement) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.firing = true;
    } else if (!this.touchEnabled) {
      this.firing = true;
      this.dragLookActive = true;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | void;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {}
    }
  };

  private handleMouseUp = () => {
    this.firing = false;
    this.dragLookActive = false;
  };

  private handleTouchStart = (e: TouchEvent) => {
    this.audio.unlock();
    if (this.settings.touchControls === undefined) {
      this.touchEnabled = true;
    }
    if (!this.touchEnabled) return;
    if (this.phase !== 'play') return;
    if ((e.target as HTMLElement)?.closest?.('button')) return;
    e.preventDefault();
    const L = getTouchLayout(
      window.innerWidth,
      window.innerHeight,
      this.settings.hudLayout
    );

    for (const t of Array.from(e.changedTouches)) {
      if (Math.hypot(t.clientX - L.toggleX, t.clientY - L.toggleY) < L.toggleR + 10) {
        this.tc = !this.tc;
        continue;
      }
      if (Math.hypot(t.clientX - L.settingsX, t.clientY - L.settingsY) < L.settingsR + 10) {
        this.firing = false;
        this.phase = 'pause';
        this.emitOverlay('pause', true);
        continue;
      }
      if (!this.tc) {
        if (this.lookTouch.id === null) {
          this.lookTouch.id = t.identifier;
          this.lookTouch.x = t.clientX;
          this.lookTouch.y = t.clientY;
        }
        continue;
      }
      const joyOnLeft = L.joyX < window.innerWidth * 0.5;
      const inJoyRing = Math.hypot(t.clientX - L.joyX, t.clientY - L.joyY) <= L.joyR * 1.25;
      const inJoySide = joyOnLeft
        ? t.clientX < window.innerWidth * 0.45
        : t.clientX > window.innerWidth * 0.55;

      if (Math.hypot(t.clientX - L.jumpX, t.clientY - L.jumpY) < L.jumpR + 12) {
        this.jump();
      } else if (
        this.med > 0 &&
        Math.hypot(t.clientX - L.healX, t.clientY - L.healY) < L.healR + 12
      ) {
        this.useMed();
      } else if (Math.hypot(t.clientX - L.swapX, t.clientY - L.swapY) < L.swapR + 10) {
        this.nextWeapon();
      } else if (Math.hypot(t.clientX - L.fireX, t.clientY - L.fireY) < L.fireR + 16) {
        this.fireTouch.id = t.identifier;
        this.fireTouch.x = t.clientX;
        this.fireTouch.y = t.clientY;
        this.firing = true;
      } else if ((inJoyRing || inJoySide) && this.joystick.id === null) {
        this.joystick.id = t.identifier;
        if (inJoyRing) {
          this.joystick.x0 = L.joyX;
          this.joystick.y0 = L.joyY;
          const dx = t.clientX - L.joyX;
          const dy = t.clientY - L.joyY;
          const d = Math.hypot(dx, dy);
          const sc = d > L.joyR ? L.joyR / d : 1;
          this.joystick.x = dx * sc;
          this.joystick.y = dy * sc;
        } else {
          this.joystick.x0 = t.clientX;
          this.joystick.y0 = t.clientY;
          this.joystick.x = 0;
          this.joystick.y = 0;
        }
      } else if (this.lookTouch.id === null) {
        this.lookTouch.id = t.identifier;
        this.lookTouch.x = t.clientX;
        this.lookTouch.y = t.clientY;
      }
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (!this.touchEnabled || this.phase !== 'play') return;
    e.preventDefault();
    const inv = this.settings.inv ? -1 : 1;
    const sens = this.settings.sens;
    const { joyR } = getTouchLayout(
      window.innerWidth,
      window.innerHeight,
      this.settings.hudLayout
    );
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joystick.id) {
        const dx = t.clientX - this.joystick.x0;
        const dy = t.clientY - this.joystick.y0;
        const d = Math.hypot(dx, dy);
        const sc = d > joyR ? joyR / d : 1;
        this.joystick.x = dx * sc;
        this.joystick.y = dy * sc;
      } else if (t.identifier === this.fireTouch.id) {
        const dx = t.clientX - this.fireTouch.x;
        const dy = t.clientY - this.fireTouch.y;
        this.player.a += dx * 0.006 * sens;
        this.player.pitch = clamp(
          this.player.pitch - inv * dy * 0.005 * sens,
          -1.2,
          1.2
        );
        this.lookSwayX = clamp(this.lookSwayX - dx * 0.00035 * sens, -0.02, 0.02);
        this.lookSwayY = clamp(this.lookSwayY + inv * dy * 0.0003 * sens, -0.015, 0.015);
        this.fireTouch.x = t.clientX;
        this.fireTouch.y = t.clientY;
      } else if (t.identifier === this.lookTouch.id) {
        const dx = t.clientX - this.lookTouch.x;
        const dy = t.clientY - this.lookTouch.y;
        this.player.a += dx * 0.006 * sens;
        this.player.pitch = clamp(
          this.player.pitch - inv * dy * 0.005 * sens,
          -1.2,
          1.2
        );
        this.lookSwayX = clamp(this.lookSwayX - dx * 0.00035 * sens, -0.02, 0.02);
        this.lookSwayY = clamp(this.lookSwayY + inv * dy * 0.0003 * sens, -0.015, 0.015);
        this.lookTouch.x = t.clientX;
        this.lookTouch.y = t.clientY;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joystick.id) {
        this.joystick.id = null;
      }
      if (t.identifier === this.lookTouch.id) this.lookTouch.id = null;
      if (t.identifier === this.fireTouch.id) {
        this.fireTouch.id = null;
        this.firing = false;
      }
    }
    const activeTouches = Array.from(e.touches);
    if (
      this.joystick.id !== null &&
      !activeTouches.some((t) => t.identifier === this.joystick.id)
    ) {
      this.joystick.id = null;
    }
    if (
      this.lookTouch.id !== null &&
      !activeTouches.some((t) => t.identifier === this.lookTouch.id)
    ) {
      this.lookTouch.id = null;
    }
    if (
      this.fireTouch.id !== null &&
      !activeTouches.some((t) => t.identifier === this.fireTouch.id)
    ) {
      this.fireTouch.id = null;
      this.firing = false;
    }
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointerdown', this.handlePointerUnlock, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    window.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    window.addEventListener('touchend', this.handleTouchEnd);
    window.addEventListener('touchcancel', this.handleTouchEnd);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointerdown', this.handlePointerUnlock);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('touchstart', this.handleTouchStart);
    window.removeEventListener('touchmove', this.handleTouchMove);
    window.removeEventListener('touchend', this.handleTouchEnd);
    window.removeEventListener('touchcancel', this.handleTouchEnd);

    this.audio.dispose();
    this.models.dispose();
    this.level.lavas.forEach((lv) => {
      lv.baseTex.dispose();
      lv.glowTex.dispose();
    });
    this.textures.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
