import * as THREE from 'three';
import { CityBuilding } from './cityLayout';
import { PROPERTIES } from './gameData';
import { ROUNDABOUT_FLARE_ALPHA } from './roundabouts';
import {
  ProceduralTextures,
  addInkOutline,
  createComicGradientMap,
  createSignTexture,
} from './materials';
import {
  add3DAcUnit,
  add3DBalcony,
  add3DBayWindow,
  add3DChimney,
  add3DCornerPilasters,
  add3DDormer,
  add3DEntranceDoor,
  add3DGarage,
  add3DGutterAndDownspout,
  add3DHipRoof,
  add3DWindow,
  add3DYardProps,
  buildingHash,
  getArchMaterials,
} from './architectureKit';
import { mergeStaticGroupByMaterial } from './meshOptimizer';

let _sharedComicGrad: THREE.DataTexture | null = null;
function getComicGrad(): THREE.DataTexture {
  if (!_sharedComicGrad) {
    _sharedComicGrad = createComicGradientMap();
  }
  return _sharedComicGrad;
}

export interface CharacterRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Mesh;
  markerRing: THREE.Mesh;
  visionCone?: THREE.Mesh;
}

export interface PoliceCarRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  redBeacon: THREE.Mesh;
  blueBeacon: THREE.Mesh;
  headlights: THREE.Mesh[];
  visionCone: THREE.Mesh;
}

export interface CartelSuvRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  accentStrip: THREE.Mesh;
}

export interface DistrictGateRig {
  group: THREE.Group;
  armGroup: THREE.Group;
  statusStripMat: THREE.MeshStandardMaterial;
  roadLineMat: THREE.MeshBasicMaterial;
}

export function createCharacterRig(opts: {
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  skinColor?: string;
  isPolice?: boolean;
  isSupplier?: boolean;
  isCartel?: boolean;
  tieColor?: string;
  hasBackpack?: boolean;
  hatColor?: string;
  contactShadowTex: THREE.Texture;
}): CharacterRig {
  const group = new THREE.Group();

  // 1. Contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: opts.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.044;
  group.add(shadowPlane);

  const legMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor,
    roughness: 0.85,
    metalness: 0.05,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.55,
    metalness: 0.15,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtColor,
    roughness: 0.72,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor ?? '#eab38f',
    roughness: 0.65,
    metalness: 0.0,
  });

  // 2 & 3. Articulated Legs (smooth cylinders like stylized indie characters)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.78, 0);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.68, 10), legMat);
    legMesh.position.y = -0.34;
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.28), shoeMat);
    shoe.position.set(0, -0.72, 0.04);
    shoe.castShadow = true;
    legPivot.add(shoe);
    return legPivot;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  group.add(leftLeg, rightLeg);

  // 4. Rounded Torso + Belt
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.68, 12), shirtMat);
  torso.scale.set(1.12, 1, 0.72);
  torso.position.y = 1.12;
  torso.castShadow = true;
  group.add(torso);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.4 })
  );
  belt.scale.set(1.14, 1, 0.74);
  belt.position.y = 0.82;
  group.add(belt);

  if (opts.isPolice) {
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.09, 0.04),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.9 })
    );
    badge.position.set(0.12, 1.24, 0.16);
    group.add(badge);
  }

  if (opts.isCartel) {
    // Benzie Cartel gold tie + crimson lapel emblem
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: opts.tieColor ?? '#facc15', roughness: 0.3, metalness: 0.65 })
    );
    tie.position.set(0, 1.15, 0.17);
    group.add(tie);

    const lapelCrest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.045, 0),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#dc2626',
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
    lapelCrest.position.set(-0.12, 1.28, 0.17);
    group.add(lapelCrest);
  }

  if (opts.hasBackpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.46, 0.18),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.78, metalness: 0.15 })
    );
    pack.position.set(0, 1.14, -0.2);
    pack.castShadow = true;
    group.add(pack);
  }

  // 5 & 6. Articulated Arms
  const makeArm = (xOffset: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.4, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.4, 10), shirtMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), skinMat);
    hand.position.y = -0.45;
    armPivot.add(hand);
    return armPivot;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);
  group.add(leftArm, rightArm);

  // 7. Smooth Head + Cap/Hair + Cartel Sunglasses/Fedora
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skinMat);
  head.position.y = 1.68;
  head.castShadow = true;
  group.add(head);

  const eyeMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.3 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
  leftEye.position.set(-0.07, 0.02, 0.18);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
  rightEye.position.set(0.07, 0.02, 0.18);
  head.add(leftEye, rightEye);

  if (opts.isCartel) {
    const shadesMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.1, metalness: 0.9 });
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.06), shadesMat);
    shades.position.set(0, 0.025, 0.18);
    head.add(shades);
  }

  if (opts.isCartel) {
    // Crimson/black Cartel Fedora hat
    const fedoraMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 14), fedoraMat);
    brim.position.y = 0.13;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.16, 14), fedoraMat);
    crown.position.y = 0.21;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.195, 0.035, 14),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
    );
    band.position.y = 0.15;
    head.add(brim, crown, band);
  } else if (opts.isPolice || opts.isSupplier || opts.hatColor) {
    const capColor = opts.isPolice ? '#1e3a8a' : opts.hatColor ?? '#27272a';
    const capMat = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.45, metalness: 0.2 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      capMat
    );
    crown.position.y = 0.04;
    head.add(crown);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.025, 12, 1, false, -0.7, 1.4), capMat);
    visor.position.set(0, 0.06, 0.14);
    head.add(visor);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.85 })
    );
    hair.position.y = 0.04;
    head.add(hair);
  }

  // 8. Ground status ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: opts.isPolice ? '#ef4444' : opts.isCartel ? '#dc2626' : opts.isSupplier ? '#f59e0b' : '#10b981',
    transparent: true,
    opacity: opts.isSupplier || opts.isCartel ? 0.72 : 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const markerRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.72, 24), ringMat);
  markerRing.rotation.x = -Math.PI / 2;
  markerRing.position.y = 0.056;
  group.add(markerRing);

  let visionCone: THREE.Mesh | undefined;
  if (opts.isPolice) {
    const halfAngle = Math.PI * 0.24;
    const coneGeo = new THREE.CircleGeometry(18, 20, -Math.PI / 2 - halfAngle, halfAngle * 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    visionCone = new THREE.Mesh(coneGeo, coneMat);
    visionCone.rotation.x = -Math.PI / 2;
    visionCone.position.y = 0.052;
    group.add(visionCone);
  }

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    markerRing,
    visionCone,
  };
}

export function createPoliceCarRig(contactShadowTex: THREE.Texture): PoliceCarRig {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 5.2),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.044;
  group.add(shadow);

  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.16,
    metalness: 0.68,
  });
  const whitePaint = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.16,
    metalness: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.08,
    metalness: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.18,
    metalness: 0.95,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.65, 4.4), darkMetal);
  hull.position.y = 0.62;
  hull.castShadow = true;
  group.add(hull);

  const doors = new THREE.Mesh(new THREE.BoxGeometry(2.09, 0.56, 1.9), whitePaint);
  doors.position.set(0, 0.64, 0.1);
  group.add(doors);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.58, 2.2), whitePaint);
  cabin.position.set(0, 1.22, -0.15);
  cabin.castShadow = true;
  group.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 2.24), glassMat);
  windshield.position.set(0, 1.22, -0.15);
  group.add(windshield);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 0.22), chromeMat);
  frontBumper.position.set(0, 0.36, 2.22);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 0.22), chromeMat);
  rearBumper.position.set(0, 0.36, -2.22);
  group.add(frontBumper, rearBumper);

  const barBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.08, 0.32),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.5 })
  );
  barBase.position.set(0, 1.54, -0.1);
  group.add(barBase);

  const redBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.14, 0.28),
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  redBeacon.position.set(-0.32, 1.61, -0.1);
  const blueBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.14, 0.28),
    new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#3b82f6',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  blueBeacon.position.set(0.32, 1.61, -0.1);
  group.add(redBeacon, blueBeacon);

  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fef08a',
    emissiveIntensity: 1.2,
    roughness: 0.15,
  });
  const hlLeft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), headMat);
  hlLeft.position.set(-0.7, 0.65, 2.21);
  const hlRight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), headMat);
  hlRight.position.set(0.7, 0.65, 2.21);
  group.add(hlLeft, hlRight);

  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9, metalness: 0.05 });
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelCoords = [
    [-1.02, 0.38, 1.35],
    [1.02, 0.38, 1.35],
    [-1.02, 0.38, -1.35],
    [1.02, 0.38, -1.35],
  ];
  const wheels: THREE.Mesh[] = [];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    group.add(w);
    wheels.push(w);
  }

  const halfAngle = Math.PI * 0.22;
  const coneGeo = new THREE.CircleGeometry(24, 22, -Math.PI / 2 - halfAngle, halfAngle * 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const visionCone = new THREE.Mesh(coneGeo, coneMat);
  visionCone.rotation.x = -Math.PI / 2;
  visionCone.position.set(0, 0.052, 1.5);
  group.add(visionCone);

  return {
    group,
    wheels,
    redBeacon,
    blueBeacon,
    headlights: [hlLeft, hlRight],
    visionCone,
  };
}

export function createParkedSedan(
  x: number,
  z: number,
  rotY: number,
  paintColor: string,
  contactShadowTex: THREE.Texture
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 5.0),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.044;
  group.add(shadow);

  const paintMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.16,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.2,
    metalness: 0.9,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.62, 4.35), paintMat);
  body.position.y = 0.6;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.54, 2.1), paintMat);
  cabin.position.set(0, 1.18, -0.12);
  cabin.castShadow = true;
  group.add(cabin);

  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.42, 1.95), glassMat);
  windows.position.set(0, 1.16, -0.12);
  group.add(windows);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.18, 0.2), chromeMat);
  frontBumper.position.set(0, 0.36, 2.18);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.18, 0.2), chromeMat);
  rearBumper.position.set(0, 0.36, -2.18);
  group.add(frontBumper, rearBumper);

  const tailMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#dc2626',
    emissiveIntensity: 0.85,
  });
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.05), tailMat);
  tailL.position.set(-0.65, 0.68, -2.18);
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.05), tailMat);
  tailR.position.set(0.65, 0.68, -2.18);
  group.add(tailL, tailR);

  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wy, wz] of [
    [-0.98, 0.36, 1.32],
    [0.98, 0.36, 1.32],
    [-0.98, 0.36, -1.32],
    [0.98, 0.36, -1.32],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    group.add(w);
  }

  return group;
}

export function createCartelSuvRig(contactShadowTex: THREE.Texture): CartelSuvRig {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 5.6),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.044;
  group.add(shadow);

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#111115',
    roughness: 0.16,
    metalness: 0.72,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#991b1b',
    roughness: 0.18,
    metalness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.92 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.08, metalness: 0.9 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.78, 4.8), obsidianMat);
  hull.position.y = 0.74;
  hull.castShadow = true;
  group.add(hull);

  const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 4.84), crimsonMat);
  accentStrip.position.y = 0.68;
  group.add(accentStrip);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.72, 2.85), obsidianMat);
  cabin.position.set(0, 1.48, -0.25);
  cabin.castShadow = true;
  group.add(cabin);

  const tintedGlass = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.5, 2.65), glassMat);
  tintedGlass.position.set(0, 1.46, -0.25);
  group.add(tintedGlass);

  // Gold Grill & Emblem
  const grill = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 0.12), goldMat);
  grill.position.set(0, 0.72, 2.42);
  group.add(grill);

  const roofCrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.1, 0.3),
    new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#dc2626', emissiveIntensity: 1.2 })
  );
  roofCrest.position.set(0, 1.88, -0.2);
  group.add(roofCrest);

  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.32, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  for (const [wx, wy, wz] of [
    [-1.12, 0.45, 1.48],
    [1.12, 0.45, 1.48],
    [-1.12, 0.45, -1.48],
    [1.12, 0.45, -1.48],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels, accentStrip };
}

export function createBuildingGroup(
  b: CityBuilding,
  textures: ProceduralTextures
): { group: THREE.Group; neonMeshes: THREE.Mesh[]; detailGroup: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  const detailGroup = new THREE.Group();
  detailGroup.userData.isArchDetail = true;
  group.add(detailGroup);
  const neonMeshes: THREE.Mesh[] = [];

  const grad = textures.comicGradient;
  const mats = getArchMaterials(textures);
  const hSeed = buildingHash(b.x, b.z, 1);
  const variant = Math.floor(hSeed * 3); // 0, 1, 2
  const houseNum = String(1 + (Math.abs(Math.round(b.x * 3 + b.z * 5)) % 98));

  // Helper: add real 3D recessed window grids across any building facade
  const addFacadeWindows = (
    targetParent: THREE.Group,
    targetDetail: THREE.Group,
    faceW: number,
    faceH: number,
    faceOffset: number,
    rotY: number,
    floorsCount: number,
    startY: number,
    floorStep: number,
    winOpts: {
      w?: number;
      h?: number;
      shutters?: boolean;
      shutterColor?: string;
      flowerBox?: boolean;
      skipGroundCenter?: boolean;
      skipFloorCenter?: number;
      coolOnly?: boolean;
      frameMat?: THREE.Material;
    } = {}
  ) => {
    const winW = winOpts.w ?? 1.4;
    const winH = winOpts.h ?? 1.55;
    const cols = Math.max(1, Math.min(5, Math.floor((faceW - 1.6) / 3.0)));
    const spanX = cols > 1 ? Math.min(faceW - 2.6, (cols - 1) * 3.1) : 0;
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);
    const tx = Math.cos(rotY);
    const tz = -Math.sin(rotY);

    for (let fl = 0; fl < floorsCount; fl++) {
      const wy = startY + fl * floorStep;
      if (wy + winH * 0.55 > startY + faceH - 0.5) continue;
      for (let c = 0; c < cols; c++) {
        const localX = cols > 1 ? -spanX / 2 + (c / (cols - 1)) * spanX : 0;
        if (winOpts.skipGroundCenter && fl === 0 && Math.abs(localX) < 1.85) continue;
        if (winOpts.skipFloorCenter !== undefined && fl === winOpts.skipFloorCenter && Math.abs(localX) < 2.2) continue;
        const litHash = buildingHash(b.x + localX, b.z + wy, c * 11 + fl * 7);
        const lit: 'warm' | 'cool' | 'dark' = winOpts.coolOnly
          ? litHash > 0.35
            ? 'cool'
            : 'dark'
          : litHash > 0.42
            ? 'warm'
            : litHash > 0.16
              ? 'cool'
              : 'dark';
        add3DWindow(targetParent, targetDetail, mats, {
          x: sinR * faceOffset + tx * localX,
          y: wy,
          z: cosR * faceOffset + tz * localX,
          rotY,
          w: winW,
          h: winH,
          lit,
          shutters: winOpts.shutters,
          shutterColor: winOpts.shutterColor,
          flowerBox: Boolean(winOpts.flowerBox && litHash > 0.45 && fl >= 0),
          flowerSeed: Math.floor(litHash * 20) + fl + c,
          frameMat: winOpts.frameMat,
          glowMeshes: neonMeshes,
        });
      }
    }
  };

  // Determine front orientation once so doors, awnings, balconies & yards align cleanly
  const propDef = b.propertyId ? PROPERTIES.find((p) => p.id === b.propertyId) : undefined;
  const facingX = propDef ? propDef.doorPos.x - b.x : 0;
  const facingZ = propDef ? propDef.doorPos.z - b.z : 1;
  let faceRot = 0;
  let faceOffsetDist = b.d / 2;
  let faceSpan = b.w;
  if (b.frontDir) {
    if (b.frontDir === 'e') {
      faceRot = Math.PI / 2;
      faceOffsetDist = b.w / 2;
      faceSpan = b.d;
    } else if (b.frontDir === 'w') {
      faceRot = -Math.PI / 2;
      faceOffsetDist = b.w / 2;
      faceSpan = b.d;
    } else if (b.frontDir === 'n') {
      faceRot = Math.PI;
    }
  } else if (Math.abs(facingX) > Math.abs(facingZ)) {
    faceRot = facingX > 0 ? Math.PI / 2 : -Math.PI / 2;
    faceOffsetDist = b.w / 2;
    faceSpan = b.d;
  } else if (facingZ < 0) {
    faceRot = Math.PI;
  }

  // 1. Stepped dressed-stone foundation plinth with ink outline
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(b.w + 0.72, 0.62, b.d + 0.72),
    mats.stonePlinth
  );
  plinth.position.y = 0.31;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  addInkOutline(plinth, 24);
  group.add(plinth);

  // 2. Material choice per building style (clean stucco/stone/brick/corrugated/glass)
  const tintForGlass = new THREE.Color(b.color).lerp(new THREE.Color('#ffffff'), 0.38);
  let mainMat: THREE.MeshToonMaterial;
  if (b.style === 'glass') {
    mainMat = new THREE.MeshToonMaterial({
      color: tintForGlass,
      map: textures.glassFacade,
      emissive: '#ffffff',
      emissiveMap: textures.glassEmissive,
      emissiveIntensity: 0.38,
      gradientMap: grad,
    });
  } else if (b.style === 'brick') {
    mainMat = new THREE.MeshToonMaterial({
      color: new THREE.Color(b.color).lerp(new THREE.Color('#ffffff'), 0.14),
      map: textures.stucco,
      gradientMap: grad,
    });
  } else if (b.style === 'warehouse') {
    mainMat = new THREE.MeshToonMaterial({
      color: b.color,
      map: textures.corrugated,
      gradientMap: grad,
    });
  } else if (b.style === 'cartel') {
    mainMat = new THREE.MeshToonMaterial({
      color: b.color,
      map: textures.stucco,
      gradientMap: grad,
    });
  } else {
    mainMat = new THREE.MeshToonMaterial({
      color: b.color,
      map: textures.stucco,
      gradientMap: grad,
    });
  }

  const isComicCustom = b.style.startsWith('comic_');
  const isVorstadt = b.district === 'vorstadt';
  const isFinancial = b.district === 'geschaeftsviertel' && b.style === 'glass';
  const isIndustrial = b.district === 'industrie' || b.style === 'warehouse' || b.style === 'industrial';
  const isLuxury = b.district === 'luxusviertel';
  const isCartel = b.style === 'cartel';
  const baseRoofY = 0.62 + b.h;
  const shutterPalette = ['#1d4ed8', '#15803d', '#991b1b', '#334155', '#7c2d12'];
  const shutterCol = shutterPalette[Math.abs(Math.round(b.x + b.z)) % shutterPalette.length];

  if (isComicCustom) {
    // Dedicated oriented group so local +Z ALWAYS faces the street (frontDir)
    const cg = new THREE.Group();
    const isEW = b.frontDir === 'e' || b.frontDir === 'w';
    const cw = isEW ? b.d : b.w;
    const cd = isEW ? b.w : b.d;
    cg.rotation.y = faceRot;
    group.add(cg);

    const comicDetail = new THREE.Group();
    comicDetail.rotation.y = faceRot;
    detailGroup.add(comicDetail);

    const roofMat = new THREE.MeshToonMaterial({
      color: b.accentColor || '#dc2626',
      map: textures.roofTiles,
      gradientMap: grad,
    });
    const accentMat = new THREE.MeshToonMaterial({
      color: b.accentColor || '#0ea5e9',
      gradientMap: grad,
    });
    const contrastWallMat = new THREE.MeshToonMaterial({
      color: new THREE.Color(b.color).offsetHSL(0.08, 0.08, -0.04),
      map: textures.stucco,
      gradientMap: grad,
    });
    const roofY = 0.62 + b.h;

    if (b.style === 'comic_cottage') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(cw, b.h, cd), mainMat);
      body.position.y = 0.62 + b.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      addInkOutline(body, 22);
      cg.add(body);
      add3DCornerPilasters(cg, mats, cw, b.h, cd, 0.62, mats.trimWhite);
      add3DHipRoof(cg, mats, { w: cw, d: cd, yBase: roofY, roofH: 3.4, roofMat });
      add3DChimney(cg, mats, textures, cw * 0.24, roofY + 1.0, -cd * 0.16, 2.4);
      add3DDormer(cg, mats, { x: 0, y: roofY + 1.15, z: cd * 0.26, roofMat, wallColor: b.color, glowMeshes: neonMeshes });
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, 0, 1, 2.4, 3.2, { shutters: true, shutterColor: shutterCol, flowerBox: true, skipGroundCenter: true });
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, Math.PI, 1, 2.4, 3.2, { shutters: true, shutterColor: shutterCol });
      addFacadeWindows(cg, comicDetail, cd, b.h, cw / 2, Math.PI / 2, 1, 2.4, 3.2, { shutters: true, shutterColor: shutterCol });
      addFacadeWindows(cg, comicDetail, cd, b.h, cw / 2, -Math.PI / 2, 1, 2.4, 3.2, { shutters: true, shutterColor: shutterCol });
      add3DEntranceDoor(cg, comicDetail, mats, { x: 0, y: 0.62, z: cd / 2, doorColor: b.accentColor, canopyColor: b.accentColor, withColumns: true, houseNumber: houseNum, glowMeshes: neonMeshes });
      add3DYardProps(cg, mats, textures, { w: cw * 0.94, dFront: 2.35, zStart: cd / 2 + 0.15, fenceStyle: 'picket', hasMailbox: true, hasPathLamp: true, seed: 3, glowMeshes: neonMeshes });
    } else if (b.style === 'comic_garden_home') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(cw, b.h, cd), mainMat);
      body.position.y = 0.62 + b.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      addInkOutline(body, 22);
      cg.add(body);
      add3DHipRoof(cg, mats, { w: cw, d: cd, yBase: roofY, roofH: 3.1, roofMat });
      add3DChimney(cg, mats, textures, -cw * 0.25, roofY + 0.9, -cd * 0.15, 2.2);
      add3DBayWindow(cg, mats, { x: -cw / 2, y: 2.3, z: 0, rotY: -Math.PI / 2, wallColor: b.color, roofColor: b.accentColor, glowMeshes: neonMeshes });
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, 0, 1, 2.4, 3.2, { shutters: true, shutterColor: '#15803d', flowerBox: true, skipGroundCenter: true });
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, Math.PI, 1, 2.4, 3.2, { flowerBox: true });
      add3DEntranceDoor(cg, comicDetail, mats, { x: 0, y: 0.62, z: cd / 2, doorColor: '#7c2d12', canopyColor: b.accentColor, withColumns: true, houseNumber: houseNum, glowMeshes: neonMeshes });
      // Covered timber garden terrace on front-right
      const deck = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.8, 0.22, 2.8), mats.wood);
      deck.position.set(0, 0.15, cd / 2 + 1.45);
      deck.receiveShadow = true;
      addInkOutline(deck, 26);
      cg.add(deck);
      add3DYardProps(cg, mats, textures, { w: cw * 0.95, dFront: 2.6, zStart: cd / 2 + 0.2, fenceStyle: 'hedge', hasMailbox: true, hasSeating: true, hasPathLamp: true, seed: 5, glowMeshes: neonMeshes });
    } else if (b.style === 'comic_garage_home') {
      // Main living volume on left (64% width) + integrated flush garage wing on right (36% width) so hitbox matches visual!
      const houseW = cw * 0.64;
      const garW = cw * 0.36;
      const houseBody = new THREE.Mesh(new THREE.BoxGeometry(houseW, b.h, cd), mainMat);
      houseBody.position.set(-cw / 2 + houseW / 2, 0.62 + b.h / 2, 0);
      houseBody.castShadow = true;
      houseBody.receiveShadow = true;
      addInkOutline(houseBody, 22);
      cg.add(houseBody);
      const roofGroup = new THREE.Group();
      roofGroup.position.x = -cw / 2 + houseW / 2;
      add3DHipRoof(roofGroup, mats, { w: houseW, d: cd, yBase: roofY, roofH: 3.1, roofMat });
      cg.add(roofGroup);
      add3DEntranceDoor(cg, comicDetail, mats, { x: -cw / 2 + houseW / 2, y: 0.62, z: cd / 2, doorColor: b.accentColor, canopyColor: b.accentColor, withColumns: true, houseNumber: houseNum, glowMeshes: neonMeshes });
      add3DGarage(cg, mats, textures, { x: cw / 2 - garW / 2, z: 0, w: garW, h: Math.min(3.5, b.h * 0.65), d: cd * 0.94, wallColor: b.color, roofColor: b.accentColor, glowMeshes: neonMeshes });
    } else if (b.style === 'comic_modern') {
      const lowerH = b.h * 0.52;
      const upperH = b.h * 0.48;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(cw, lowerH, cd), mainMat);
      lower.position.y = 0.62 + lowerH / 2;
      lower.castShadow = true;
      lower.receiveShadow = true;
      addInkOutline(lower, 22);
      cg.add(lower);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.78, upperH, cd * 0.76), contrastWallMat);
      upper.position.set(-cw * 0.08, 0.62 + lowerH + upperH / 2, -cd * 0.06);
      upper.castShadow = true;
      addInkOutline(upper, 22);
      cg.add(upper);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.55, 0.28, cd + 0.55), accentMat);
      slab.position.y = 0.62 + lowerH;
      addInkOutline(slab, 24);
      cg.add(slab);
      const topSlab = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.84, 0.3, cd * 0.82), accentMat);
      topSlab.position.set(-cw * 0.08, roofY + 0.1, -cd * 0.06);
      addInkOutline(topSlab, 24);
      cg.add(topSlab);
      add3DBalcony(cg, comicDetail, mats, { x: -cw * 0.06, y: 0.62 + lowerH + 0.14, z: cd * 0.38, w: Math.min(5.6, cw * 0.58), d: 1.45, railStyle: 'glass', withRoof: true, roofColor: '#0f172a', withPlanter: true, glowMeshes: neonMeshes });
      addFacadeWindows(cg, comicDetail, cw, lowerH, cd / 2, 0, 1, 2.35, 3.0, { w: 2.2, h: 2.1, coolOnly: true, skipGroundCenter: true, frameMat: mats.darkMetal });
      addFacadeWindows(cg, comicDetail, cw * 0.76, upperH, cd * 0.32, Math.PI, 1, 0.62 + lowerH + 1.8, 3.0, { w: 1.9, h: 1.8, frameMat: mats.darkMetal });
      add3DEntranceDoor(cg, comicDetail, mats, { x: 0, y: 0.62, z: cd / 2, doorColor: '#0f172a', canopyColor: b.accentColor, withColumns: false, houseNumber: houseNum, glowMeshes: neonMeshes });
      add3DYardProps(cg, mats, textures, { w: cw * 0.9, dFront: 2.1, zStart: cd / 2 + 0.15, fenceStyle: 'hedge', hasPathLamp: true, seed: 2, glowMeshes: neonMeshes });
    } else if (b.style === 'comic_villa') {
      const centerW = cw * 0.56;
      const wingW = cw * 0.22;
      const center = new THREE.Mesh(new THREE.BoxGeometry(centerW, b.h, cd), mainMat);
      center.position.y = 0.62 + b.h / 2;
      center.castShadow = true;
      center.receiveShadow = true;
      addInkOutline(center, 22);
      cg.add(center);
      for (const s of [-1, 1]) {
        const wingH = b.h * 0.74;
        const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, cd * 0.86), mainMat);
        wing.position.set(s * (centerW / 2 + wingW / 2), 0.62 + wingH / 2, -cd * 0.05);
        wing.castShadow = true;
        addInkOutline(wing, 22);
        cg.add(wing);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.4, 0.3, cd * 0.9), mats.trimGold);
        cap.position.set(s * (centerW / 2 + wingW / 2), 0.62 + wingH, -cd * 0.05);
        addInkOutline(cap, 24);
        cg.add(cap);
      }
      add3DHipRoof(cg, mats, { w: centerW, d: cd, yBase: roofY, roofH: 3.1, roofMat, fasciaColor: '#facc15' });
      add3DBalcony(cg, comicDetail, mats, { x: 0, y: 0.62 + b.h * 0.52, z: cd / 2, w: centerW * 0.78, d: 1.5, railStyle: 'glass', withPlanter: true, withSupports: true, glowMeshes: neonMeshes });
      addFacadeWindows(cg, comicDetail, centerW, b.h, cd / 2, 0, 2, 2.5, 3.8, { w: 1.8, h: 2.0, skipGroundCenter: true, frameMat: mats.trimGold });
      add3DEntranceDoor(cg, comicDetail, mats, { x: 0, y: 0.62, z: cd / 2, w: 2.2, h: 2.95, doorColor: '#78350f', canopyColor: '#1e1b4b', withColumns: true, houseNumber: houseNum, glowMeshes: neonMeshes });
      // Decorative pool strip on front garden
      const pool = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.44, 0.16, 1.85), new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#0284c7', emissiveIntensity: 0.35, roughness: 0.15 }));
      pool.position.set(-cw * 0.24, 0.16, cd / 2 + 1.45);
      addInkOutline(pool, 26);
      cg.add(pool);
      add3DYardProps(cg, mats, textures, { w: cw * 0.94, dFront: 2.4, zStart: cd / 2 + 0.18, fenceStyle: 'stone', hasPathLamp: true, seed: 8, glowMeshes: neonMeshes });
    } else if (b.style === 'comic_townhouse') {
      // Twin contrasting European rowhouses side by side
      const halfW = cw / 2;
      for (let t = 0; t < 2; t++) {
        const tx = t === 0 ? -halfW / 2 : halfW / 2;
        const th = t === 0 ? b.h : b.h - 1.2;
        const tMat = t === 0 ? mainMat : contrastWallMat;
        const tBody = new THREE.Mesh(new THREE.BoxGeometry(halfW - 0.12, th, cd), tMat);
        tBody.position.set(tx, 0.62 + th / 2, 0);
        tBody.castShadow = true;
        tBody.receiveShadow = true;
        addInkOutline(tBody, 22);
        cg.add(tBody);
        // Stepped gable crown
        const g1 = new THREE.Mesh(new THREE.BoxGeometry(halfW - 0.08, 0.9, cd * 0.92), accentMat);
        g1.position.set(tx, 0.62 + th + 0.45, 0);
        const g2 = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.56, 0.9, cd * 0.92), accentMat);
        g2.position.set(tx, 0.62 + th + 1.25, 0);
        addInkOutline(g1, 24);
        addInkOutline(g2, 24);
        cg.add(g1, g2);
        add3DEntranceDoor(cg, comicDetail, mats, { x: tx, y: 0.62, z: cd / 2, doorColor: t === 0 ? '#1e3a8a' : '#7c2d12', canopyColor: b.accentColor, withColumns: false, houseNumber: String(Number(houseNum) + t), glowMeshes: neonMeshes });
        const winWrap = new THREE.Group();
        winWrap.position.x = tx;
        const winDetailWrap = new THREE.Group();
        winDetailWrap.position.x = tx;
        cg.add(winWrap);
        comicDetail.add(winDetailWrap);
        addFacadeWindows(winWrap, winDetailWrap, halfW - 0.6, th, cd / 2, 0, Math.min(2, Math.floor((th - 2) / 3.2)), 4.6, 3.2, { shutters: true, shutterColor: t === 0 ? '#0f172a' : '#15803d', flowerBox: true });
      }
    } else if (b.style === 'comic_apartment') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(cw, b.h, cd), mainMat);
      body.position.y = 0.62 + b.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      addInkOutline(body, 22);
      cg.add(body);
      add3DCornerPilasters(cg, mats, cw, b.h, cd, 0.62, mats.trimWhite);
      const bandCount = Math.max(2, Math.floor(b.h / 3.6));
      for (let fl = 1; fl <= bandCount; fl++) {
        const fy = 0.62 + fl * 3.4;
        if (fy > roofY + 0.2) break;
        const band = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.42, 0.24, cd + 0.42), accentMat);
        band.position.y = fy;
        addInkOutline(band, 26);
        cg.add(band);
      }
      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.6, 2.2, cd * 0.6), contrastWallMat);
      penthouse.position.y = roofY + 1.1;
      penthouse.castShadow = true;
      addInkOutline(penthouse, 22);
      cg.add(penthouse);
      const flCount = Math.max(2, Math.floor((b.h - 2.0) / 3.4));
      for (let bf = 0; bf < Math.min(3, flCount); bf++) {
        add3DBalcony(cg, comicDetail, mats, {
          x: bf % 2 === 0 ? -cw * 0.2 : cw * 0.2,
          y: 4.02 + bf * 3.4,
          z: cd / 2,
          w: Math.min(4.0, cw * 0.34),
          d: 1.32,
          railStyle: 'glass',
          withPlanter: true,
          flowerSeed: bf + 1,
          glowMeshes: neonMeshes,
        });
      }
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, 0, flCount, 4.7, 3.4, { flowerBox: true });
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, Math.PI, flCount, 4.7, 3.4, { shutters: true, shutterColor: shutterCol });
      add3DEntranceDoor(cg, comicDetail, mats, { x: 0, y: 0.62, z: cd / 2, w: 2.6, h: 2.95, doorColor: '#0f172a', canopyColor: b.accentColor, withColumns: true, houseNumber: houseNum, glowMeshes: neonMeshes });
      add3DAcUnit(comicDetail, mats, cw * 0.28, roofY + 0.4, -cd * 0.22);
    } else if (b.style === 'comic_corner_shop') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(cw, b.h, cd), mainMat);
      body.position.y = 0.62 + b.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      addInkOutline(body, 22);
      cg.add(body);
      add3DCornerPilasters(cg, mats, cw, b.h, cd, 0.62, mats.trimCream);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.65, 0.48, cd + 0.65), accentMat);
      cornice.position.y = roofY + 0.14;
      addInkOutline(cornice, 24);
      cg.add(cornice);
      // Bright striped wrap-around awning on front face
      const awningW = cw * 0.9;
      const stripes = 7;
      const sw = awningW / stripes;
      for (let s = 0; s < stripes; s++) {
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(sw, 0.24, 1.85),
          s % 2 === 0 ? accentMat : mats.trimCream
        );
        seg.position.set(-awningW / 2 + (s + 0.5) * sw, 3.72, cd / 2 + 0.85);
        seg.rotation.x = 0.22;
        seg.castShadow = true;
        addInkOutline(seg, 26);
        cg.add(seg);
      }
      const shopWin = new THREE.Mesh(
        new THREE.BoxGeometry(cw * 0.78, 2.55, 0.18),
        new THREE.MeshToonMaterial({
          map: textures.shopInterior,
          emissive: '#fef3c7',
          emissiveMap: textures.shopInterior,
          emissiveIntensity: 0.65,
          gradientMap: grad,
        })
      );
      shopWin.position.set(0, 1.98, cd / 2 + 0.08);
      cg.add(shopWin);
      neonMeshes.push(shopWin);
      const upperFl = Math.max(1, Math.floor((b.h - 3.6) / 3.3));
      addFacadeWindows(cg, comicDetail, cw, b.h, cd / 2, 0, upperFl, 5.4, 3.3, { shutters: true, shutterColor: b.accentColor, flowerBox: true });
      addFacadeWindows(cg, comicDetail, cd, b.h, cw / 2, Math.PI / 2, upperFl, 5.4, 3.3, { shutters: true, shutterColor: b.accentColor });
      add3DEntranceDoor(cg, comicDetail, mats, { x: 0, y: 0.62, z: cd / 2, doorColor: b.accentColor, withCanopy: false, houseNumber: houseNum, glowMeshes: neonMeshes });
      // Sidewalk café bistro table outside shop
      const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 12), mats.trimCream);
      tTop.position.set(-cw * 0.28, 0.82, cd / 2 + 1.55);
      const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.82, 8), mats.darkMetal);
      tLeg.position.set(-cw * 0.28, 0.41, cd / 2 + 1.55);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.5, 8), accentMat);
      umb.position.set(-cw * 0.28, 2.35, cd / 2 + 1.55);
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.65, 6), mats.darkMetal);
      uPole.position.set(-cw * 0.28, 1.55, cd / 2 + 1.55);
      addInkOutline(umb, 26);
      cg.add(tTop, tLeg, uPole, umb);
    }

    mergeStaticGroupByMaterial(group, new Set([detailGroup]));
    mergeStaticGroupByMaterial(detailGroup);
    return { group, neonMeshes, detailGroup };
  }

  if (isFinancial) {
    // A. Financial District Stepped Skyscraper with protruding fins, sky-balconies & grand lobby
    const tier1H = b.h * 0.38;
    const tier2H = b.h * 0.42;
    const tier3H = b.h * 0.2;
    const accentMat = new THREE.MeshToonMaterial({ color: b.accentColor || '#0ea5e9', gradientMap: grad });

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, tier1H, b.d), mainMat);
    tier1.position.y = 0.62 + tier1H / 2;
    tier1.castShadow = true;
    tier1.receiveShadow = true;
    addInkOutline(tier1, 22);
    group.add(tier1);
    neonMeshes.push(tier1);

    // Corner metallic curtain-wall pilasters
    add3DCornerPilasters(group, mats, b.w, tier1H, b.d, 0.62, accentMat);

    const tier2W = b.w * 0.82;
    const tier2D = b.d * 0.82;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(tier2W, tier2H, tier2D), mainMat);
    tier2.position.y = 0.62 + tier1H + tier2H / 2;
    tier2.castShadow = true;
    tier2.receiveShadow = true;
    addInkOutline(tier2, 22);
    group.add(tier2);
    neonMeshes.push(tier2);

    // Horizontal sun-shading ledges wrapping tier 1 & tier 2
    for (const ly of [0.62 + tier1H, 0.62 + tier1H * 0.52]) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.65, 0.34, b.d + 0.65), accentMat);
      ledge.position.y = ly;
      addInkOutline(ledge, 24);
      group.add(ledge);
    }

    // Executive cantilevered glass sky-balconies on tier 2
    if (tier2W >= 6) {
      add3DBalcony(group, detailGroup, mats, {
        x: 0,
        y: 0.62 + tier1H + 0.35,
        z: tier2D / 2,
        w: Math.min(5.2, tier2W * 0.65),
        d: 1.45,
        railStyle: 'glass',
        withPlanter: true,
        glowMeshes: neonMeshes,
      });
      add3DBalcony(group, detailGroup, mats, {
        x: 0,
        y: 0.62 + tier1H + 0.35,
        z: -tier2D / 2,
        rotY: Math.PI,
        w: Math.min(5.2, tier2W * 0.65),
        d: 1.45,
        railStyle: 'glass',
        withPlanter: true,
        glowMeshes: neonMeshes,
      });
    }

    // Vertical structural facade ribs (detail LOD)
    for (const rx of [-tier2W * 0.32, 0, tier2W * 0.32]) {
      const ribF = new THREE.Mesh(new THREE.BoxGeometry(0.22, tier2H, 0.36), mats.lightMetal);
      ribF.position.set(rx, 0.62 + tier1H + tier2H / 2, tier2D / 2 + 0.14);
      const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.22, tier2H, 0.36), mats.lightMetal);
      ribB.position.set(rx, 0.62 + tier1H + tier2H / 2, -tier2D / 2 - 0.14);
      detailGroup.add(ribF, ribB);
    }

    const tier3W = b.w * 0.62;
    const tier3D = b.d * 0.62;
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(tier3W, tier3H, tier3D), mainMat);
    tier3.position.y = 0.62 + tier1H + tier2H + tier3H / 2;
    tier3.castShadow = true;
    tier3.receiveShadow = true;
    addInkOutline(tier3, 22);
    group.add(tier3);
    neonMeshes.push(tier3);

    const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(tier3W + 0.5, 0.42, tier3D + 0.5), accentMat);
    crownTrim.position.y = baseRoofY + 0.12;
    addInkOutline(crownTrim, 24);
    group.add(crownTrim);

    // Rooftop spire + glowing beacon + HVAC unit
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 9.5, 8), mats.lightMetal);
    spire.position.set(0, baseRoofY + 4.95, 0);
    spire.castShadow = true;
    addInkOutline(spire, 28);
    group.add(spire);
    const beaconLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.0, roughness: 0.15 })
    );
    beaconLight.position.set(0, baseRoofY + 9.75, 0);
    group.add(beaconLight);
    neonMeshes.push(beaconLight);
    add3DAcUnit(detailGroup, mats, tier3W * 0.25, baseRoofY + 0.65, -tier3D * 0.2);

    // Grand double-height lobby canopy & entrance door
    add3DEntranceDoor(group, detailGroup, mats, {
      x: 0,
      y: 0.62,
      z: b.d / 2,
      w: Math.min(3.2, b.w * 0.35),
      h: 3.1,
      doorColor: '#0f172a',
      canopyColor: b.accentColor || '#0ea5e9',
      withColumns: true,
      houseNumber: houseNum,
      glowMeshes: neonMeshes,
    });
  } else if (isVorstadt) {
    // B. Suburban Residential House (Rich 3D Home: Hip Roof, Dormers, Bay Window, Balcony, Porch, Garage, Yard!)
    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    houseBody.position.y = 0.62 + b.h / 2;
    houseBody.castShadow = true;
    houseBody.receiveShadow = true;
    addInkOutline(houseBody, 22);
    group.add(houseBody);
    add3DCornerPilasters(group, mats, b.w, b.h, b.d, 0.62, mats.trimCream);

    // Mid-level horizontal belt molding on 2-story homes
    if (b.h >= 6.5) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.38, 0.22, b.d + 0.38), mats.trimWhite);
      belt.position.y = 0.62 + 3.45;
      group.add(belt);
    }

    const roofMat = new THREE.MeshToonMaterial({
      color: b.accentColor || '#dc2626',
      map: textures.roofTiles,
      gradientMap: grad,
    });
    const roofH = Math.min(4.8, Math.max(3.1, b.h * 0.48));
    add3DHipRoof(group, mats, { w: b.w, d: b.d, yBase: baseRoofY, roofH, roofMat });

    // Detailed brick chimney with clay flue pots
    add3DChimney(group, mats, textures, b.w * 0.26, baseRoofY + roofH * 0.35, -b.d * 0.18, 2.8);

    // Protruding 3D dormer windows on front & back roof slopes
    add3DDormer(group, mats, {
      x: -b.w * 0.16,
      y: baseRoofY + roofH * 0.34,
      z: b.d * 0.26,
      roofMat,
      wallColor: b.color,
      glowMeshes: neonMeshes,
    });
    if (variant !== 1) {
      add3DDormer(group, mats, {
        x: b.w * 0.14,
        y: baseRoofY + roofH * 0.34,
        z: -b.d * 0.26,
        rotY: Math.PI,
        roofMat,
        wallColor: b.color,
        glowMeshes: neonMeshes,
      });
    }

    // Gutters & corner downspout
    add3DGutterAndDownspout(detailGroup, mats, { w: b.w, d: b.d, yRoof: baseRoofY + 0.08, side: variant === 0 ? -1 : 1 });

    // Real 3D recessed windows with shutters & flower boxes on all 4 facades
    const floorsCount = b.h >= 6.8 ? 2 : 1;
    addFacadeWindows(group, detailGroup, b.w, b.h, b.d / 2, 0, floorsCount, 2.25, 3.3, {
      shutters: true,
      shutterColor: shutterCol,
      flowerBox: true,
      skipGroundCenter: true,
      skipFloorCenter: floorsCount >= 2 ? 1 : undefined,
    });
    addFacadeWindows(group, detailGroup, b.w, b.h, b.d / 2, Math.PI, floorsCount, 2.25, 3.3, {
      shutters: true,
      shutterColor: shutterCol,
      flowerBox: variant === 0,
    });
    addFacadeWindows(group, detailGroup, b.d, b.h, b.w / 2, -Math.PI / 2, floorsCount, 2.25, 3.3, {
      shutters: true,
      shutterColor: shutterCol,
    });

    // Protruding 3D bay window (Erker) on side or front
    if (variant !== 2 && b.d >= 8) {
      add3DBayWindow(group, mats, {
        x: -b.w / 2,
        y: 2.25,
        z: 0,
        rotY: -Math.PI / 2,
        wallColor: b.color,
        roofColor: b.accentColor || '#dc2626',
        glowMeshes: neonMeshes,
      });
    }

    // Upper 3D balcony on 2-story homes (real wood/metal railing + balcony door + overhang)
    if (floorsCount >= 2) {
      add3DBalcony(group, detailGroup, mats, {
        x: 0,
        y: 4.12,
        z: b.d / 2,
        w: Math.min(4.2, b.w * 0.45),
        d: 1.5,
        railStyle: variant === 0 ? 'wood' : 'metal',
        withRoof: variant === 1,
        roofColor: b.accentColor || '#dc2626',
        withPlanter: true,
        withSupports: true,
        withSeating: true,
        flowerSeed: variant + 3,
        glowMeshes: neonMeshes,
      });
    }

    // Detailed front entrance door with porch steps, columns, lamps & house number
    add3DEntranceDoor(group, detailGroup, mats, {
      x: 0,
      y: 0.62,
      z: b.d / 2,
      doorColor: variant === 0 ? '#7c2d12' : '#1e3a8a',
      canopyColor: b.accentColor || '#dc2626',
      withColumns: true,
      houseNumber: houseNum,
      glowMeshes: neonMeshes,
    });

    // Attached garage with sectional door & driveway apron
    const garageW = Math.min(5.0, b.w * 0.44);
    add3DGarage(group, mats, textures, {
      x: b.w / 2 + garageW / 2 - 0.15,
      z: 0,
      w: garageW,
      h: 3.1,
      d: Math.min(6.4, b.d * 0.72),
      wallColor: b.color,
      roofColor: b.accentColor || '#dc2626',
      glowMeshes: neonMeshes,
    });

    // Front yard: lawn, stepping-stone path, picket/hedge fence, mailbox, trash bin, bushes & path lamp
    add3DYardProps(detailGroup, mats, textures, {
      w: b.w,
      dFront: 3.1,
      zStart: b.d / 2 + 0.15,
      fenceStyle: variant === 0 ? 'picket' : variant === 1 ? 'hedge' : 'stone',
      hasMailbox: true,
      hasTrashBin: true,
      hasPathLamp: true,
      hasSeating: variant === 2,
      seed: Math.floor(hSeed * 10),
      glowMeshes: neonMeshes,
    });
  } else if (isLuxury) {
    // C. Luxusviertel Modernist Villa (Cantilevered Volumes, Multi-Balconies, Glass Fronts, Pool Terrace!)
    const mainVol = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.78, b.h, b.d * 0.76),
      mainMat
    );
    mainVol.position.set(-b.w * 0.08, 0.62 + b.h / 2, 0);
    mainVol.castShadow = true;
    mainVol.receiveShadow = true;
    addInkOutline(mainVol, 22);
    group.add(mainVol);
    neonMeshes.push(mainVol);

    const upperCube = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.66, b.h * 0.48, b.d * 0.66),
      new THREE.MeshToonMaterial({ color: variant === 0 ? '#1e293b' : '#f8fafc', map: textures.stucco, gradientMap: grad })
    );
    upperCube.position.set(b.w * 0.12, 0.62 + b.h * 0.74, b.d * 0.08);
    upperCube.castShadow = true;
    addInkOutline(upperCube, 22);
    group.add(upperCube);

    // Sleek champagne-gold horizontal cornices
    for (const cy of [0.62 + b.h * 0.48, 0.62 + b.h]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.84, 0.3, b.d * 0.82), mats.trimGold);
      band.position.set(-b.w * 0.06, cy, 0);
      addInkOutline(band, 24);
      group.add(band);
    }

    // Multiple protruding reflective glass balconies + pergola roof
    const balW = Math.min(6.4, b.w * 0.56);
    add3DBalcony(group, detailGroup, mats, {
      x: -b.w * 0.06,
      y: 0.62 + b.h * 0.48,
      z: b.d * 0.38,
      w: balW,
      d: 1.85,
      railStyle: 'glass',
      withRoof: true,
      roofColor: '#0f172a',
      withPlanter: true,
      withSeating: true,
      flowerSeed: 5,
      glowMeshes: neonMeshes,
    });
    add3DBalcony(group, detailGroup, mats, {
      x: b.w * 0.12,
      y: 0.62 + b.h,
      z: b.d * 0.41,
      w: balW * 0.76,
      d: 1.55,
      railStyle: 'glass',
      withPlanter: true,
      flowerSeed: 7,
      glowMeshes: neonMeshes,
    });
    add3DBalcony(group, detailGroup, mats, {
      x: -b.w * 0.47,
      y: 0.62 + b.h * 0.48,
      z: 0,
      rotY: -Math.PI / 2,
      w: Math.min(4.8, b.d * 0.5),
      d: 1.45,
      railStyle: 'glass',
      withPlanter: true,
      glowMeshes: neonMeshes,
    });

    // Large reflective panoramic windows on ground & upper volumes
    addFacadeWindows(group, detailGroup, b.w * 0.7, b.h * 0.42, b.d * 0.38, 0, 1, 2.35, 3.2, {
      w: 2.3,
      h: 2.4,
      coolOnly: true,
      skipGroundCenter: true,
      frameMat: mats.darkMetal,
    });
    addFacadeWindows(group, detailGroup, b.w * 0.7, b.h * 0.85, -b.d * 0.38, Math.PI, 2, 2.35, 3.8, {
      w: 2.2,
      h: 2.1,
      frameMat: mats.darkMetal,
    });

    // Grand entrance door with portico columns & warm lights
    add3DEntranceDoor(group, detailGroup, mats, {
      x: -b.w * 0.08,
      y: 0.62,
      z: b.d * 0.38,
      w: 2.0,
      h: 2.85,
      doorColor: '#78350f',
      canopyColor: '#0f172a',
      withColumns: true,
      houseNumber: houseNum,
      glowMeshes: neonMeshes,
    });

    // Modern pool terrace with sparkling water, loungers & low garden wall
    const poolW = Math.min(8.2, b.w * 0.52);
    const poolD = Math.min(5.6, b.d * 0.4);
    const poolDeck = new THREE.Mesh(
      new THREE.BoxGeometry(poolW + 2.0, 0.22, poolD + 2.0),
      mats.trimWhite
    );
    poolDeck.position.set(b.w * 0.22, 0.11, -b.d * 0.34);
    poolDeck.receiveShadow = true;
    addInkOutline(poolDeck, 26);
    group.add(poolDeck);

    const poolWater = new THREE.Mesh(
      new THREE.PlaneGeometry(poolW, poolD),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        roughness: 0.1,
        metalness: 0.15,
        emissive: '#0284c7',
        emissiveIntensity: 0.35,
      })
    );
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.set(b.w * 0.22, 0.23, -b.d * 0.34);
    group.add(poolWater);

    // Patio loungers + umbrella + garden hedge + bollard lamp
    for (const lz of [-0.9, 0.9]) {
      const lounger = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.24, 1.9),
        new THREE.MeshToonMaterial({ color: '#f472b6', gradientMap: grad })
      );
      lounger.position.set(b.w * 0.22 + poolW / 2 + 0.52, 0.28, -b.d * 0.34 + lz);
      addInkOutline(lounger, 26);
      detailGroup.add(lounger);
    }
    add3DYardProps(detailGroup, mats, textures, {
      w: b.w * 0.85,
      dFront: 2.8,
      zStart: b.d * 0.38 + 0.15,
      fenceStyle: 'hedge',
      hasPathLamp: true,
      hasSeating: true,
      seed: 9,
      glowMeshes: neonMeshes,
    });
  } else if (isIndustrial) {
    // D. Industriegebiet / Hafen Factory & Warehouse (Steel Ribs, Clerestory Windows, Sawtooth Roof, Loading Dock, Catwalk!)
    const warehouseBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    warehouseBody.position.y = 0.62 + b.h / 2;
    warehouseBody.castShadow = true;
    warehouseBody.receiveShadow = true;
    addInkOutline(warehouseBody, 22);
    group.add(warehouseBody);

    // Vertical structural steel I-beam ribs along walls
    const ribCount = Math.max(3, Math.floor(b.w / 4.8));
    for (let i = 0; i <= ribCount; i++) {
      const rx = -b.w / 2 + (i / ribCount) * b.w;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, b.h + 0.15, b.d + 0.42), mats.darkMetal);
      rib.position.set(rx, 0.62 + b.h / 2, 0);
      group.add(rib);
    }

    // Sawtooth skylights on roof (real 3D angled ridges with glowing glass!)
    const ridgeCount = Math.max(2, Math.min(4, Math.floor(b.w / 6.5)));
    const ridgeW = (b.w * 0.9) / ridgeCount;
    for (let i = 0; i < ridgeCount; i++) {
      const rx = -b.w * 0.45 + (i + 0.5) * ridgeW;
      const ridge = new THREE.Mesh(
        new THREE.BoxGeometry(ridgeW * 0.84, 1.45, b.d * 0.94),
        new THREE.MeshToonMaterial({ color: '#334155', map: textures.corrugated, gradientMap: grad })
      );
      ridge.position.set(rx, baseRoofY + 0.72, 0);
      ridge.rotation.z = 0.14;
      ridge.castShadow = true;
      addInkOutline(ridge, 24);
      group.add(ridge);

      const skylight = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.95, b.d * 0.86),
        mats.glassCoolLit
      );
      skylight.position.set(rx + ridgeW * 0.42, baseRoofY + 0.82, 0);
      group.add(skylight);
    }

    // Smokestack with yellow hazard band
    const stackH = Math.min(14, b.h * 1.15);
    const smokestack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.8, stackH, 10),
      new THREE.MeshToonMaterial({ color: '#64748b', gradientMap: grad })
    );
    smokestack.position.set(b.w * 0.36, 0.62 + stackH / 2, -b.d * 0.32);
    smokestack.castShadow = true;
    addInkOutline(smokestack, 28);
    group.add(smokestack);
    const stackBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.63, 0.9, 10),
      new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad })
    );
    stackBand.position.set(b.w * 0.36, 0.62 + stackH - 1.1, -b.d * 0.32);
    group.add(stackBand);

    // High industrial multi-pane clerestory windows on side & front walls
    addFacadeWindows(group, detailGroup, b.w, b.h, b.d / 2, 0, 1, Math.min(b.h - 1.2, 5.4), 3.0, {
      w: 2.2,
      h: 1.3,
      coolOnly: true,
      frameMat: mats.darkMetal,
    });
    addFacadeWindows(group, detailGroup, b.d, b.h, b.w / 2, Math.PI / 2, 1, Math.min(b.h - 1.2, 5.4), 3.0, {
      w: 2.4,
      h: 1.3,
      coolOnly: true,
      frameMat: mats.darkMetal,
    });

    // Raised loading dock with yellow bumper trim, corrugated roll-up shutter, steel canopy & bollards
    const dockW = Math.min(7.5, b.w * 0.6);
    const dockH = 1.15;
    const dockD = 2.4;
    const loadingDock = new THREE.Mesh(new THREE.BoxGeometry(dockW, dockH, dockD), mats.stonePlinth);
    loadingDock.position.set(0, dockH / 2, b.d / 2 + dockD / 2);
    loadingDock.receiveShadow = true;
    addInkOutline(loadingDock, 24);
    group.add(loadingDock);

    const hazardTrim = new THREE.Mesh(
      new THREE.BoxGeometry(dockW + 0.08, 0.32, 0.16),
      new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad })
    );
    hazardTrim.position.set(0, dockH - 0.14, b.d / 2 + dockD + 0.06);
    addInkOutline(hazardTrim, 26);
    group.add(hazardTrim);

    const shutter = new THREE.Mesh(
      new THREE.BoxGeometry(dockW * 0.78, 3.6, 0.18),
      new THREE.MeshToonMaterial({ color: '#cbd5e1', map: textures.corrugated, gradientMap: grad })
    );
    shutter.position.set(0, dockH + 1.8, b.d / 2 + 0.06);
    addInkOutline(shutter, 26);
    group.add(shutter);

    const dockCanopy = new THREE.Mesh(new THREE.BoxGeometry(dockW + 0.8, 0.24, 2.2), mats.darkMetal);
    dockCanopy.position.set(0, dockH + 3.9, b.d / 2 + 1.1);
    dockCanopy.rotation.x = 0.1;
    dockCanopy.castShadow = true;
    addInkOutline(dockCanopy, 26);
    group.add(dockCanopy);

    // Side yellow safety bollards & industrial AC unit
    for (const bx of [-dockW / 2 - 0.4, dockW / 2 + 0.4]) {
      const bollard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.95, 8),
        new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad })
      );
      bollard.position.set(bx, 0.48, b.d / 2 + dockD - 0.15);
      detailGroup.add(bollard);
    }
    add3DAcUnit(detailGroup, mats, -b.w * 0.28, baseRoofY + 0.35, -b.d * 0.22);
    add3DGutterAndDownspout(detailGroup, mats, { w: b.w, d: b.d, yRoof: baseRoofY, side: -1 });
  } else if (isCartel) {
    // E. Benzie Cartel Stronghold & Hacienda Mansion
    const fortressBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    fortressBody.position.y = 0.62 + b.h / 2;
    fortressBody.castShadow = true;
    fortressBody.receiveShadow = true;
    addInkOutline(fortressBody, 22);
    group.add(fortressBody);
    add3DCornerPilasters(group, mats, b.w, b.h, b.d, 0.62, mats.trimGold);

    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.65, 0.92, b.d + 0.65),
      new THREE.MeshToonMaterial({ color: '#2b0912', gradientMap: grad })
    );
    parapet.position.y = baseRoofY + 0.46;
    addInkOutline(parapet, 24);
    group.add(parapet);

    const merlonMat = new THREE.MeshToonMaterial({ color: '#b91c1c', gradientMap: grad });
    const merlonCountX = Math.max(3, Math.floor(b.w / 3.5));
    for (let i = 0; i < merlonCountX; i++) {
      const mx = -b.w / 2 + (i + 0.5) * (b.w / merlonCountX);
      const merlonF = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.78, 0.52), merlonMat);
      merlonF.position.set(mx, baseRoofY + 1.12, b.d / 2);
      const merlonB = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.78, 0.52), merlonMat);
      merlonB.position.set(mx, baseRoofY + 1.12, -b.d / 2);
      addInkOutline(merlonF, 26);
      addInkOutline(merlonB, 26);
      group.add(merlonF, merlonB);
    }

    // Corner watchtower with terracotta pyramid roof
    const towerW = Math.min(5.2, b.w * 0.32);
    const towerH = 4.6;
    const watchtower = new THREE.Mesh(
      new THREE.BoxGeometry(towerW, towerH, towerW),
      new THREE.MeshToonMaterial({ color: '#450a0a', gradientMap: grad })
    );
    watchtower.position.set(-b.w / 2 + towerW / 2, baseRoofY + towerH / 2, b.d / 2 - towerW / 2);
    watchtower.castShadow = true;
    addInkOutline(watchtower, 22);
    group.add(watchtower);
    add3DHipRoof(group, mats, {
      w: towerW,
      d: towerW,
      yBase: baseRoofY + towerH,
      roofH: 2.3,
      roofMat: new THREE.MeshToonMaterial({ color: '#991b1b', map: textures.roofTiles, gradientMap: grad }),
      fasciaColor: '#fbbf24',
    });

    const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.74, 0.28, b.d + 0.74), mats.trimGold);
    goldTrim.position.y = baseRoofY - 0.1;
    addInkOutline(goldTrim, 24);
    group.add(goldTrim);

    // Wrought-iron cartel balconies & glowing warm windows
    addFacadeWindows(group, detailGroup, b.w, b.h, b.d / 2, 0, Math.min(2, Math.floor(b.h / 4)), 2.5, 3.8, {
      shutters: true,
      shutterColor: '#450a0a',
      skipGroundCenter: true,
      frameMat: mats.trimGold,
    });
    if (b.h >= 6.8) {
      add3DBalcony(group, detailGroup, mats, {
        x: 0,
        y: 4.35,
        z: b.d / 2,
        w: Math.min(5.0, b.w * 0.48),
        d: 1.5,
        railStyle: 'metal',
        withPlanter: true,
        flowerSeed: 0,
        glowMeshes: neonMeshes,
      });
    }

    if (b.isBenzieHq) {
      const crownTower = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.52, 4.2, b.d * 0.52),
        new THREE.MeshToonMaterial({ color: '#2b0912', gradientMap: grad })
      );
      crownTower.position.y = baseRoofY + 2.4;
      crownTower.castShadow = true;
      addInkOutline(crownTower, 22);
      group.add(crownTower);

      const hqBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(12.5, 3.8),
        new THREE.MeshToonMaterial({
          map: textures.benzieCrest,
          emissive: '#ffffff',
          emissiveMap: textures.benzieCrest,
          emissiveIntensity: 0.8,
          gradientMap: grad,
        })
      );
      hqBanner.rotation.y = -Math.PI / 2;
      hqBanner.position.set(-b.w / 2 - 0.25, b.h - 2.2, 0);
      group.add(hqBanner);
      neonMeshes.push(hqBanner);
    }
  } else {
    // F. Downtown / Westside / Hafen Historic Brick & Commercial Apartment Blocks
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    body.position.y = 0.62 + b.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    addInkOutline(body, 22);
    group.add(body);
    if (b.style === 'glass') neonMeshes.push(body);

    add3DCornerPilasters(group, mats, b.w, b.h, b.d, 0.62, mats.trimCream);

    // Classic horizontal cornice bands
    for (const h of [0.62 + b.h * 0.35, 0.62 + b.h * 0.7, baseRoofY]) {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.52, 0.3, b.d + 0.52), mats.trimCream);
      cornice.position.y = h;
      cornice.castShadow = true;
      addInkOutline(cornice, 24);
      group.add(cornice);
    }

    // Parapet roof with pitched cap variant or flat roof + chimney + HVAC
    const roofCapColor = b.accentColor || '#1e293b';
    if (variant === 0 && b.h <= 11.5) {
      add3DHipRoof(group, mats, {
        w: b.w,
        d: b.d,
        yBase: baseRoofY + 0.14,
        roofH: Math.min(3.8, b.h * 0.34),
        roofMat: new THREE.MeshToonMaterial({ color: roofCapColor, map: textures.roofTiles, gradientMap: grad }),
      });
      add3DChimney(group, mats, textures, -b.w * 0.25, baseRoofY + 0.8, -b.d * 0.18, 2.5);
    } else {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.6, 0.62, b.d + 0.6),
        new THREE.MeshToonMaterial({ color: roofCapColor, gradientMap: grad })
      );
      roof.position.y = baseRoofY + 0.31;
      roof.castShadow = true;
      addInkOutline(roof, 24);
      group.add(roof);
      add3DChimney(group, mats, textures, -b.w * 0.28, baseRoofY + 0.62, -b.d * 0.22, 2.2);
      add3DAcUnit(detailGroup, mats, b.w * 0.22, baseRoofY + 0.94, -b.d * 0.16);
    }

    // Real 3D recessed windows across all 4 facades (with shutters & flower boxes on residential floors!)
    const upperFloors = Math.max(1, Math.min(4, Math.floor((b.h - 1.4) / 3.4)));
    addFacadeWindows(group, detailGroup, b.w, b.h, b.d / 2, 0, upperFloors, 4.9, 3.4, {
      shutters: variant !== 2,
      shutterColor: shutterCol,
      flowerBox: variant === 0,
    });
    addFacadeWindows(group, detailGroup, b.w, b.h, b.d / 2, Math.PI, upperFloors, 4.9, 3.4, {
      shutters: variant !== 2,
      shutterColor: shutterCol,
    });
    addFacadeWindows(group, detailGroup, b.d, b.h, b.w / 2, Math.PI / 2, upperFloors, 4.9, 3.4, {
      shutters: true,
      shutterColor: shutterCol,
    });
    addFacadeWindows(group, detailGroup, b.d, b.h, b.w / 2, -Math.PI / 2, upperFloors, 4.9, 3.4, {
      shutters: true,
      shutterColor: shutterCol,
    });

    // Real protruding 3D balconies on upper apartment floors (avoid storefront face side conflicts)
    if (b.h >= 7.2 && upperFloors >= 1) {
      const balFloorCount = Math.min(2, upperFloors);
      for (let bf = 0; bf < balFloorCount; bf++) {
        const by = 4.15 + bf * 3.4;
        if (by + 2.2 > baseRoofY) continue;
        // Alternate front/side balconies based on variant for visual variety
        const bSideRot = faceRot + (bf % 2 === 1 && variant === 2 ? Math.PI : 0);
        const bOffset = Math.abs(Math.sin(bSideRot)) > 0.5 ? b.w / 2 : b.d / 2;
        const bSpan = Math.abs(Math.sin(bSideRot)) > 0.5 ? b.d : b.w;
        add3DBalcony(group, detailGroup, mats, {
          x: Math.sin(bSideRot) * bOffset,
          y: by,
          z: Math.cos(bSideRot) * bOffset,
          rotY: bSideRot,
          w: Math.min(4.0, bSpan * 0.44),
          d: 1.38,
          railStyle: variant === 0 ? 'metal' : variant === 1 ? 'glass' : 'wood',
          withRoof: bf === balFloorCount - 1 && variant === 0,
          roofColor: roofCapColor,
          withPlanter: true,
          flowerSeed: bf * 3 + variant,
          glowMeshes: neonMeshes,
        });
      }
    }

    // Gutters, corner downspout & classic steel fire-escape ladder on the opposite wall
    add3DGutterAndDownspout(detailGroup, mats, { w: b.w, d: b.d, yRoof: baseRoofY, side: 1 });
    if (b.h >= 9.5) {
      const feGroup = detailGroup;
      for (let floor = 1; floor <= Math.floor(b.h / 4); floor++) {
        const platform = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 2.5), mats.darkMetal);
        platform.position.set(-b.w / 2 - 0.48, floor * 3.8, 0);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 2.5), mats.darkMetal);
        rail.position.set(-b.w / 2 - 0.92, floor * 3.8 + 0.42, 0);
        const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.8, 0.55), mats.darkMetal);
        ladder.position.set(-b.w / 2 - 0.48, floor * 3.8 - 1.9, 0.9);
        feGroup.add(platform, rail, ladder);
      }
    }
  }

  // Occasional vibrant rooftop comic billboards on tall commercial/downtown buildings
  const hashVal = Math.abs(Math.round(b.x * 13 + b.z * 7));
  if (
    textures.billboardTextures.length > 0 &&
    !isVorstadt &&
    !isLuxury &&
    !isCartel &&
    b.h >= 12 &&
    b.w >= 11 &&
    hashVal % 5 === 0
  ) {
    const bbTex = textures.billboardTextures[hashVal % textures.billboardTextures.length];
    const bbGroup = new THREE.Group();
    bbGroup.position.set(0, baseRoofY + 0.55, b.d * 0.34);

    for (const px of [-3.2, 3.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.8, 0.32), mats.darkMetal);
      post.position.set(px, 1.4, 0);
      addInkOutline(post, 26);
      bbGroup.add(post);
    }

    const bbFrame = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 4.4, 0.34),
      mats.darkMetal
    );
    bbFrame.position.set(0, 4.3, 0);
    bbFrame.castShadow = true;
    bbGroup.add(bbFrame);

    const bbMat = new THREE.MeshToonMaterial({
      map: bbTex,
      emissive: '#ffffff',
      emissiveMap: bbTex,
      emissiveIntensity: 0.25,
      gradientMap: grad,
    });
    const bbFront = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 3.9), bbMat);
    bbFront.position.set(0, 4.3, 0.19);
    const bbBack = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 3.9), bbMat);
    bbBack.rotation.y = Math.PI;
    bbBack.position.set(0, 4.3, -0.19);
    bbGroup.add(bbFront, bbBack);
    neonMeshes.push(bbFront, bbBack);
    group.add(bbGroup);
  }

  // 5. Storefront / Cartel Entrance, Lit Interior, Striped 3D Awning, Lamps & Custom Sign
  if (b.style === 'brick' || b.isOwnedProperty || b.style === 'cartel') {
    const storefront = new THREE.Group();
    storefront.rotation.y = faceRot;
    storefront.position.set(
      Math.sin(faceRot) * (faceOffsetDist + 0.05),
      0,
      Math.cos(faceRot) * (faceOffsetDist + 0.05)
    );

    const windowW = Math.min(9.5, faceSpan * 0.72);
    const windowMat = new THREE.MeshToonMaterial({
      map: textures.shopInterior,
      emissive: b.style === 'cartel' ? '#fca5a5' : '#fef3c7',
      emissiveMap: textures.shopInterior,
      emissiveIntensity: b.style === 'cartel' ? 0.45 : 0.62,
      gradientMap: grad,
    });
    const shopWindow = new THREE.Mesh(new THREE.BoxGeometry(windowW, 2.75, 0.16), windowMat);
    shopWindow.position.set(0, 1.98, 0.06);
    addInkOutline(shopWindow, 26);
    storefront.add(shopWindow);
    neonMeshes.push(shopWindow);

    const sillBar = new THREE.Mesh(new THREE.BoxGeometry(windowW + 0.4, 0.22, 0.34), mats.stonePlinth);
    sillBar.position.set(0, 0.56, 0.14);
    storefront.add(sillBar);

    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.2), mats.darkMetal);
    mullion.position.set(0, 1.98, 0.09);
    storefront.add(mullion);

    // Striped 3D comic awning with metal support brackets
    const awningW = windowW + 1.1;
    const stripeCount = 7;
    const stripeW = awningW / stripeCount;
    const awningColorA = b.style === 'cartel' ? '#991b1b' : b.accentColor || '#ef4444';
    const awningColorB = b.style === 'cartel' ? '#facc15' : '#fffbeb';
    const awMatA = new THREE.MeshToonMaterial({ color: awningColorA, gradientMap: grad });
    const awMatB = new THREE.MeshToonMaterial({ color: awningColorB, gradientMap: grad });
    const awningGroup = new THREE.Group();
    awningGroup.position.set(0, 3.68, 0.78);
    awningGroup.rotation.x = 0.2;
    for (let s = 0; s < stripeCount; s++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(stripeW, 0.26, 1.72),
        s % 2 === 0 ? awMatA : awMatB
      );
      seg.position.x = -awningW / 2 + (s + 0.5) * stripeW;
      seg.castShadow = true;
      addInkOutline(seg, 26);
      awningGroup.add(seg);
    }
    storefront.add(awningGroup);
    for (const bx of [-awningW * 0.44, awningW * 0.44]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), mats.darkMetal);
      strut.position.set(bx, 3.35, 0.65);
      strut.rotation.x = 0.85;
      storefront.add(strut);
    }

    if (b.style === 'cartel') {
      const crestSign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(8.0, windowW), 2.1),
        new THREE.MeshToonMaterial({
          map: textures.benzieCrest,
          emissive: '#ffffff',
          emissiveMap: textures.benzieCrest,
          emissiveIntensity: 0.6,
          gradientMap: grad,
        })
      );
      crestSign.position.set(0, 5.15, 0.14);
      storefront.add(crestSign);
      neonMeshes.push(crestSign);
    } else {
      const signTitle = propDef
        ? propDef.name
        : b.id === 'b_dt_apotheke'
          ? 'Apotheke Downtown'
          : 'Kiosk & Markt';
      const signTex = createSignTexture(
        signTitle,
        '#fffbeb',
        '#0f172a',
        b.accentColor,
        b.id === 'b_dt_apotheke'
      );
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(7.6, windowW), 1.48, 0.22),
        new THREE.MeshToonMaterial({ map: signTex, gradientMap: grad })
      );
      signBoard.position.set(0, 4.95, 0.14);
      addInkOutline(signBoard, 22);
      storefront.add(signBoard);
    }

    if (b.hasNeon || b.isOwnedProperty) {
      const neonSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.35, 0.68),
        new THREE.MeshStandardMaterial({
          map: textures.openNeon,
          emissive: '#ffffff',
          emissiveMap: textures.openNeon,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        })
      );
      neonSign.position.set(windowW * 0.24, 2.15, 0.16);
      storefront.add(neonSign);
      neonMeshes.push(neonSign);
    }

    // Flanking storefront sconces & miniature terracotta planter pots
    for (const px of [-windowW * 0.48, windowW * 0.48]) {
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), mats.lampGlow);
      sconce.position.set(px, 3.1, 0.18);
      storefront.add(sconce);
      neonMeshes.push(sconce);
    }

    group.add(storefront);
  }

  mergeStaticGroupByMaterial(group, new Set([detailGroup]));
  mergeStaticGroupByMaterial(detailGroup);

  return { group, neonMeshes, detailGroup };
}

export function createDistrictGate(
  x: number,
  z: number,
  rotY: number,
  label: string
): DistrictGateRig {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const postMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });
  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.4, 0.5), postMat);
  leftPost.position.set(-4.6, 2.2, 0);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.4, 0.5), postMat);
  rightPost.position.set(4.6, 2.2, 0);
  addInkOutline(leftPost, 24);
  addInkOutline(rightPost, 24);
  group.add(leftPost, rightPost);

  const arch = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.42, 0.48), postMat);
  arch.position.set(0, 4.4, 0);
  addInkOutline(arch, 24);
  group.add(arch);

  const signTex = createSignTexture(label, '#0f172a', '#fde047', '#f59e0b', false);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 1.1),
    new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
  );
  signMesh.position.set(0, 4.4, 0.26);
  group.add(signMesh);

  const statusStripMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 1.2,
  });
  const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 0.5), statusStripMat);
  statusStrip.position.set(0, 4.02, 0);
  group.add(statusStrip);

  const armGroup = new THREE.Group();
  armGroup.position.set(-4.25, 1.15, 0);
  const armMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.22, 0.18),
    new THREE.MeshToonMaterial({ color: '#ef4444', gradientMap: grad })
  );
  armMesh.position.set(4.2, 0, 0);
  addInkOutline(armMesh, 24);
  armGroup.add(armMesh);
  group.add(armGroup);

  const roadLineMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const roadLine = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 0.42), roadLineMat);
  roadLine.rotation.x = -Math.PI / 2;
  roadLine.position.y = 0.052;
  group.add(roadLine);

  return { group, armGroup, statusStripMat, roadLineMat };
}

export function createWaterTower(x: number, z: number, waterTowerTex: THREE.Texture): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const steelMat = new THREE.MeshToonMaterial({
    color: '#64748b',
    gradientMap: grad,
  });

  const legOffsets = [
    [-3.4, -3.4, 0.11, -0.11],
    [3.4, -3.4, 0.11, 0.11],
    [-3.4, 3.4, -0.11, -0.11],
    [3.4, 3.4, -0.11, 0.11],
  ];
  const legGeo = new THREE.CylinderGeometry(0.24, 0.34, 18, 8);
  for (const [lx, lz, rx, rz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, steelMat);
    leg.position.set(lx * 0.78, 8.8, lz * 0.78);
    leg.rotation.set(rx, 0, rz);
    leg.castShadow = true;
    addInkOutline(leg, 30);
    group.add(leg);
  }

  for (const h of [5.5, 11.2, 16.8]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(h === 16.8 ? 3.9 : h === 11.2 ? 4.4 : 5.0, 0.13, 6, 16), steelMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h;
    group.add(ring);
  }

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 17.5, 10), steelMat);
  pipe.position.y = 8.75;
  addInkOutline(pipe, 30);
  group.add(pipe);

  const tankMat = new THREE.MeshToonMaterial({
    map: waterTowerTex,
    gradientMap: grad,
  });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 6.2, 20), tankMat);
  tank.position.y = 20.2;
  tank.castShadow = true;
  addInkOutline(tank, 30);
  group.add(tank);

  const coneRoof = new THREE.Mesh(
    new THREE.ConeGeometry(4.75, 2.9, 20),
    new THREE.MeshToonMaterial({ color: '#0284c7', gradientMap: grad })
  );
  coneRoof.position.y = 24.75;
  coneRoof.castShadow = true;
  addInkOutline(coneRoof, 28);
  group.add(coneRoof);

  mergeStaticGroupByMaterial(group);

  return group;
}

export function createMountainRing(): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  const mountainMat = new THREE.MeshToonMaterial({
    color: '#6366a8',
    gradientMap: grad,
  });
  const farMountainMat = new THREE.MeshToonMaterial({
    color: '#4f5d96',
    gradientMap: grad,
  });
  const snowMat = new THREE.MeshToonMaterial({
    color: '#f8fafc',
    gradientMap: grad,
  });

  const peakCount = 40;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    // Harbor and open ocean are on the South (sinA > 0) and West (cosA < 0) sides.
    // Skip mountains on the harbor side to keep open ocean horizon view.
    if (sinA > -0.25 || cosA < 0.25) {
      continue;
    }

    const dist = 385 + (i % 3) * 38;
    const height = 58 + ((i * 23) % 48);
    const radius = 48 + ((i * 13) % 24);
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 6),
      i % 2 === 0 ? mountainMat : farMountainMat
    );
    peak.position.set(Math.cos(angle) * dist, height * 0.42, Math.sin(angle) * dist);
    peak.rotation.y = i * 0.7;
    addInkOutline(peak, 26, '#1e1b4b', 0.55);
    group.add(peak);

    // Crisp comic snow cap
    if (height > 66) {
      const capH = height * 0.3;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.31, capH, 6), snowMat);
      cap.position.set(
        Math.cos(angle) * dist,
        height * 0.42 + height * 0.5 - capH * 0.48,
        Math.sin(angle) * dist
      );
      cap.rotation.y = i * 0.7;
      addInkOutline(cap, 28, '#1e1b4b', 0.45);
      group.add(cap);
    }
  }
  mergeStaticGroupByMaterial(group);
  return group;
}

export function createStreetBench(x: number, z: number, rotY = 0): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const woodMat = new THREE.MeshToonMaterial({ color: '#d97706', gradientMap: grad });
  const ironMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.55), woodMat);
  seat.position.y = 0.48;
  addInkOutline(seat, 26);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.09), woodMat);
  backrest.position.set(0, 0.76, -0.24);
  backrest.rotation.x = -0.15;
  addInkOutline(backrest, 26);
  group.add(seat, backrest);

  for (const lx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.5), ironMat);
    leg.position.set(lx, 0.24, 0);
    group.add(leg);
  }
  return group;
}

export function createTrashCan(x: number, z: number): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.32, 0.96, 10),
    new THREE.MeshToonMaterial({ color: '#16a34a', gradientMap: grad })
  );
  body.position.y = 0.48;
  addInkOutline(body, 28);
  group.add(body);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.045, 6, 12),
    new THREE.MeshToonMaterial({ color: '#0f172a', gradientMap: grad })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.96;
  group.add(rim);

  return group;
}

export function createUtilityPole(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const woodMat = new THREE.MeshStandardMaterial({ color: '#452b1a', roughness: 0.92 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 8.2, 8), woodMat);
  pole.position.y = 4.1;
  pole.castShadow = true;
  group.add(pole);

  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), woodMat);
  crossArm.position.y = 7.4;
  group.add(crossArm);

  return group;
}

export function createPowerLines(poleCoords: [number, number][]): THREE.Group {
  const group = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({ color: '#18181b', transparent: true, opacity: 0.75 });

  for (let i = 0; i < poleCoords.length - 1; i++) {
    const [x1, z1] = poleCoords[i];
    const [x2, z2] = poleCoords[i + 1];
    if (Math.hypot(x2 - x1, z2 - z1) > 45) continue;

    for (const offset of [-0.75, 0.75]) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 6; s++) {
        const t = s / 6;
        const sag = Math.sin(t * Math.PI) * 0.45;
        pts.push(
          new THREE.Vector3(
            THREE.MathUtils.lerp(x1, x2, t) + offset * 0.5,
            7.4 - sag,
            THREE.MathUtils.lerp(z1, z2, t)
          )
        );
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      group.add(new THREE.Line(geo, lineMat));
    }
  }
  return group;
}

export function createStreetLamp(
  x: number,
  z: number,
  sunHaloTex: THREE.Texture
): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial; haloMat: THREE.SpriteMaterial } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#27272a',
    roughness: 0.35,
    metalness: 0.85,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.5, 8), metalMat);
  base.position.y = 0.25;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.6, 8), metalMat);
  pole.position.y = 3.05;
  pole.castShadow = true;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.1), metalMat);
  arm.position.set(0.5, 5.8, 0);
  group.add(arm);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 0.8,
    roughness: 0.15,
  });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.28), bulbMat);
  bulb.position.set(0.95, 5.72, 0);
  group.add(bulb);

  const haloMat = new THREE.SpriteMaterial({
    map: sunHaloTex,
    color: '#fbbf24',
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0.95, 5.65, 0);
  halo.scale.set(2.8, 2.8, 1);
  group.add(halo);

  return { group, bulbMat, haloMat };
}

export function createAtmTerminal(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.0, 0.8),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.75 })
  );
  body.position.y = 1.0;
  body.castShadow = true;
  group.add(body);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.55),
    new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 1.2,
      roughness: 0.15,
    })
  );
  screen.position.set(0, 1.32, 0.41);
  group.add(screen);

  const topSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.26, 0.84),
    new THREE.MeshStandardMaterial({
      color: '#059669',
      emissive: '#10b981',
      emissiveIntensity: 0.8,
      roughness: 0.3,
    })
  );
  topSign.position.y = 2.13;
  group.add(topSign);

  return group;
}

export function createShippingContainer(
  x: number,
  z: number,
  rotY: number,
  color: string,
  corrugatedTex: THREE.Texture
): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 2.8, 2.6),
    new THREE.MeshToonMaterial({
      color,
      map: corrugatedTex,
      gradientMap: grad,
    })
  );
  hull.position.y = 1.4;
  hull.castShadow = true;
  hull.receiveShadow = true;
  addInkOutline(hull, 22);
  group.add(hull);

  const frameMat = new THREE.MeshToonMaterial({ color: '#18181b', gradientMap: grad });
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.12), frameMat);
  bar1.position.set(3.12, 1.4, -0.4);
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.12), frameMat);
  bar2.position.set(3.12, 1.4, 0.4);
  group.add(bar1, bar2);

  return group;
}

export function createTreeInstances(positions: { x: number; z: number }[]): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  const count = positions.length;

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 3.2, 7);
  trunkGeo.translate(0, 1.6, 0);
  const trunkMat = new THREE.MeshToonMaterial({ color: '#92400e', gradientMap: grad });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunks.castShadow = true;

  // 3-tier lush vibrant comic evergreen pine boughs
  const lowerGeo = new THREE.ConeGeometry(2.15, 3.4, 8);
  lowerGeo.translate(0, 3.4, 0);
  const midGeo = new THREE.ConeGeometry(1.7, 3.1, 8);
  midGeo.translate(0, 5.1, 0);
  const topGeo = new THREE.ConeGeometry(1.2, 2.6, 8);
  topGeo.translate(0, 6.7, 0);

  const canopyMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: grad });
  const lowerMesh = new THREE.InstancedMesh(lowerGeo, canopyMat, count);
  const midMesh = new THREE.InstancedMesh(midGeo, canopyMat, count);
  const topMesh = new THREE.InstancedMesh(topGeo, canopyMat, count);
  lowerMesh.castShadow = true;
  midMesh.castShadow = true;
  topMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const greens = ['#16a34a', '#22c55e', '#15803d', '#10b981'];

  for (let i = 0; i < count; i++) {
    const s = 0.85 + ((i * 37) % 35) / 100;
    dummy.position.set(positions[i].x, 0, positions[i].z);
    dummy.rotation.y = (i * 1.3) % (Math.PI * 2);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    lowerMesh.setMatrixAt(i, dummy.matrix);
    midMesh.setMatrixAt(i, dummy.matrix);
    topMesh.setMatrixAt(i, dummy.matrix);
    color.set(greens[i % greens.length]);
    lowerMesh.setColorAt(i, color);
    midMesh.setColorAt(i, color);
    topMesh.setColorAt(i, color);
  }

  trunks.instanceMatrix.needsUpdate = true;
  lowerMesh.instanceMatrix.needsUpdate = true;
  midMesh.instanceMatrix.needsUpdate = true;
  topMesh.instanceMatrix.needsUpdate = true;
  if (lowerMesh.instanceColor) lowerMesh.instanceColor.needsUpdate = true;
  if (midMesh.instanceColor) midMesh.instanceColor.needsUpdate = true;
  if (topMesh.instanceColor) topMesh.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  lowerMesh.computeBoundingSphere();
  midMesh.computeBoundingSphere();
  topMesh.computeBoundingSphere();

  group.add(trunks, lowerMesh, midMesh, topMesh);
  return group;
}

export interface DriveableVehicleRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  headlights: THREE.Mesh[];
  labelSprite: THREE.Sprite;
}

export function createNameplateSprite(text: string, accentColor = '#10b981'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(9, 9, 11, 0.82)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 296, 48, 12);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 22), 160, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.52, 1);
  sprite.position.set(0, 2.38, 0);
  return sprite;
}

export function createDriveableVehicleRig(
  model: 'sedan' | 'cartel_suv' | 'van' | 'coupe',
  paintColor: string,
  label: string,
  contactShadowTex: THREE.Texture
): DriveableVehicleRig {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.4),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.044;
  group.add(shadow);

  const paintMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.16,
    metalness: 0.58,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#09090b',
    roughness: 0.08,
    metalness: 0.88,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });

  const isVan = model === 'van';
  const isSuv = model === 'cartel_suv';
  const isCoupe = model === 'coupe';

  const bodyW = isSuv ? 2.22 : isVan ? 2.15 : 2.0;
  const bodyH = isVan ? 1.15 : isSuv ? 0.78 : isCoupe ? 0.52 : 0.62;
  const bodyL = isVan ? 4.9 : isSuv ? 4.75 : 4.35;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyL), paintMat);
  hull.position.y = 0.35 + bodyH / 2;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  if (!isVan) {
    const cabH = isSuv ? 0.7 : isCoupe ? 0.48 : 0.56;
    const cabL = isSuv ? 2.75 : isCoupe ? 1.75 : 2.15;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.24, cabH, cabL), paintMat);
    cab.position.set(0, 0.35 + bodyH + cabH / 2 - 0.03, -0.15);
    cab.castShadow = true;
    group.add(cab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.2, cabH - 0.14, cabL - 0.14), glassMat);
    glass.position.copy(cab.position);
    group.add(glass);
  } else {
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.22, 0.52, 0.45), glassMat);
    windshield.position.set(0, 1.38, 1.85);
    group.add(windshield);
  }

  if (isSuv) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.06, 0.12, bodyL + 0.04),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 })
    );
    stripe.position.y = 0.7;
    group.add(stripe);
  }

  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fde047',
    emissiveIntensity: 1.1,
  });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headMat);
  hlL.position.set(-bodyW * 0.34, 0.62, bodyL / 2 + 0.02);
  const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headMat);
  hlR.position.set(bodyW * 0.34, 0.62, bodyL / 2 + 0.02);
  group.add(hlL, hlR);

  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.9,
  });
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.08), tailMat);
  tlL.position.set(-bodyW * 0.34, 0.64, -bodyL / 2 - 0.02);
  const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.08), tailMat);
  tlR.position.set(bodyW * 0.34, 0.64, -bodyL / 2 - 0.02);
  group.add(tlL, tlR);

  const wheelRadius = isSuv ? 0.44 : 0.37;
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [
    [-bodyW / 2 + 0.02, bodyL * 0.31],
    [bodyW / 2 - 0.02, bodyL * 0.31],
    [-bodyW / 2 + 0.02, -bodyL * 0.31],
    [bodyW / 2 - 0.02, -bodyL * 0.31],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wheelRadius, wz);
    w.castShadow = true;
    group.add(w);
    wheels.push(w);
  }

  const labelSprite = createNameplateSprite(label, '#0ea5e9');
  labelSprite.position.set(0, isVan ? 2.25 : 2.15, 0);
  group.add(labelSprite);

  return { group, wheels, headlights: [hlL, hlR], labelSprite };
}

export interface TrafficLightRig {
  group: THREE.Group;
  redLens: THREE.MeshStandardMaterial;
  yellowLens: THREE.MeshStandardMaterial;
  greenLens: THREE.MeshStandardMaterial;
}

export function createTrafficLight(x: number, z: number, rotY: number): TrafficLightRig {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const steelMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.35, metalness: 0.85 });

  // Vertical steel mast pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 10), steelMat);
  pole.position.y = 3.1;
  pole.castShadow = true;
  group.add(pole);

  // Horizontal cantilever arm extending 4.2m over the roadway
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 8), steelMat);
  arm.rotation.z = -Math.PI / 2;
  arm.position.set(2.2, 5.8, 0);
  group.add(arm);

  // Signal housing box
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 1.25, 0.38),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.7 })
  );
  housing.position.set(3.6, 5.2, 0);
  housing.castShadow = true;
  group.add(housing);

  // 3 Lenses with hoods
  const redLens = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const yellowLens = new THREE.MeshStandardMaterial({
    color: '#451a03',
    emissive: '#000000',
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });
  const greenLens = new THREE.MeshStandardMaterial({
    color: '#064e3b',
    emissive: '#000000',
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });

  const lensGeo = new THREE.SphereGeometry(0.12, 10, 8);
  const redMesh = new THREE.Mesh(lensGeo, redLens);
  redMesh.position.set(3.6, 5.55, 0.16);
  const yellowMesh = new THREE.Mesh(lensGeo, yellowLens);
  yellowMesh.position.set(3.6, 5.2, 0.16);
  const greenMesh = new THREE.Mesh(lensGeo, greenLens);
  greenMesh.position.set(3.6, 4.85, 0.16);
  group.add(redMesh, yellowMesh, greenMesh);

  // Lens sun hoods
  const hoodMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5 });
  for (const ly of [5.55, 5.2, 4.85]) {
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.14, 8, 1, true, -Math.PI / 2, Math.PI),
      hoodMat
    );
    hood.rotation.x = Math.PI / 2;
    hood.position.set(3.6, ly + 0.06, 0.18);
    group.add(hood);
  }

  return { group, redLens, yellowLens, greenLens };
}

export interface RoundaboutBuildOptions {
  islandRadius: number;
  roadOuterRadius: number;
  curbOuterRadius: number;
  monument: 'fountain' | 'obelisk' | 'garden';
}

export function createRoundabout(
  x: number,
  z: number,
  radiusOrOpts: number | RoundaboutBuildOptions,
  textures: ProceduralTextures,
  monumentArg: 'fountain' | 'obelisk' | 'garden' = 'fountain'
): THREE.Group {
  const opts: RoundaboutBuildOptions =
    typeof radiusOrOpts === 'number'
      ? {
          islandRadius: Math.max(4.6, radiusOrOpts - 1.5),
          roadOuterRadius: radiusOrOpts + 4.4,
          curbOuterRadius: radiusOrOpts + 5.5,
          monument: monumentArg,
        }
      : radiusOrOpts;

  const { islandRadius, roadOuterRadius, curbOuterRadius, monument } = opts;
  const grad = textures.comicGradient;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // 1. Approach Road Flared Asphalt Aprons (y = 0.03, non-overlapping circular arc join)
  const flareMat = new THREE.MeshStandardMaterial({
    map: textures.plainAsphalt,
    roughness: 0.34,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const armAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const armEnd = roadOuterRadius + 4.4;
  const flareAlpha = ROUNDABOUT_FLARE_ALPHA;
  const armFlareShape = new THREE.Shape();
  armFlareShape.absarc(0, 0, roadOuterRadius, flareAlpha, -flareAlpha, true);
  armFlareShape.lineTo(armEnd, -4.5);
  armFlareShape.lineTo(armEnd, 4.5);
  armFlareShape.closePath();
  const armFlareGeo = new THREE.ShapeGeometry(armFlareShape, 12);
  armFlareGeo.rotateX(-Math.PI / 2);
  const flareUv = armFlareGeo.attributes.uv;
  if (flareUv) {
    for (let i = 0; i < flareUv.count; i++) {
      flareUv.setXY(i, flareUv.getX(i) * 0.08, flareUv.getY(i) * 0.08);
    }
    flareUv.needsUpdate = true;
  }

  for (const ang of armAngles) {
    const flare = new THREE.Mesh(armFlareGeo, flareMat);
    flare.rotation.y = ang;
    flare.position.y = 0.03;
    flare.receiveShadow = true;
    group.add(flare);
  }

  // 2. Circular Roundabout Asphalt Ring with baked CCW markings, edge lines & shark-teeth yield guides
  const rbRoadMat = new THREE.MeshStandardMaterial({
    map: textures.roundaboutAsphalt,
    roughness: 0.34,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadDisk = new THREE.Mesh(new THREE.CircleGeometry(roadOuterRadius, 64), rbRoadMat);
  roadDisk.rotation.x = -Math.PI / 2;
  roadDisk.position.y = 0.032;
  roadDisk.receiveShadow = true;
  group.add(roadDisk);

  // 3. Curved Outer Sidewalk Corners & Raised Granite Curbs (4 diagonal quadrants aligned to flareAlpha)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.85,
    metalness: 0.05,
  });
  const outerCurbMat = new THREE.MeshToonMaterial({ color: '#64748b', gradientMap: grad });
  const quadSpan = Math.PI / 2 - flareAlpha * 2;
  for (let q = 0; q < 4; q++) {
    const startA = q * (Math.PI / 2) + flareAlpha;
    const cornerSidewalk = new THREE.Mesh(
      new THREE.RingGeometry(roadOuterRadius, curbOuterRadius + 0.55, 18, 1, startA, quadSpan),
      sidewalkMat
    );
    cornerSidewalk.rotation.x = -Math.PI / 2;
    cornerSidewalk.position.y = 0.055;
    cornerSidewalk.receiveShadow = true;
    group.add(cornerSidewalk);

    // Raised curved outer curb lip separating roadway from corner sidewalk
    const curbArc = new THREE.Mesh(
      new THREE.TorusGeometry(roadOuterRadius + 0.16, 0.16, 6, 18, quadSpan),
      outerCurbMat
    );
    curbArc.rotation.x = -Math.PI / 2;
    curbArc.rotation.z = startA;
    curbArc.position.y = 0.10;
    curbArc.receiveShadow = true;
    group.add(curbArc);
  }

  // 4. Four Raised Approach Splitter Islands (Fahrbahnteiler) + Crosswalks + Roundabout Signs
  const splitterMat = new THREE.MeshToonMaterial({ color: '#cbd5e1', gradientMap: grad });
  const bollardPoleMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.25 });
  const bollardCapMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const cwMat = new THREE.MeshStandardMaterial({
    map: textures.crosswalk,
    transparent: true,
    roughness: 0.5,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const postMetalMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.82 });
  const rbSignMat = new THREE.MeshStandardMaterial({
    map: textures.roundaboutSign,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });
  const yieldSignMat = new THREE.MeshStandardMaterial({
    map: textures.yieldSign,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });

  const splitterCenterDist = roadOuterRadius + 2.1;
  const splitterLen = 3.05;
  for (const ang of armAngles) {
    const armGroup = new THREE.Group();
    armGroup.rotation.y = ang;

    // Raised concrete splitter island centered at x = splitterCenterDist along +X local arm
    const islandBody = new THREE.Mesh(
      new THREE.BoxGeometry(splitterLen, 0.18, 0.78),
      splitterMat
    );
    islandBody.position.set(splitterCenterDist, 0.09, 0);
    islandBody.castShadow = true;
    islandBody.receiveShadow = true;
    addInkOutline(islandBody, 25);
    armGroup.add(islandBody);

    // Rounded nose caps at both ends of splitter island
    for (const endX of [splitterCenterDist - splitterLen / 2, splitterCenterDist + splitterLen / 2]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.42, 0.18, 12), splitterMat);
      cap.position.set(endX, 0.09, 0);
      cap.receiveShadow = true;
      armGroup.add(cap);
    }

    // Illuminated yellow warning bollard facing approaching traffic
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.82, 10), bollardPoleMat);
    bollard.position.set(splitterCenterDist + 0.9, 0.56, 0);
    bollard.castShadow = true;
    addInkOutline(bollard, 24);
    const bollardTip = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.18, 10), bollardCapMat);
    bollardTip.position.set(splitterCenterDist + 0.9, 0.88, 0);
    armGroup.add(bollard, bollardTip);

    // Split pedestrian zebra crosswalks flanking the splitter island
    for (const laneZ of [-2.55, 2.55]) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.6), cwMat);
      cw.rotation.x = -Math.PI / 2;
      cw.position.set(splitterCenterDist, 0.048, laneZ);
      armGroup.add(cw);
    }

    // Roundabout + Yield signpost on the right-hand incoming sidewalk corner
    // In local arm coords (+X is outward along arm): traffic arriving toward center enters along -X
    // so right-hand sidewalk for incoming traffic is at z = -5.25 (after rotating by ang)
    const signX = roadOuterRadius + 1.55;
    const signZ = -5.45;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.95, 8), postMetalMat);
    post.position.set(signX, 1.47, signZ);
    post.castShadow = true;
    armGroup.add(post);

    // Both signs face outward (+X) so approaching drivers see them clearly
    const topSign = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), rbSignMat);
    topSign.rotation.y = Math.PI / 2;
    topSign.position.set(signX + 0.06, 2.75, signZ);
    const lowSign = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), yieldSignMat);
    lowSign.rotation.y = Math.PI / 2;
    lowSign.position.set(signX + 0.06, 2.02, signZ);
    armGroup.add(topSign, lowSign);

    group.add(armGroup);
  }

  // 5. Elevated, Non-Drivable Central Island (0 .. islandRadius)
  const islandCurbMat = new THREE.MeshToonMaterial({ color: '#e2e8f0', gradientMap: grad });
  const curbWall = new THREE.Mesh(
    new THREE.CylinderGeometry(islandRadius, islandRadius + 0.22, 0.44, 48),
    islandCurbMat
  );
  curbWall.position.y = 0.22;
  curbWall.castShadow = true;
  curbWall.receiveShadow = true;
  addInkOutline(curbWall, 26);
  group.add(curbWall);

  const curbTopRing = new THREE.Mesh(
    new THREE.TorusGeometry(islandRadius - 0.08, 0.16, 8, 48),
    new THREE.MeshToonMaterial({ color: '#cbd5e1', gradientMap: grad })
  );
  curbTopRing.rotation.x = Math.PI / 2;
  curbTopRing.position.y = 0.44;
  curbTopRing.receiveShadow = true;
  group.add(curbTopRing);

  const innerCobble = new THREE.Mesh(
    new THREE.RingGeometry(islandRadius * 0.72, islandRadius - 0.06, 40),
    new THREE.MeshToonMaterial({
      map: textures.cobblestone,
      gradientMap: grad,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  innerCobble.rotation.x = -Math.PI / 2;
  innerCobble.position.y = 0.445;
  innerCobble.receiveShadow = true;
  group.add(innerCobble);

  const innerGrassR = islandRadius * 0.74;
  const lawnBase = new THREE.Mesh(
    new THREE.CylinderGeometry(innerGrassR - 0.12, innerGrassR, 0.14, 36),
    new THREE.MeshToonMaterial({ map: textures.grass, gradientMap: grad })
  );
  lawnBase.position.y = 0.49;
  lawnBase.receiveShadow = true;
  group.add(lawnBase);

  // 4 Reflective Directional Chevron Panels on island perimeter facing incoming traffic
  const chevronMat = new THREE.MeshStandardMaterial({
    map: textures.chevronBoard,
    roughness: 0.35,
    metalness: 0.15,
  });
  for (const ang of armAngles) {
    const chGroup = new THREE.Group();
    chGroup.rotation.y = ang;
    const chPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.85, 6), postMetalMat);
    chPost.position.set(islandRadius - 0.38, 0.72, 0);
    const chBoard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 1.08), chevronMat);
    chBoard.position.set(islandRadius - 0.34, 0.96, 0);
    chBoard.castShadow = true;
    addInkOutline(chBoard, 24);
    chGroup.add(chPost, chBoard);
    group.add(chGroup);
  }

  // Ornamental Perimeter Shrubs & Flowers on all Roundabouts
  const shrubMatA = new THREE.MeshToonMaterial({ color: '#16a34a', gradientMap: grad });
  const shrubMatB = new THREE.MeshToonMaterial({ color: '#22c55e', gradientMap: grad });
  const flowerColors = ['#ec4899', '#facc15', '#f97316', '#f43f5e'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const sr = innerGrassR * 0.78;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), i % 2 === 0 ? shrubMatA : shrubMatB);
    bush.position.set(Math.cos(a) * sr, 0.72, Math.sin(a) * sr);
    bush.scale.set(1.1, 0.78, 1.1);
    bush.castShadow = true;
    group.add(bush);

    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 6, 5),
      new THREE.MeshToonMaterial({ color: flowerColors[i % flowerColors.length], gradientMap: grad })
    );
    bloom.position.set(Math.cos(a + 0.19) * (sr * 0.92), 0.64, Math.sin(a + 0.19) * (sr * 0.92));
    group.add(bloom);
  }

  // 6. Central Island Monument (mounted cleanly on y = 0.54 lawn surface)
  if (monument === 'fountain') {
    const stoneMat = new THREE.MeshToonMaterial({ color: '#f1f5f9', gradientMap: grad });
    const poolRing = new THREE.Mesh(new THREE.TorusGeometry(innerGrassR * 0.5, 0.24, 8, 26), stoneMat);
    poolRing.rotation.x = Math.PI / 2;
    poolRing.position.y = 0.68;
    poolRing.castShadow = true;
    group.add(poolRing);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(innerGrassR * 0.5, 24),
      new THREE.MeshToonMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.38,
        gradientMap: grad,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.72;
    group.add(water);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.7, 10), stoneMat);
    stem.position.y = 1.32;
    stem.castShadow = true;
    const basin2 = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.42, 0.42, 12), stoneMat);
    basin2.position.y = 2.02;
    basin2.castShadow = true;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), stoneMat);
    finial.position.y = 2.38;
    addInkOutline(stem, 28);
    addInkOutline(basin2, 28);
    group.add(stem, basin2, finial);
  } else if (monument === 'obelisk') {
    const goldMat = new THREE.MeshToonMaterial({ color: '#f59e0b', gradientMap: grad });
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.75, 2.6),
      new THREE.MeshToonMaterial({ color: '#334155', gradientMap: grad })
    );
    plinth.position.y = 0.88;
    plinth.castShadow = true;
    const obelisk = new THREE.Mesh(new THREE.ConeGeometry(0.95, 7.0, 4), goldMat);
    obelisk.rotation.y = Math.PI / 4;
    obelisk.position.y = 4.65;
    obelisk.castShadow = true;
    addInkOutline(plinth, 24);
    addInkOutline(obelisk, 24);
    group.add(plinth, obelisk);
  } else {
    const flowerBed = new THREE.Mesh(
      new THREE.TorusGeometry(innerGrassR * 0.56, 0.2, 6, 22),
      new THREE.MeshToonMaterial({ color: '#ec4899', gradientMap: grad })
    );
    flowerBed.rotation.x = Math.PI / 2;
    flowerBed.position.y = 0.64;
    group.add(flowerBed);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 3.4, 8),
      new THREE.MeshToonMaterial({ color: '#92400e', gradientMap: grad })
    );
    trunk.position.y = 1.9;
    trunk.castShadow = true;
    const foliage = new THREE.Mesh(
      new THREE.SphereGeometry(1.9, 12, 9),
      new THREE.MeshToonMaterial({ color: '#22c55e', gradientMap: grad })
    );
    foliage.position.y = 4.05;
    foliage.castShadow = true;
    addInkOutline(trunk, 30);
    addInkOutline(foliage, 38);
    group.add(trunk, foliage);
  }

  mergeStaticGroupByMaterial(group);

  return group;
}

export function createBusStop(x: number, z: number, rotY: number): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const frameMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });

  for (const [px, pz] of [
    [-1.8, -0.6],
    [1.8, -0.6],
    [-1.8, 0.6],
    [1.8, 0.6],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8), frameMat);
    post.position.set(px, 1.35, pz);
    group.add(post);
  }

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(3.95, 0.16, 1.65),
    new THREE.MeshToonMaterial({ color: '#0284c7', gradientMap: grad })
  );
  roof.position.set(0, 2.72, 0);
  roof.castShadow = true;
  addInkOutline(roof, 24);
  group.add(roof);

  const glassMat = new THREE.MeshToonMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.45,
    gradientMap: grad,
  });
  const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), glassMat);
  backGlass.position.set(0, 1.45, -0.58);
  group.add(backGlass);

  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.1, 0.44),
    new THREE.MeshToonMaterial({ color: '#d97706', gradientMap: grad })
  );
  bench.position.set(0, 0.48, -0.2);
  bench.castShadow = true;
  addInkOutline(bench, 26);
  group.add(bench);

  const mapMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.65, 0.95),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  mapMesh.position.set(1.4, 1.45, -0.55);
  group.add(mapMesh);

  mergeStaticGroupByMaterial(group);

  return group;
}

export function createFireHydrant(x: number, z: number): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const redMat = new THREE.MeshToonMaterial({ color: '#ef4444', gradientMap: grad });
  const capMat = new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap: grad });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.78, 10), redMat);
  body.position.y = 0.39;
  addInkOutline(body, 28);
  group.add(body);

  const bonnet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), redMat);
  bonnet.position.y = 0.78;
  group.add(bonnet);

  const nozzle1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), capMat);
  nozzle1.rotation.z = Math.PI / 2;
  nozzle1.position.set(0.2, 0.52, 0);
  const nozzle2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), capMat);
  nozzle2.rotation.z = -Math.PI / 2;
  nozzle2.position.set(-0.2, 0.52, 0);
  group.add(nozzle1, nozzle2);

  return group;
}

export function createPowerBox(x: number, z: number, rotY: number): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 1.25, 0.45),
    new THREE.MeshToonMaterial({ color: '#94a3b8', gradientMap: grad })
  );
  box.position.y = 0.625;
  box.castShadow = true;
  addInkOutline(box, 24);
  group.add(box);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.14, 0.55),
    new THREE.MeshToonMaterial({ color: '#334155', gradientMap: grad })
  );
  plinth.position.y = 0.07;
  group.add(plinth);

  return group;
}

export function createTrafficSign(
  x: number,
  z: number,
  rotY: number,
  type: 'stop' | 'speed50',
  textures: ProceduralTextures
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const poleMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.85 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.7, 8), poleMat);
  pole.position.y = 1.35;
  group.add(pole);

  // Sign face from trafficSigns texture atlas
  const signTex = textures.trafficSigns.clone();
  signTex.needsUpdate = true;
  if (type === 'stop') {
    signTex.offset.set(0, 0);
    signTex.repeat.set(0.5, 1.0);
  } else {
    signTex.offset.set(0.5, 0);
    signTex.repeat.set(0.5, 1.0);
  }

  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, side: THREE.DoubleSide })
  );
  signMesh.position.set(0, 2.45, 0.04);
  group.add(signMesh);

  return group;
}

export function createManhole(x: number, z: number, textures: ProceduralTextures): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4),
    new THREE.MeshStandardMaterial({
      map: textures.manholeCover,
      transparent: true,
      roughness: 0.6,
      metalness: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.044, z);
  mesh.receiveShadow = true;
  return mesh;
}

export function createCityPark(
  x: number,
  z: number,
  w: number,
  d: number,
  textures: ProceduralTextures,
  waterMat: THREE.Material
): THREE.Group {
  const grad = textures.comicGradient;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const turf = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshToonMaterial({ map: textures.grass, gradientMap: grad })
  );
  turf.rotation.x = -Math.PI / 2;
  turf.position.y = 0.035;
  turf.receiveShadow = true;
  group.add(turf);

  const pathMat = new THREE.MeshToonMaterial({
    map: textures.parkPath,
    gradientMap: grad,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const pathMesh = new THREE.Mesh(new THREE.RingGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.38, 32), pathMat);
  pathMesh.rotation.x = -Math.PI / 2;
  pathMesh.position.y = 0.042;
  pathMesh.receiveShadow = true;
  group.add(pathMesh);

  const pondR = Math.min(w, d) * 0.22;
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(pondR, 24), waterMat);
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.y = 0.045;
  group.add(pondWater);

  const stoneRim = new THREE.Mesh(
    new THREE.TorusGeometry(pondR, 0.24, 6, 24),
    new THREE.MeshToonMaterial({ color: '#cbd5e1', gradientMap: grad })
  );
  stoneRim.rotation.x = Math.PI / 2;
  stoneRim.position.y = 0.08;
  group.add(stoneRim);

  for (let a = 0; a < Math.PI * 2; a += Math.PI / 2) {
    const dist = Math.min(w, d) * 0.33;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;
    const bench = createStreetBench(bx, bz, a + Math.PI / 2);
    group.add(bench);
  }

  return group;
}

export function createDiverseTrees(
  items: { x: number; z: number; type: 'oak' | 'birch' | 'palm' }[]
): THREE.Group {
  const grad = getComicGrad();
  const group = new THREE.Group();

  const oakTrunkMat = new THREE.MeshToonMaterial({ color: '#78350f', gradientMap: grad });
  const oakCanopyMat = new THREE.MeshToonMaterial({ color: '#22c55e', gradientMap: grad });
  const oakCanopyAltMat = new THREE.MeshToonMaterial({ color: '#16a34a', gradientMap: grad });

  const birchTrunkMat = new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap: grad });
  const birchCanopyMat = new THREE.MeshToonMaterial({ color: '#84cc16', gradientMap: grad });

  const palmTrunkMat = new THREE.MeshToonMaterial({ color: '#b45309', gradientMap: grad });
  const palmLeafMat = new THREE.MeshToonMaterial({ color: '#10b981', gradientMap: grad });

  for (const item of items) {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(item.x, 0, item.z);

    if (item.type === 'oak') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 3.2, 8), oakTrunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      addInkOutline(trunk, 32);
      treeGroup.add(trunk);

      const b1 = new THREE.Mesh(new THREE.SphereGeometry(2.15, 8, 7), oakCanopyMat);
      b1.position.set(0, 3.8, 0);
      b1.castShadow = true;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.65, 8, 7), oakCanopyAltMat);
      b2.position.set(-0.85, 4.4, 0.6);
      b2.castShadow = true;
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(1.75, 8, 7), oakCanopyMat);
      b3.position.set(0.75, 4.2, -0.6);
      b3.castShadow = true;
      addInkOutline(b1, 36);
      addInkOutline(b2, 36);
      addInkOutline(b3, 36);
      treeGroup.add(b1, b2, b3);
    } else if (item.type === 'birch') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.8, 8), birchTrunkMat);
      trunk.position.y = 2.4;
      trunk.castShadow = true;
      addInkOutline(trunk, 32);
      treeGroup.add(trunk);

      const foliage = new THREE.Mesh(new THREE.ConeGeometry(1.95, 4.3, 8), birchCanopyMat);
      foliage.position.y = 5.25;
      foliage.castShadow = true;
      addInkOutline(foliage, 30);
      treeGroup.add(foliage);
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 6.2, 8), palmTrunkMat);
      trunk.position.y = 3.1;
      trunk.rotation.z = 0.08;
      trunk.castShadow = true;
      addInkOutline(trunk, 32);
      treeGroup.add(trunk);

      for (let f = 0; f < 6; f++) {
        const frondAngle = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 2.7), palmLeafMat);
        frond.rotation.y = frondAngle;
        frond.rotation.x = 0.45;
        frond.position.set(Math.sin(frondAngle) * 1.15, 6.0, Math.cos(frondAngle) * 1.15);
        frond.castShadow = true;
        addInkOutline(frond, 28);
        treeGroup.add(frond);
      }
    }

    group.add(treeGroup);
  }

  mergeStaticGroupByMaterial(group);

  return group;
}

// =========================================================================
// Living-World Comic Props & Animated Rigs
// =========================================================================

export interface TrafficCarRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

export function createTrafficCarRig(
  paintColor: string,
  model: 'sedan' | 'hatch' | 'van',
  contactShadowTex: THREE.Texture,
  comicGradient?: THREE.DataTexture
): TrafficCarRig {
  const grad = comicGradient ?? getComicGrad();
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, model === 'van' ? 5.2 : 4.6),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.044;
  group.add(shadow);

  const paintMat = new THREE.MeshToonMaterial({ color: paintColor, gradientMap: grad });
  const glassMat = new THREE.MeshToonMaterial({ color: '#bae6fd', gradientMap: grad });
  const tireMat = new THREE.MeshToonMaterial({ color: '#18181b', gradientMap: grad });
  const bumperMat = new THREE.MeshToonMaterial({ color: '#e2e8f0', gradientMap: grad });

  const isVan = model === 'van';
  const isHatch = model === 'hatch';
  const bodyW = isVan ? 2.1 : 1.92;
  const bodyH = isVan ? 1.18 : 0.6;
  const bodyL = isVan ? 4.6 : isHatch ? 3.65 : 4.15;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyL), paintMat);
  hull.position.y = 0.34 + bodyH / 2;
  hull.castShadow = true;
  hull.receiveShadow = true;
  addInkOutline(hull, 24);
  group.add(hull);

  if (isVan) {
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.22, 0.5, 0.45), glassMat);
    windshield.position.set(0, 1.24, bodyL / 2 - 0.35);
    addInkOutline(windshield, 26);
    group.add(windshield);
  } else {
    const cabL = isHatch ? 2.2 : 2.05;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.24, 0.56, cabL), paintMat);
    cab.position.set(0, 0.34 + bodyH + 0.25, isHatch ? -0.35 : -0.1);
    cab.castShadow = true;
    addInkOutline(cab, 24);
    group.add(cab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.18, 0.4, cabL - 0.18), glassMat);
    glass.position.copy(cab.position);
    group.add(glass);
  }

  const fb = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.08, 0.18, 0.18), bumperMat);
  fb.position.set(0, 0.38, bodyL / 2 + 0.04);
  const rb = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.08, 0.18, 0.18), bumperMat);
  rb.position.set(0, 0.38, -bodyL / 2 - 0.04);
  group.add(fb, rb);

  const headMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  for (const sx of [-bodyW * 0.34, bodyW * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.06), headMat);
    hl.position.set(sx, 0.62, bodyL / 2 + 0.03);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), tailMat);
    tl.position.set(sx, 0.62, -bodyL / 2 - 0.03);
    group.add(hl, tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [
    [-bodyW / 2 + 0.02, bodyL * 0.3],
    [bodyW / 2 - 0.02, bodyL * 0.3],
    [-bodyW / 2 + 0.02, -bodyL * 0.3],
    [bodyW / 2 - 0.02, -bodyL * 0.3],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.35, wz);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels };
}

export function createFloatingCloud(
  scale = 1,
  comicGradient?: THREE.DataTexture
): THREE.Group {
  const grad = comicGradient ?? getComicGrad();
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshToonMaterial({
    color: '#ffffff',
    gradientMap: grad,
  });

  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 4.2],
    [-3.6, -0.5, 0.5, 3.0],
    [3.8, -0.4, -0.3, 3.2],
    [-1.4, 1.8, -0.6, 2.8],
    [1.6, 1.5, 0.7, 2.6],
  ];
  for (const [px, py, pz, r] of puffs) {
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
    sphere.position.set(px, py, pz);
    sphere.scale.set(1.15, 0.78, 0.95);
    group.add(sphere);
  }
  group.scale.setScalar(scale);
  return group;
}

export interface SeagullRig {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
}

export function createSeagullRig(): SeagullRig {
  const group = new THREE.Group();
  const wingMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', side: THREE.DoubleSide });
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.75, 5),
    new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
  );
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const wingGeoL = new THREE.BoxGeometry(0.95, 0.05, 0.34);
  wingGeoL.translate(-0.48, 0, 0);
  const leftWing = new THREE.Mesh(wingGeoL, wingMat);
  leftWing.position.set(-0.06, 0.04, 0);

  const wingGeoR = new THREE.BoxGeometry(0.95, 0.05, 0.34);
  wingGeoR.translate(0.48, 0, 0);
  const rightWing = new THREE.Mesh(wingGeoR, wingMat);
  rightWing.position.set(0.06, 0.04, 0);

  group.add(leftWing, rightWing);
  return { group, leftWing, rightWing };
}

export function createHarborBoat(
  hullColor = '#ef4444',
  comicGradient?: THREE.DataTexture
): THREE.Group {
  const grad = comicGradient ?? getComicGrad();
  const group = new THREE.Group();

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.4, 8.6),
    new THREE.MeshToonMaterial({ color: hullColor, gradientMap: grad })
  );
  hull.position.y = 0.7;
  hull.castShadow = true;
  addInkOutline(hull, 24);
  group.add(hull);

  const bow = new THREE.Mesh(
    new THREE.ConeGeometry(2.4, 3.2, 4),
    new THREE.MeshToonMaterial({ color: hullColor, gradientMap: grad })
  );
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.42);
  bow.position.set(0, 0.7, 5.8);
  addInkOutline(bow, 24);
  group.add(bow);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 0.16, 8.2),
    new THREE.MeshToonMaterial({ color: '#fef3c7', gradientMap: grad })
  );
  deck.position.y = 1.45;
  group.add(deck);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.9, 3.4),
    new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: grad })
  );
  cabin.position.set(0, 2.45, -0.8);
  cabin.castShadow = true;
  addInkOutline(cabin, 22);
  group.add(cabin);

  const cabinGlass = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 0.7, 2.6),
    new THREE.MeshToonMaterial({ color: '#38bdf8', gradientMap: grad })
  );
  cabinGlass.position.set(0, 2.75, -0.7);
  group.add(cabinGlass);

  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.42, 1.4, 8),
    new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad })
  );
  funnel.position.set(0, 3.9, -1.6);
  addInkOutline(funnel, 28);
  group.add(funnel);

  return group;
}

export function createMarketStall(
  x: number,
  z: number,
  rotY: number,
  colorA: string,
  colorB: string,
  comicGradient?: THREE.DataTexture
): THREE.Group {
  const grad = comicGradient ?? getComicGrad();
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const woodMat = new THREE.MeshToonMaterial({ color: '#d97706', gradientMap: grad });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 1.4), woodMat);
  counter.position.y = 0.525;
  counter.castShadow = true;
  addInkOutline(counter, 24);
  group.add(counter);

  const postMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });
  for (const [px, pz] of [
    [-1.55, -0.6],
    [1.55, -0.6],
    [-1.55, 0.6],
    [1.55, 0.6],
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.55, 0.1), postMat);
    post.position.set(px, 1.275, pz);
    group.add(post);
  }

  // Striped market canopy
  const matA = new THREE.MeshToonMaterial({ color: colorA, gradientMap: grad });
  const matB = new THREE.MeshToonMaterial({ color: colorB, gradientMap: grad });
  const stripes = 6;
  const sw = 3.8 / stripes;
  for (let i = 0; i < stripes; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.16, 2.15), i % 2 === 0 ? matA : matB);
    seg.position.set(-1.9 + (i + 0.5) * sw, 2.65, 0.08);
    seg.rotation.x = 0.16;
    seg.castShadow = true;
    addInkOutline(seg, 26);
    group.add(seg);
  }

  // Colorful fruit/crate displays on top of counter
  const crateColors = ['#ef4444', '#facc15', '#22c55e', '#f97316'];
  for (let c = 0; c < 4; c++) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.28, 0.62),
      new THREE.MeshToonMaterial({ color: crateColors[c], gradientMap: grad })
    );
    crate.position.set(-1.1 + c * 0.74, 1.18, 0);
    addInkOutline(crate, 26);
    group.add(crate);
  }

  mergeStaticGroupByMaterial(group);

  return group;
}

export interface FountainJetRig {
  group: THREE.Group;
  jets: THREE.Mesh[];
  ring: THREE.Mesh;
}

export function createFountainJet(x: number, z: number): FountainJetRig {
  const group = new THREE.Group();
  group.position.set(x, 2.38, z);

  const jetMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.78,
  });

  const jets: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const drop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.4, 6), jetMat);
    drop.position.set(Math.cos(ang) * 0.4, 0.5, Math.sin(ang) * 0.4);
    drop.rotation.z = -Math.cos(ang) * 0.35;
    drop.rotation.x = Math.sin(ang) * 0.35;
    group.add(drop);
    jets.push(drop);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 1.1, 20),
    new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -1.6;
  group.add(ring);

  return { group, jets, ring };
}



