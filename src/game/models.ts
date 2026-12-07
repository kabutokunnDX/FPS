import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GameTextures } from './textures';

export function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function addCylinder(
  parent: THREE.Object3D,
  r: number,
  l: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  radialSegments = 10
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, l, radialSegments),
    material
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addRotatedBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx: number
): THREE.Mesh {
  const o = addBox(parent, w, h, d, material, x, y, z);
  o.rotation.x = rx;
  return o;
}

function mkGeo(
  geo: THREE.BufferGeometry,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.BufferGeometry {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (x !== 0 || y !== 0 || z !== 0) geo.translate(x, y, z);
  return geo;
}

function mergeList(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

export interface ModelBank {
  createMonsterModel: (big: boolean, boss?: boolean) => {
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
  };
  createTreasureModel: (kind: number) => THREE.Group;
  createItemModel: (t: string) => THREE.Group;
  createWeaponRig: () => {
    gun: THREE.Group;
    views: THREE.Group[];
    pump: THREE.Mesh;
    bar: THREE.Group;
    flashSprite: THREE.Sprite;
    flashLight: THREE.PointLight;
  };
  dispose: () => void;
}

export function createModelBank(textures: GameTextures): ModelBank {
  const bodyGeos = {
    sk: mergeList([
      mkGeo(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8), 0, 1.5, 0),
      mkGeo(new THREE.SphereGeometry(0.115, 10, 8), 0, 1.62, 0.01, 1, 1.12, 1.05),
      mkGeo(new THREE.SphereGeometry(0.018, 6, 6), 0, 1.58, 0.12),
    ]),
    vs: mergeList([
      mkGeo(new THREE.BoxGeometry(0.4, 0.5, 0.24), 0, 1.2, 0),
      mkGeo(new THREE.BoxGeometry(0.3, 0.34, 0.12), 0, 1.22, -0.18),
    ]),
    cl: mkGeo(new THREE.BoxGeometry(0.36, 0.22, 0.22), 0, 0.93, 0),
    hl: mergeList([
      mkGeo(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, 1.75), 0, 1.64, 0),
      mkGeo(new THREE.BoxGeometry(0.28, 0.025, 0.1), 0, 1.63, 0.1),
      mkGeo(new THREE.BoxGeometry(0.05, 0.1, 0.2), 0, 1.26, 0),
    ]),
    gn: mergeList([
      mkGeo(new THREE.BoxGeometry(0.42, 0.05, 0.25), 0, 0.84, 0),
      mkGeo(new THREE.BoxGeometry(0.06, 0.09, 0.62), 0, 1.27, 0.38),
      mkGeo(new THREE.BoxGeometry(0.04, 0.04, 0.4), 0, 1.28, 0.88),
      mkGeo(new THREE.BoxGeometry(0.05, 0.16, 0.07), 0, 1.17, 0.46),
    ]),
    ac: mergeList([
      mkGeo(new THREE.BoxGeometry(0.1, 0.12, 0.06), -0.14, 1.1, 0.14),
      mkGeo(new THREE.BoxGeometry(0.1, 0.12, 0.06), 0, 1.1, 0.14),
      mkGeo(new THREE.BoxGeometry(0.1, 0.12, 0.06), 0.14, 1.1, 0.14),
      mkGeo(new THREE.BoxGeometry(0.2, 0.1, 0.05), 0, 1.36, 0.13),
    ]),
    vz: mkGeo(new THREE.BoxGeometry(0.2, 0.05, 0.03), 0, 1.62, 0.115),
    acBig: mergeList([
      mkGeo(new THREE.BoxGeometry(0.18, 0.1, 0.24), -0.3, 1.45, 0),
      mkGeo(new THREE.BoxGeometry(0.18, 0.1, 0.24), 0.3, 1.45, 0),
      mkGeo(new THREE.BoxGeometry(0.16, 0.2, 0.2), -0.12, 1.2, 0.14),
      mkGeo(new THREE.BoxGeometry(0.16, 0.2, 0.2), 0.12, 1.2, 0.14),
    ]),
  };

  const limbGeos = {
    thighCl: mergeList([
      mkGeo(new THREE.CylinderGeometry(0.09, 0.07, 0.46, 8), 0, -0.22, 0),
      mkGeo(new THREE.SphereGeometry(0.075, 8, 6), 0, -0.45, 0),
    ]),
    shinCl: mkGeo(new THREE.CylinderGeometry(0.07, 0.055, 0.44, 8), 0, -0.22, 0),
    bootBt: mkGeo(new THREE.BoxGeometry(0.1, 0.09, 0.22), 0, -0.46, 0.04),
    upperArmCl: mkGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.3, 8), 0, -0.15, 0),
    shoulderVs: new THREE.SphereGeometry(0.075, 8, 6),
    forearmCl: mkGeo(new THREE.CylinderGeometry(0.05, 0.04, 0.28, 8), 0, -0.14, 0),
    handSk: mkGeo(new THREE.SphereGeometry(0.048, 8, 6), 0, -0.3, 0),
  };

  const sharedMat = {
    sk: new THREE.MeshLambertMaterial({ color: 0xe3b08c }),
    bt: new THREE.MeshLambertMaterial({ map: textures.gunPolymer, color: 0x70747c }),
    gn: new THREE.MeshLambertMaterial({ map: textures.gunSteel, color: 0x9096a0 }),
    acReg: new THREE.MeshLambertMaterial({ map: textures.tacticalCase, color: 0xb8a05c }),
    acBig: new THREE.MeshLambertMaterial({ map: textures.tacticalCase, color: 0xc84848 }),
    vzReg: new THREE.MeshLambertMaterial({ color: 0x77ddff, emissive: 0x1a4a66 }),
    vzBig: new THREE.MeshLambertMaterial({ color: 0xff5030, emissive: 0xaa1a00 }),
  };

  // Treasure shared geometries & photorealistic textured materials
  const coinGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.032, 16);
  coinGeo.rotateX(Math.PI / 2);
  const gemGeo = new THREE.OctahedronGeometry(0.14);
  const ringGeo = new THREE.TorusGeometry(0.1, 0.026, 8, 16);
  const crownParts: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.14, 0.11, 0.1, 12),
  ];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566;
    const spike = new THREE.ConeGeometry(0.03, 0.12, 6);
    spike.translate(Math.cos(a) * 0.12, 0.1, Math.sin(a) * 0.12);
    crownParts.push(spike);
  }
  const crownGeo = mergeList(crownParts);

  const goldMat = new THREE.MeshPhongMaterial({
    map: textures.brassMetal,
    color: 0xffdc64,
    emissive: 0x553600,
    specular: 0xfff0aa,
    shininess: 92,
  });
  const gemMats = [0xff4466, 0x44bbff, 0x55ff77].map(
    (c) =>
      new THREE.MeshPhongMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.42,
        specular: 0xffffff,
        shininess: 110,
      })
  );
  const ringGemMat = new THREE.MeshPhongMaterial({
    color: 0x66ddff,
    emissive: 0x2288aa,
    specular: 0xffffff,
    shininess: 110,
  });

  // Realistic weapon & pickup material palette (shared across pickups & 7 weapons)
  const steelMat = new THREE.MeshPhongMaterial({
    map: textures.gunSteel,
    color: 0xd0d6de,
    specular: 0xb8c8d8,
    shininess: 85,
  });
  const bluedMat = new THREE.MeshPhongMaterial({
    map: textures.gunSteel,
    color: 0x666d78,
    specular: 0x90a0b0,
    shininess: 68,
  });
  const woodMat = new THREE.MeshPhongMaterial({
    map: textures.gunWood,
    color: 0xd8a888,
    specular: 0x443020,
    shininess: 30,
  });
  const polymerMat = new THREE.MeshPhongMaterial({
    map: textures.gunPolymer,
    color: 0xb8bec8,
    specular: 0x383e48,
    shininess: 20,
  });
  const gloveMat = new THREE.MeshPhongMaterial({
    map: textures.gunPolymer,
    color: 0x988878,
    specular: 0x2a2420,
    shininess: 15,
  });
  const sleeveMat = new THREE.MeshLambertMaterial({
    map: textures.tacticalCase,
    color: 0x6b775e,
  });
  const oliveTubeMat = new THREE.MeshPhongMaterial({
    map: textures.tacticalCase,
    color: 0x6a7c5c,
    specular: 0x506048,
    shininess: 35,
  });
  const brassMat = new THREE.MeshPhongMaterial({
    map: textures.brassMetal,
    color: 0xffe082,
    specular: 0xffeaa8,
    shininess: 95,
  });
  const caseWhiteMat = new THREE.MeshPhongMaterial({
    map: textures.tacticalCase,
    color: 0xf4f6f8,
    specular: 0xa0a8b0,
    shininess: 40,
  });
  const crossRedMat = new THREE.MeshLambertMaterial({
    color: 0xee2222,
    emissive: 0x660000,
  });
  const shellRedMat = new THREE.MeshPhongMaterial({
    map: textures.gunPolymer,
    color: 0xff3b3b,
    specular: 0x662222,
    shininess: 35,
  });
  const keyRedMat = new THREE.MeshPhongMaterial({
    map: textures.tacticalCase,
    color: 0xff3b3b,
    emissive: 0x660000,
    specular: 0xffaaaa,
    shininess: 65,
  });
  const keyBlueMat = new THREE.MeshPhongMaterial({
    map: textures.tacticalCase,
    color: 0x44aaff,
    emissive: 0x003388,
    specular: 0xaaddff,
    shininess: 65,
  });
  const armorBlueMat = new THREE.MeshPhongMaterial({
    map: textures.tacticalCase,
    color: 0x3b72cf,
    emissive: 0x0a1c44,
    specular: 0x88b8ff,
    shininess: 55,
  });
  const keyStripeMat = new THREE.MeshPhongMaterial({
    map: textures.gunSteel,
    color: 0xf0f4f8,
    specular: 0xffffff,
    shininess: 70,
  });

  const sharedMatsList: THREE.Material[] = [
    ...Object.values(sharedMat),
    goldMat,
    ...gemMats,
    ringGemMat,
    steelMat,
    bluedMat,
    woodMat,
    polymerMat,
    gloveMat,
    sleeveMat,
    oliveTubeMat,
    brassMat,
    caseWhiteMat,
    crossRedMat,
    shellRedMat,
    keyRedMat,
    keyBlueMat,
    armorBlueMat,
    keyStripeMat,
  ];

  const createMonsterModel = (big: boolean, boss = false) => {
    const cl = new THREE.MeshLambertMaterial({
      color: boss ? 0x3b222a : big ? 0x4e525c : 0x6a7c50,
    });
    const vs = new THREE.MeshLambertMaterial({
      color: boss ? 0x261820 : big ? 0x32353d : 0x4b563a,
    });
    const hl = new THREE.MeshLambertMaterial({
      color: boss ? 0x52202a : big ? 0x3b3f48 : 0x5c6946,
    });

    const G = new THREE.Group();
    G.rotation.order = 'YXZ';

    G.add(new THREE.Mesh(bodyGeos.sk, sharedMat.sk));
    G.add(new THREE.Mesh(bodyGeos.vs, vs));
    G.add(new THREE.Mesh(bodyGeos.cl, cl));
    G.add(new THREE.Mesh(bodyGeos.hl, hl));
    G.add(new THREE.Mesh(bodyGeos.gn, sharedMat.gn));
    G.add(new THREE.Mesh(bodyGeos.ac, big ? sharedMat.acBig : sharedMat.acReg));
    G.add(new THREE.Mesh(bodyGeos.vz, big ? sharedMat.vzBig : sharedMat.vzReg));
    if (big) {
      G.add(new THREE.Mesh(bodyGeos.acBig, sharedMat.acBig));
    }

    const L = [-1, 1].map((s) => {
      const t = new THREE.Group();
      t.position.set(s * 0.11, 0.95, 0);
      G.add(t);
      t.add(new THREE.Mesh(limbGeos.thighCl, cl));

      const k = new THREE.Group();
      k.position.set(0, -0.45, 0);
      t.add(k);
      k.add(new THREE.Mesh(limbGeos.shinCl, cl));
      k.add(new THREE.Mesh(limbGeos.bootBt, sharedMat.bt));
      return [t, k] as const;
    });

    const A = [-1, 1].map((s) => {
      const a = new THREE.Group();
      a.position.set(s * 0.27, 1.37, 0);
      a.rotation.order = 'YXZ';
      a.rotation.x = -0.9;
      a.rotation.y = -s * 0.35;
      G.add(a);
      a.add(new THREE.Mesh(limbGeos.shoulderVs, vs));
      a.add(new THREE.Mesh(limbGeos.upperArmCl, cl));

      const e = new THREE.Group();
      e.position.set(0, -0.3, 0);
      e.rotation.x = -1;
      a.add(e);
      e.add(new THREE.Mesh(limbGeos.forearmCl, cl));
      e.add(new THREE.Mesh(limbGeos.handSk, sharedMat.sk));
      return [a, e] as const;
    });

    G.scale.setScalar(boss ? 1.45 : big ? 0.72 : 0.62);
    return {
      G,
      mt: [cl, vs, hl] as unknown as THREE.MeshPhongMaterial[],
      lL: L[0][0],
      lR: L[1][0],
      kL: L[0][1],
      kR: L[1][1],
      aL: A[0][0],
      aR: A[1][0],
      eL: A[0][1],
      eR: A[1][1],
    };
  };

  const createTreasureModel = (kind: number): THREE.Group => {
    const G = new THREE.Group();
    if (kind === 0) {
      G.add(new THREE.Mesh(coinGeo, goldMat));
    } else if (kind === 1) {
      G.add(new THREE.Mesh(gemGeo, gemMats[(Math.random() * 3) | 0]));
    } else if (kind === 2) {
      G.add(new THREE.Mesh(ringGeo, goldMat));
      const j = new THREE.Mesh(gemGeo, ringGemMat);
      j.scale.setScalar(0.32);
      j.position.y = 0.12;
      G.add(j);
    } else {
      G.add(new THREE.Mesh(crownGeo, goldMat));
    }
    G.scale.setScalar(1.3);
    return G;
  };

  const createItemModel = (t: string): THREE.Group => {
    const G = new THREE.Group();

    if (t === 'h') {
      addBox(G, 0.42, 0.28, 0.3, caseWhiteMat, 0, 0, 0);
      addBox(G, 0.44, 0.04, 0.32, bluedMat, 0, 0.09, 0);
      addBox(G, 0.12, 0.04, 0.33, brassMat, 0, 0.09, 0);
      addBox(G, 0.24, 0.075, 0.315, crossRedMat, 0, -0.02, 0);
      addBox(G, 0.075, 0.22, 0.315, crossRedMat, 0, -0.02, 0);
    } else if (t === 'a') {
      addBox(G, 0.46, 0.06, 0.16, polymerMat, 0, -0.14, 0);
      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * 0.14;
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.052, 0.2, 10),
          shellRedMat
        );
        body.position.set(sx, 0, 0);
        G.add(body);
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.07, 10),
          brassMat
        );
        base.position.set(sx, -0.1, 0);
        G.add(base);
      }
    } else if (t === 's') {
      addBox(G, 0.68, 0.06, 0.06, steelMat, 0.02, 0.02, 0);
      addBox(G, 0.26, 0.08, 0.08, bluedMat, -0.04, -0.01, 0);
      addBox(G, 0.28, 0.09, 0.09, woodMat, -0.24, -0.06, 0);
      addBox(G, 0.22, 0.065, 0.085, woodMat, 0.16, -0.03, 0);
      addBox(G, 0.03, 0.025, 0.03, brassMat, 0.33, 0.06, 0);
    } else if (t === 'c') {
      addBox(G, 0.34, 0.15, 0.15, polymerMat, -0.15, 0, 0);
      addBox(G, 0.24, 0.04, 0.1, steelMat, -0.15, 0.09, 0);
      for (let i = 0; i < 4; i++) {
        const barMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 0.48, 8),
          steelMat
        );
        barMesh.rotation.z = Math.PI / 2;
        barMesh.position.set(0.18, Math.sin(i * 1.571) * 0.042, Math.cos(i * 1.571) * 0.042);
        G.add(barMesh);
      }
      const clampMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.066, 0.066, 0.04, 12),
        brassMat
      );
      clampMesh.rotation.z = Math.PI / 2;
      clampMesh.position.set(0.34, 0, 0);
      G.add(clampMesh);
    } else if (t === 'k') {
      // AK-47 pickup
      addBox(G, 0.8, 0.05, 0.06, bluedMat, 0, 0, 0);
      addBox(G, 0.3, 0.06, 0.07, woodMat, -0.45, -0.02, 0);
      addBox(G, 0.05, 0.18, 0.05, polymerMat, 0.1, -0.1, 0);
      addBox(G, 0.3, 0.05, 0.05, woodMat, 0.3, 0, 0);
      addBox(G, 0.2, 0.03, 0.04, steelMat, 0.48, 0.01, 0);
    } else if (t === 'm') {
      // SMG pickup
      addBox(G, 0.55, 0.06, 0.07, bluedMat, 0, 0, 0);
      addBox(G, 0.04, 0.16, 0.05, polymerMat, 0.05, -0.1, 0);
      addBox(G, 0.2, 0.04, 0.05, steelMat, -0.35, 0, 0);
      addBox(G, 0.16, 0.04, 0.04, steelMat, 0.3, 0.01, 0);
    } else if (t === 'n') {
      // Sniper Rifle pickup
      addBox(G, 1.0, 0.04, 0.05, steelMat, 0, 0, 0);
      addBox(G, 0.3, 0.05, 0.05, keyBlueMat, 0, 0.06, 0);
      addBox(G, 0.35, 0.07, 0.07, woodMat, -0.5, -0.01, 0);
      addBox(G, 0.06, 0.04, 0.04, brassMat, 0.12, 0.04, 0);
    } else if (t === 'l') {
      // Rocket Launcher pickup
      const o = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 12), oliveTubeMat);
      o.rotation.z = Math.PI / 2;
      G.add(o);
      addBox(G, 0.06, 0.06, 0.16, bluedMat, 0.43, 0, 0);
      addBox(G, 0.05, 0.12, 0.05, polymerMat, 0, -0.1, 0);
    } else if (t === 'v') {
      // Tactical Armor Vest pickup
      addBox(G, 0.34, 0.36, 0.14, armorBlueMat, 0, 0, 0);
      addBox(G, 0.36, 0.06, 0.16, bluedMat, 0, 0.05, 0);
      addBox(G, 0.12, 0.12, 0.15, steelMat, 0, 0.08, 0);
    } else {
      addBox(G, 0.24, 0.34, 0.04, t === 'r' ? keyRedMat : keyBlueMat, 0, 0, 0);
      addBox(G, 0.16, 0.055, 0.048, keyStripeMat, 0, 0.075, 0);
      addBox(G, 0.07, 0.07, 0.05, brassMat, -0.04, -0.04, 0);
    }
    return G;
  };

  const createWeaponRig = () => {
    const gun = new THREE.Group();
    const views: THREE.Group[] = Array.from({ length: 7 }, () => new THREE.Group());
    const bar = new THREE.Group();
    gun.add(...views);

    const addHand = (p: THREE.Object3D, x: number, y: number, z: number) => {
      addBox(p, 0.07, 0.04, 0.1, gloveMat, x, y, z);
      for (let i = 0; i < 4; i++) {
        addBox(p, 0.016, 0.022, 0.06, gloveMat, x - 0.027 + i * 0.018, y - 0.025, z - 0.055);
      }
      addBox(p, 0.02, 0.02, 0.06, gloveMat, x + 0.045, y, z - 0.03);
      const arm = addBox(p, 0.075, 0.075, 0.6, sleeveMat, x + 0.02, y - 0.05, z + 0.34);
      arm.rotation.set(0.12, -0.05, 0);
    };

    // 0: PISTOL
    {
      const p = views[0];
      addBox(p, 0.045, 0.05, 0.22, bluedMat, 0, 0.02, -0.05);
      addBox(p, 0.04, 0.045, 0.25, steelMat, 0, 0.055, -0.07);
      for (let i = 0; i < 6; i++) {
        addBox(p, 0.042, 0.04, 0.005, bluedMat, 0, 0.057, 0.03 + i * 0.011);
      }
      addCylinder(p, 0.011, 0.04, bluedMat, 0, 0.055, -0.21);
      addBox(p, 0.008, 0.014, 0.01, brassMat, 0, 0.085, -0.19);
      addBox(p, 0.022, 0.012, 0.01, bluedMat, 0, 0.085, 0.04);
      addRotatedBox(p, 0.04, 0.12, 0.055, polymerMat, 0, -0.045, 0.035, 0.28);
      addRotatedBox(p, 0.044, 0.075, 0.038, woodMat, 0, -0.045, 0.035, 0.28);
      const tg = new THREE.Mesh(
        new THREE.TorusGeometry(0.022, 0.004, 6, 12, Math.PI),
        bluedMat
      );
      tg.position.set(0, -0.01, -0.02);
      tg.rotation.z = Math.PI;
      p.add(tg);
      addHand(p, 0, -0.07, 0.04);
    }

    // 1: SHOTGUN
    let pump!: THREE.Mesh;
    {
      const p = views[1];
      addCylinder(p, 0.016, 0.62, steelMat, 0, 0.04, -0.28, 12);
      addCylinder(p, 0.013, 0.5, bluedMat, 0, 0, -0.22);
      addBox(p, 0.012, 0.012, 0.6, bluedMat, 0, 0.062, -0.28);
      addCylinder(p, 0.007, 0.012, brassMat, 0, 0.07, -0.58);
      addBox(p, 0.06, 0.07, 0.2, bluedMat, 0, 0.02, 0);
      addBox(p, 0.064, 0.03, 0.07, steelMat, 0, 0.025, -0.01);
      pump = addBox(p, 0.058, 0.055, 0.18, woodMat, 0, -0.005, -0.25);
      addRotatedBox(p, 0.05, 0.09, 0.3, woodMat, 0, -0.04, 0.24, 0.12);
      addRotatedBox(p, 0.04, 0.1, 0.05, woodMat, 0, -0.065, 0.07, 0.3);
      addHand(p, 0, -0.045, -0.25);
      addHand(p, 0, -0.085, 0.06);
    }

    // 2: CHAINGUN
    {
      const p = views[2];
      bar.position.set(0, 0.01, -0.34);
      p.add(bar);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.0472;
        addCylinder(bar, 0.011, 0.62, steelMat, Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0);
      }
      [-0.2, 0, 0.2].forEach((z, idx) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.045, 0.007, 6, 14),
          idx === 0 ? brassMat : bluedMat
        );
        ring.position.z = z;
        bar.add(ring);
      });
      addBox(p, 0.12, 0.12, 0.2, polymerMat, 0, 0.01, 0);
      addCylinder(p, 0.05, 0.14, steelMat, 0, 0.01, -0.07);
      addBox(p, 0.09, 0.09, 0.22, steelMat, 0, -0.02, 0.14);
      addBox(p, 0.09, 0.14, 0.1, brassMat, 0.12, -0.06, 0.05);
      addBox(p, 0.07, 0.1, 0.05, polymerMat, 0, -0.09, 0.1);
      addHand(p, 0, -0.13, 0.1);
      addHand(p, 0, -0.1, -0.12);
    }

    // 3: AK-47
    {
      const p = views[3];
      addBox(p, 0.05, 0.07, 0.28, bluedMat, 0, 0.02, 0);
      addCylinder(p, 0.011, 0.45, steelMat, 0, 0.045, -0.36);
      addCylinder(p, 0.009, 0.38, bluedMat, 0, 0.075, -0.3);
      addBox(p, 0.012, 0.03, 0.012, brassMat, 0, 0.07, -0.55);
      addBox(p, 0.02, 0.015, 0.02, bluedMat, 0, 0.1, -0.01);
      addBox(p, 0.05, 0.045, 0.22, woodMat, 0, 0.02, -0.26);
      addBox(p, 0.045, 0.03, 0.2, woodMat, 0, 0.06, -0.28);
      addRotatedBox(p, 0.04, 0.17, 0.06, polymerMat, 0, -0.1, -0.06, 0.28);
      addRotatedBox(p, 0.035, 0.09, 0.045, woodMat, 0, -0.075, 0.07, 0.22);
      addRotatedBox(p, 0.045, 0.1, 0.32, woodMat, 0, 0, 0.28, 0.08);
      addHand(p, 0, -0.07, 0.07);
      addHand(p, 0, -0.015, -0.26);
    }

    // 4: SMG
    {
      const p = views[4];
      addBox(p, 0.05, 0.07, 0.3, bluedMat, 0, 0.02, -0.02);
      addCylinder(p, 0.014, 0.2, steelMat, 0, 0.04, -0.28);
      addCylinder(p, 0.02, 0.1, polymerMat, 0, 0.04, -0.38);
      addBox(p, 0.012, 0.025, 0.012, brassMat, 0, 0.07, -0.4);
      addRotatedBox(p, 0.032, 0.18, 0.05, polymerMat, 0, -0.12, -0.04, 0.08);
      addRotatedBox(p, 0.036, 0.1, 0.05, polymerMat, 0, -0.075, 0.08, 0.25);
      addBox(p, 0.045, 0.05, 0.16, polymerMat, 0, 0, -0.2);
      addBox(p, 0.02, 0.03, 0.25, steelMat, 0, 0.015, 0.24);
      addBox(p, 0.03, 0.09, 0.02, steelMat, 0, 0, 0.37);
      addHand(p, 0, -0.07, 0.08);
      addHand(p, 0, -0.06, -0.2);
    }

    // 5: SNIPER RIFLE
    {
      const p = views[5];
      addBox(p, 0.05, 0.07, 0.3, bluedMat, 0, 0.02, 0);
      addCylinder(p, 0.014, 0.75, steelMat, 0, 0.045, -0.55);
      addCylinder(p, 0.02, 0.1, bluedMat, 0, 0.045, -0.94);
      addBox(p, 0.045, 0.055, 0.4, woodMat, 0, 0, -0.35);
      addCylinder(p, 0.022, 0.28, bluedMat, 0, 0.115, -0.08);
      addCylinder(p, 0.03, 0.06, polymerMat, 0, 0.115, -0.24);
      addCylinder(p, 0.03, 0.06, polymerMat, 0, 0.115, 0.08);
      addBox(p, 0.015, 0.035, 0.015, brassMat, 0, 0.088, -0.08);
      addBox(p, 0.012, 0.012, 0.07, steelMat, 0.04, 0.04, 0.04);
      addRotatedBox(p, 0.05, 0.14, 0.34, woodMat, 0, 0, 0.3, 0.12);
      addRotatedBox(p, 0.04, 0.1, 0.05, woodMat, 0, -0.07, 0.06, 0.3);
      addHand(p, 0, -0.1, 0.07);
      addHand(p, 0, -0.04, -0.3);
    }

    // 6: ROCKET LAUNCHER
    {
      const p = views[6];
      addCylinder(p, 0.075, 0.9, oliveTubeMat, 0, 0.05, -0.3, 14);
      addCylinder(p, 0.085, 0.08, bluedMat, 0, 0.05, -0.74, 14);
      addCylinder(p, 0.09, 0.06, brassMat, 0, 0.05, 0.14, 14);
      addBox(p, 0.03, 0.05, 0.04, bluedMat, 0, 0.14, -0.2);
      addRotatedBox(p, 0.04, 0.12, 0.05, polymerMat, 0, -0.04, -0.05, 0.3);
      addRotatedBox(p, 0.04, 0.1, 0.05, polymerMat, 0, -0.03, -0.35, 0.1);
      addHand(p, 0, -0.1, -0.05);
      addHand(p, 0, -0.09, -0.35);
    }

    const flashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glow,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      })
    );
    flashSprite.scale.setScalar(0.45);
    flashSprite.position.set(0, 0.04, -0.62);
    gun.add(flashSprite);

    const flashLight = new THREE.PointLight(0xffb050, 0, 14, 0.8);
    flashLight.position.set(0, 0.05, -0.7);
    gun.add(flashLight);

    return { gun, views, pump, bar, flashSprite, flashLight };
  };

  const dispose = () => {
    Object.values(bodyGeos).forEach((g) => g.dispose());
    Object.values(limbGeos).forEach((g) => g.dispose());
    coinGeo.dispose();
    gemGeo.dispose();
    ringGeo.dispose();
    crownGeo.dispose();
    sharedMatsList.forEach((m) => m.dispose());
  };

  return {
    createMonsterModel,
    createTreasureModel,
    createItemModel,
    createWeaponRig,
    dispose,
  };
}
