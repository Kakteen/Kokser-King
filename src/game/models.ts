import * as THREE from 'three';
import { CityBuilding } from './cityLayout';
import { PROPERTIES } from './gameData';
import { ProceduralTextures, createSignTexture } from './materials';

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
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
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
  markerRing.position.y = 0.03;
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
      polygonOffsetFactor: -1,
    });
    visionCone = new THREE.Mesh(coneGeo, coneMat);
    visionCone.rotation.x = -Math.PI / 2;
    visionCone.position.y = 0.045;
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
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const darkMetal = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.18,
    metalness: 0.68,
    clearcoat: 0.9,
  });
  const whitePaint = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.18,
    metalness: 0.28,
    clearcoat: 0.92,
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
    polygonOffsetFactor: -1,
  });
  const visionCone = new THREE.Mesh(coneGeo, coneMat);
  visionCone.rotation.x = -Math.PI / 2;
  visionCone.position.set(0, 0.05, 1.5);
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
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: 0.18,
    metalness: 0.55,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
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
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: '#111115',
    roughness: 0.16,
    metalness: 0.75,
    clearcoat: 0.95,
  });
  const crimsonMat = new THREE.MeshPhysicalMaterial({
    color: '#991b1b',
    roughness: 0.2,
    metalness: 0.45,
    clearcoat: 0.9,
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
): { group: THREE.Group; neonMeshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  const neonMeshes: THREE.Mesh[] = [];

  // 1. Stone/concrete foundation plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(b.w + 0.55, 0.55, b.d + 0.55),
    new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.88, metalness: 0.05 })
  );
  plinth.position.y = 0.275;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main textured facade
  let mainMat: THREE.MeshStandardMaterial;
  if (b.style === 'glass') {
    mainMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      map: textures.glassFacade,
      emissive: '#ffffff',
      emissiveMap: textures.glassEmissive,
      emissiveIntensity: 0.42,
      roughness: 0.16,
      metalness: 0.72,
    });
  } else if (b.style === 'brick') {
    mainMat = new THREE.MeshStandardMaterial({
      color: '#e7e5e4',
      map: textures.brick,
      roughness: 0.85,
      metalness: 0.04,
    });
  } else if (b.style === 'warehouse') {
    mainMat = new THREE.MeshStandardMaterial({
      color: b.color,
      map: textures.corrugated,
      roughness: 0.55,
      metalness: 0.45,
    });
  } else if (b.style === 'cartel') {
    mainMat = new THREE.MeshStandardMaterial({
      color: b.color,
      map: textures.concrete,
      roughness: 0.42,
      metalness: 0.28,
    });
  } else {
    mainMat = new THREE.MeshStandardMaterial({
      color: b.color,
      map: textures.concrete,
      roughness: 0.82,
      metalness: 0.1,
    });
  }

  // 2. Distinctive Multi-Part Architectural Geometry per District & Archetype
  const isVorstadt = b.district === 'vorstadt';
  const isDowntown = b.district === 'downtown';
  const isFinancial = b.district === 'geschaeftsviertel' && b.style === 'glass';
  const isIndustrial = b.district === 'industrie' || b.style === 'warehouse' || b.style === 'industrial';
  const isLuxury = b.district === 'luxusviertel';
  const isCartel = b.style === 'cartel';

  if (isFinancial) {
    // A. Financial District Stepped Skyscraper (3-tier setback tower with rooftop spire)
    const tier1H = b.h * 0.38;
    const tier2H = b.h * 0.42;
    const tier3H = b.h * 0.20;

    // Podium Tier 1
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, tier1H, b.d), mainMat);
    tier1.position.y = 0.55 + tier1H / 2;
    tier1.castShadow = true;
    tier1.receiveShadow = true;
    group.add(tier1);
    neonMeshes.push(tier1);

    // Mid Tower Tier 2
    const tier2W = b.w * 0.82;
    const tier2D = b.d * 0.82;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(tier2W, tier2H, tier2D), mainMat);
    tier2.position.y = 0.55 + tier1H + tier2H / 2;
    tier2.castShadow = true;
    tier2.receiveShadow = true;
    group.add(tier2);
    neonMeshes.push(tier2);

    // Setback ledge 1
    const ledge1 = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.3, 0.3, b.d + 0.3),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.8 })
    );
    ledge1.position.y = 0.55 + tier1H;
    group.add(ledge1);

    // Crown Tier 3
    const tier3W = b.w * 0.62;
    const tier3D = b.d * 0.62;
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(tier3W, tier3H, tier3D), mainMat);
    tier3.position.y = 0.55 + tier1H + tier2H + tier3H / 2;
    tier3.castShadow = true;
    tier3.receiveShadow = true;
    group.add(tier3);
    neonMeshes.push(tier3);

    // Rooftop Spire / Antenna with Blinking Aviation Warning Light
    const spireMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.95 });
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.38, 9.5, 8), spireMat);
    spire.position.set(0, 0.55 + b.h + 4.75, 0);
    spire.castShadow = true;
    group.add(spire);

    const beaconLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 8, 8),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 2.2,
        roughness: 0.1,
      })
    );
    beaconLight.position.set(0, 0.55 + b.h + 9.5, 0);
    group.add(beaconLight);
    neonMeshes.push(beaconLight);

    // Ground Lobby Glass Canopy
    const lobbyCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.65, 0.35, 3.2),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.2, metalness: 0.7 })
    );
    lobbyCanopy.position.set(0, 3.8, b.d / 2 + 1.2);
    group.add(lobbyCanopy);
  } else if (isVorstadt) {
    // B. Suburban Residential House (Pitched Roof, Chimney, Front Porch & Garden)
    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    houseBody.position.y = 0.55 + b.h / 2;
    houseBody.castShadow = true;
    houseBody.receiveShadow = true;
    group.add(houseBody);

    // Pitched Gable / Hip Shingle Roof
    const roofH = Math.min(4.8, Math.max(3.0, b.h * 0.45));
    const roofMesh = new THREE.Mesh(
      new THREE.ConeGeometry(Math.hypot(b.w + 1.2, b.d + 1.2) * 0.52, roofH, 4),
      new THREE.MeshStandardMaterial({
        map: textures.roofTiles,
        roughness: 0.65,
        metalness: 0.15,
      })
    );
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.position.y = 0.55 + b.h + roofH / 2;
    roofMesh.castShadow = true;
    group.add(roofMesh);

    // Brick Chimney
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 2.6, 0.9),
      new THREE.MeshStandardMaterial({ color: '#78350f', map: textures.brick, roughness: 0.85 })
    );
    chimney.position.set(b.w * 0.28, 0.55 + b.h + roofH * 0.65, b.d * 0.22);
    chimney.castShadow = true;
    group.add(chimney);

    const chimneyCap = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.18, 1.15),
      new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.7 })
    );
    chimneyCap.position.set(b.w * 0.28, 0.55 + b.h + roofH * 0.65 + 1.35, b.d * 0.22);
    group.add(chimneyCap);

    // Attached Single-Car Garage / Carport
    const garageW = Math.min(5.2, b.w * 0.42);
    const garageH = 3.2;
    const garageD = Math.min(6.5, b.d * 0.7);
    const garage = new THREE.Mesh(
      new THREE.BoxGeometry(garageW, garageH, garageD),
      new THREE.MeshStandardMaterial({ color: '#44403c', map: textures.concrete, roughness: 0.85 })
    );
    garage.position.set(b.w / 2 + garageW / 2 - 0.2, garageH / 2, 0);
    garage.castShadow = true;
    group.add(garage);

    // Garage Door with horizontal panels
    const garageDoor = new THREE.Mesh(
      new THREE.PlaneGeometry(garageW * 0.82, 2.5),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', map: textures.corrugated, roughness: 0.4 })
    );
    garageDoor.position.set(b.w / 2 + garageW / 2 - 0.2, 1.35, garageD / 2 + 0.05);
    group.add(garageDoor);

    // Front Porch Canopy with 2 Wooden Posts
    const porchCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.24, 1.8),
      new THREE.MeshStandardMaterial({ map: textures.roofTiles, roughness: 0.6 })
    );
    porchCanopy.position.set(0, 3.1, b.d / 2 + 0.9);
    porchCanopy.castShadow = true;
    group.add(porchCanopy);

    const postMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), postMat);
    postL.position.set(-1.6, 1.4, b.d / 2 + 1.6);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), postMat);
    postR.position.set(1.6, 1.4, b.d / 2 + 1.6);
    group.add(postL, postR);

    // Front Yard Lawn Patch with Low White Fence
    const yardLawn = new THREE.Mesh(
      new THREE.PlaneGeometry(b.w, 3.2),
      new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
    );
    yardLawn.rotation.x = -Math.PI / 2;
    yardLawn.position.set(0, 0.04, b.d / 2 + 1.6);
    group.add(yardLawn);
  } else if (isLuxury) {
    // C. Luxusviertel Modernist Villa (Interlocking Volumes, Cantilevered Balconies, Pool)
    const mainVol = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.75, b.h, b.d * 0.75), mainMat);
    mainVol.position.set(-b.w * 0.1, 0.55 + b.h / 2, 0);
    mainVol.castShadow = true;
    mainVol.receiveShadow = true;
    group.add(mainVol);
    neonMeshes.push(mainVol);

    // Cantilevered upper floor cube
    const upperCube = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.65, b.h * 0.48, b.d * 0.65),
      new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.25, metalness: 0.6 })
    );
    upperCube.position.set(b.w * 0.15, 0.55 + b.h * 0.65, b.d * 0.12);
    upperCube.castShadow = true;
    group.add(upperCube);

    // Glass Balustrade
    const glassRail = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.66, 0.9, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.55,
        roughness: 0.05,
      })
    );
    glassRail.position.set(b.w * 0.15, 0.55 + b.h * 0.4 + 0.45, b.d * 0.12 + (b.d * 0.65) / 2 + 0.05);
    group.add(glassRail);

    // Turquoise Private Swimming Pool with Stone Deck
    const poolW = Math.min(8.0, b.w * 0.5);
    const poolD = Math.min(5.5, b.d * 0.4);
    const poolDeck = new THREE.Mesh(
      new THREE.BoxGeometry(poolW + 1.6, 0.18, poolD + 1.6),
      new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.5, metalness: 0.2 })
    );
    poolDeck.position.set(b.w * 0.25, 0.09, -b.d * 0.35);
    group.add(poolDeck);

    const poolWater = new THREE.Mesh(
      new THREE.PlaneGeometry(poolW, poolD),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        emissive: '#0891b2',
        emissiveIntensity: 0.4,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.set(b.w * 0.25, 0.185, -b.d * 0.35);
    group.add(poolWater);

    // Sun Lounger & Umbrella
    const loungerMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 1.8), loungerMat);
    lounger.position.set(b.w * 0.25 + poolW / 2 + 0.5, 0.2, -b.d * 0.35);
    group.add(lounger);
  } else if (isIndustrial) {
    // D. Industriegebiet Factory / Warehouse (Sawtooth Roof, Smokestack, Loading Bay)
    const warehouseBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    warehouseBody.position.y = 0.55 + b.h / 2;
    warehouseBody.castShadow = true;
    warehouseBody.receiveShadow = true;
    group.add(warehouseBody);

    // Sloped Industrial Roof Cap
    const shedRoof = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.6, 0.65, b.d + 0.6),
      new THREE.MeshStandardMaterial({ color: '#27272a', map: textures.corrugated, roughness: 0.5 })
    );
    shedRoof.position.y = 0.55 + b.h + 0.32;
    shedRoof.castShadow = true;
    group.add(shedRoof);

    // Tall Metal Exhaust Stack / Chimney
    const stackH = Math.min(14, b.h * 1.1);
    const smokestack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.75, stackH, 12),
      new THREE.MeshStandardMaterial({ color: '#52525b', roughness: 0.45, metalness: 0.75 })
    );
    smokestack.position.set(b.w * 0.36, 0.55 + stackH / 2, -b.d * 0.32);
    smokestack.castShadow = true;
    group.add(smokestack);

    // Raised Concrete Loading Dock with Hazard Striping
    const dockW = Math.min(7.5, b.w * 0.6);
    const dockH = 1.15;
    const dockD = 2.4;
    const loadingDock = new THREE.Mesh(
      new THREE.BoxGeometry(dockW, dockH, dockD),
      new THREE.MeshStandardMaterial({ color: '#3f3f46', map: textures.concrete, roughness: 0.85 })
    );
    loadingDock.position.set(0, dockH / 2, b.d / 2 + dockD / 2);
    loadingDock.receiveShadow = true;
    group.add(loadingDock);

    // Yellow / Black Hazard Chevron Trim on loading dock front
    const hazardTrim = new THREE.Mesh(
      new THREE.BoxGeometry(dockW + 0.05, 0.28, 0.1),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 })
    );
    hazardTrim.position.set(0, dockH - 0.14, b.d / 2 + dockD + 0.04);
    group.add(hazardTrim);

    // Industrial Roll-up Shutter Door
    const shutter = new THREE.Mesh(
      new THREE.PlaneGeometry(dockW * 0.75, 3.2),
      new THREE.MeshStandardMaterial({ color: '#71717a', map: textures.corrugated, roughness: 0.5 })
    );
    shutter.position.set(0, dockH + 1.6, b.d / 2 + 0.04);
    group.add(shutter);
  } else if (isCartel) {
    // E. Benzie Cartel Stronghold (Fortress Battlements, Watchtower, Crimson Banners)
    const fortressBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    fortressBody.position.y = 0.55 + b.h / 2;
    fortressBody.castShadow = true;
    fortressBody.receiveShadow = true;
    group.add(fortressBody);

    // Crenellated Battlement Parapet along roof perimeter
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.5, 0.9, b.d + 0.5),
      new THREE.MeshStandardMaterial({ color: '#18060a', roughness: 0.4, metalness: 0.6 })
    );
    parapet.position.y = 0.55 + b.h + 0.45;
    group.add(parapet);

    // Merlon teeth
    const merlonMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.35 });
    const merlonCountX = Math.max(3, Math.floor(b.w / 3.5));
    for (let i = 0; i < merlonCountX; i++) {
      const mx = -b.w / 2 + (i + 0.5) * (b.w / merlonCountX);
      const merlonF = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.75, 0.5), merlonMat);
      merlonF.position.set(mx, 0.55 + b.h + 1.1, b.d / 2);
      const merlonB = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.75, 0.5), merlonMat);
      merlonB.position.set(mx, 0.55 + b.h + 1.1, -b.d / 2);
      group.add(merlonF, merlonB);
    }

    // Corner Watchtower with Security Searchlight
    const towerW = Math.min(5.5, b.w * 0.32);
    const towerH = 4.8;
    const watchtower = new THREE.Mesh(
      new THREE.BoxGeometry(towerW, towerH, towerW),
      new THREE.MeshStandardMaterial({ color: '#18060a', roughness: 0.35, metalness: 0.65 })
    );
    watchtower.position.set(-b.w / 2 + towerW / 2, 0.55 + b.h + towerH / 2, b.d / 2 - towerW / 2);
    watchtower.castShadow = true;
    group.add(watchtower);

    // Gold Trim Lines
    const goldTrim = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.6, 0.24, b.d + 0.6),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.85 })
    );
    goldTrim.position.y = 0.55 + b.h - 0.1;
    group.add(goldTrim);

    if (b.isBenzieHq) {
      const crownTower = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.52, 4.2, b.d * 0.52),
        new THREE.MeshStandardMaterial({ color: '#18060a', roughness: 0.35, metalness: 0.45 })
      );
      crownTower.position.y = 0.55 + b.h + 2.4;
      crownTower.castShadow = true;
      group.add(crownTower);

      const hqBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(12.5, 3.8),
        new THREE.MeshStandardMaterial({
          map: textures.benzieCrest,
          emissive: '#ffffff',
          emissiveMap: textures.benzieCrest,
          emissiveIntensity: 0.85,
          roughness: 0.25,
        })
      );
      hqBanner.rotation.y = -Math.PI / 2;
      hqBanner.position.set(-b.w / 2 - 0.18, b.h - 2.2, 0);
      group.add(hqBanner);
      neonMeshes.push(hqBanner);
    }
  } else {
    // F. Downtown Historic Brick & Commercial Blocks (Cornices, Fire Escape, Rooftop Bulkhead)
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
    body.position.y = 0.55 + b.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    if (b.style === 'glass') {
      neonMeshes.push(body);
    }

    // Decorative Horizontal Cornice Ledges
    const corniceMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.4, metalness: 0.2 });
    for (const h of [0.55 + b.h * 0.35, 0.55 + b.h * 0.7, 0.55 + b.h]) {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.4, 0.28, b.d + 0.4), corniceMat);
      cornice.position.y = h;
      cornice.castShadow = true;
      group.add(cornice);
    }

    // Parapet roof rim
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.5, 0.48, b.d + 0.5),
      new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.55, metalness: 0.35 })
    );
    roof.position.y = 0.55 + b.h + 0.24;
    roof.castShadow = true;
    group.add(roof);

    // Fire Escape Stair Structure on Side
    const feMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.85 });
    for (let floor = 1; floor <= Math.floor(b.h / 4); floor++) {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 2.4), feMat);
      platform.position.set(b.w / 2 + 0.4, floor * 3.8, 0);
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.8, 0.6), feMat);
      ladder.position.set(b.w / 2 + 0.4, floor * 3.8 - 1.9, 0.9);
      group.add(platform, ladder);
    }

    // Rooftop HVAC / Mechanical box
    const hvac = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(4.0, b.w * 0.28), 1.25, Math.min(3.4, b.d * 0.28)),
      new THREE.MeshStandardMaterial({ color: '#52525b', roughness: 0.45, metalness: 0.65 })
    );
    hvac.position.set(b.w * 0.18, 0.55 + b.h + 0.85, -b.d * 0.12);
    hvac.castShadow = true;
    group.add(hvac);
  }

  // 5. Storefront / Cartel Entrance, Lit Interior, Awning & Custom Sign
  const propDef = b.propertyId ? PROPERTIES.find((p) => p.id === b.propertyId) : undefined;
  if (b.style === 'brick' || b.isOwnedProperty || b.style === 'cartel') {
    const facingX = propDef ? propDef.doorPos.x - b.x : 0;
    const facingZ = propDef ? propDef.doorPos.z - b.z : 1;
    let faceRot = 0; // +Z default
    let faceOffsetDist = b.d / 2 + 0.04;
    let faceSpan = b.w * 0.72;
    if (b.frontDir) {
      if (b.frontDir === 'e') {
        faceRot = Math.PI / 2;
        faceOffsetDist = b.w / 2 + 0.04;
        faceSpan = b.d * 0.72;
      } else if (b.frontDir === 'w') {
        faceRot = -Math.PI / 2;
        faceOffsetDist = b.w / 2 + 0.04;
        faceSpan = b.d * 0.72;
      } else if (b.frontDir === 'n') {
        faceRot = Math.PI;
      }
    } else if (Math.abs(facingX) > Math.abs(facingZ)) {
      faceRot = facingX > 0 ? Math.PI / 2 : -Math.PI / 2;
      faceOffsetDist = b.w / 2 + 0.04;
      faceSpan = b.d * 0.72;
    } else if (facingZ < 0) {
      faceRot = Math.PI;
    }

    const storefront = new THREE.Group();
    storefront.rotation.y = faceRot;
    storefront.position.set(
      Math.sin(faceRot) * faceOffsetDist,
      0,
      Math.cos(faceRot) * faceOffsetDist
    );

    const windowW = Math.min(9.5, faceSpan);
    const windowMat = new THREE.MeshStandardMaterial({
      map: textures.shopInterior,
      emissive: b.style === 'cartel' ? '#fca5a5' : '#fef3c7',
      emissiveMap: textures.shopInterior,
      emissiveIntensity: b.style === 'cartel' ? 0.45 : 0.65,
      roughness: 0.1,
      metalness: 0.35,
    });
    const shopWindow = new THREE.Mesh(new THREE.PlaneGeometry(windowW, 2.7), windowMat);
    shopWindow.position.set(0, 1.95, 0.02);
    storefront.add(shopWindow);
    neonMeshes.push(shopWindow);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.7 });
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.08), frameMat);
    mullion.position.set(0, 1.95, 0.04);
    storefront.add(mullion);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(windowW + 1.2, 0.32, 1.55),
      new THREE.MeshStandardMaterial({
        color: b.style === 'cartel' ? '#7f1d1d' : '#e7e5e4',
        roughness: 0.4,
        metalness: 0.25,
      })
    );
    canopy.position.set(0, 3.65, 0.62);
    canopy.castShadow = true;
    storefront.add(canopy);

    if (b.style === 'cartel') {
      const crestSign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(8.0, windowW), 2.1),
        new THREE.MeshStandardMaterial({
          map: textures.benzieCrest,
          emissive: '#ffffff',
          emissiveMap: textures.benzieCrest,
          emissiveIntensity: 0.6,
          roughness: 0.3,
        })
      );
      crestSign.position.set(0, 5.05, 0.05);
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
        '#d6d3d1',
        '#1c1917',
        b.accentColor,
        b.id === 'b_dt_apotheke'
      );
      const signBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(7.5, windowW), 1.45),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.1 })
      );
      signBoard.position.set(0, 4.75, 0.05);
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
      neonSign.position.set(windowW * 0.24, 2.15, 0.06);
      storefront.add(neonSign);
      neonMeshes.push(neonSign);
    }

    group.add(storefront);
  }

  return { group, neonMeshes };
}

export function createDistrictGate(
  x: number,
  z: number,
  rotY: number,
  label: string
): DistrictGateRig {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const postMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.8 });
  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), postMat);
  leftPost.position.set(-4.6, 2.2, 0);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), postMat);
  rightPost.position.set(4.6, 2.2, 0);
  group.add(leftPost, rightPost);

  // Overhead District Arch Sign
  const arch = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.36, 0.42), postMat);
  arch.position.set(0, 4.4, 0);
  group.add(arch);

  const signTex = createSignTexture(label, '#18181b', '#f4f4f5', '#f59e0b', false);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.05),
    new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
  );
  signMesh.position.set(0, 4.4, 0.24);
  group.add(signMesh);

  const statusStripMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 1.2,
  });
  const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.14, 0.48), statusStripMat);
  statusStrip.position.set(0, 4.05, 0);
  group.add(statusStrip);

  // Pivoting Barrier Arm
  const armGroup = new THREE.Group();
  armGroup.position.set(-4.25, 1.15, 0);
  const armMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.18, 0.16),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
  );
  armMesh.position.set(4.2, 0, 0);
  armGroup.add(armMesh);
  group.add(armGroup);

  // Glowing Boundary Stripe on asphalt
  const roadLineMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  const roadLine = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 0.42), roadLineMat);
  roadLine.rotation.x = -Math.PI / 2;
  roadLine.position.y = 0.05;
  group.add(roadLine);

  return { group, armGroup, statusStripMat, roadLineMat };
}

export function createWaterTower(x: number, z: number, waterTowerTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.45,
    metalness: 0.72,
  });

  // 4 angled steel support legs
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
    group.add(leg);
  }

  // Horizontal ring struts
  for (const h of [5.5, 11.2, 16.8]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(h === 16.8 ? 3.9 : h === 11.2 ? 4.4 : 5.0, 0.12, 6, 16), steelMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h;
    group.add(ring);
  }

  // Central riser pipe
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 17.5, 10), steelMat);
  pipe.position.y = 8.75;
  group.add(pipe);

  // Tank cylinder with "HAFENSTADT" signage
  const tankMat = new THREE.MeshStandardMaterial({
    map: waterTowerTex,
    roughness: 0.42,
    metalness: 0.35,
  });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 6.2, 24), tankMat);
  tank.position.y = 20.2;
  tank.castShadow = true;
  group.add(tank);

  // Conical steel cap
  const coneRoof = new THREE.Mesh(
    new THREE.ConeGeometry(4.7, 2.8, 24),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.65 })
  );
  coneRoof.position.y = 24.7;
  coneRoof.castShadow = true;
  group.add(coneRoof);

  return group;
}

export function createMountainRing(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#3f3b52',
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });

  const peakCount = 30;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const dist = 365 + (i % 3) * 34;
    const height = 56 + ((i * 23) % 48);
    const radius = 46 + ((i * 13) % 24);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), mat);
    peak.position.set(Math.cos(angle) * dist, height * 0.42, Math.sin(angle) * dist);
    peak.rotation.y = i * 0.7;
    group.add(peak);
  }
  return group;
}

export function createStreetBench(x: number, z: number, rotY = 0): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.8 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.55), woodMat);
  seat.position.y = 0.48;
  seat.castShadow = true;
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.07), woodMat);
  backrest.position.set(0, 0.76, -0.24);
  backrest.rotation.x = -0.15;
  backrest.castShadow = true;
  group.add(seat, backrest);

  for (const lx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.5), ironMat);
    leg.position.set(lx, 0.24, 0);
    group.add(leg);
  }
  return group;
}

export function createTrashCan(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.32, 0.96, 12),
    new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.5, metalness: 0.65 })
  );
  body.position.y = 0.48;
  body.castShadow = true;
  group.add(body);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.04, 8, 16),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.85 })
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
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 2.8, 2.6),
    new THREE.MeshStandardMaterial({
      color,
      map: corrugatedTex,
      roughness: 0.58,
      metalness: 0.42,
    })
  );
  hull.position.y = 1.4;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.8 });
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.1), frameMat);
  bar1.position.set(3.11, 1.4, -0.4);
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.1), frameMat);
  bar2.position.set(3.11, 1.4, 0.4);
  group.add(bar1, bar2);

  return group;
}

export function createTreeInstances(positions: { x: number; z: number }[]): THREE.Group {
  const group = new THREE.Group();
  const count = positions.length;

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 3.2, 7);
  trunkGeo.translate(0, 1.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#452c1e', roughness: 0.92, metalness: 0.0 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunks.castShadow = true;

  // 3-tier lush Pacific Northwest evergreen pine boughs
  const lowerGeo = new THREE.ConeGeometry(2.1, 3.4, 8);
  lowerGeo.translate(0, 3.4, 0);
  const midGeo = new THREE.ConeGeometry(1.65, 3.1, 8);
  midGeo.translate(0, 5.1, 0);
  const topGeo = new THREE.ConeGeometry(1.15, 2.6, 8);
  topGeo.translate(0, 6.7, 0);

  const canopyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0.0 });
  const lowerMesh = new THREE.InstancedMesh(lowerGeo, canopyMat, count);
  const midMesh = new THREE.InstancedMesh(midGeo, canopyMat, count);
  const topMesh = new THREE.InstancedMesh(topGeo, canopyMat, count);
  lowerMesh.castShadow = true;
  midMesh.castShadow = true;
  topMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const greens = ['#1b4332', '#2d6a4f', '#1e4620', '#234e2a'];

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
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.6 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: 0.2,
    metalness: 0.6,
    clearcoat: 0.9,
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

export function createRoundabout(
  x: number,
  z: number,
  radius: number,
  textures: ProceduralTextures,
  monument: 'fountain' | 'obelisk' | 'garden'
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // 1. Outer Granite Curb Ring
  const curbMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.75, metalness: 0.1 });
  const curb = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.28, 8, 36), curbMat);
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.14;
  curb.receiveShadow = true;
  group.add(curb);

  // 2. Cobblestone inner truck-turning apron
  const apron = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.68, radius, 36),
    new THREE.MeshStandardMaterial({
      map: textures.cobblestone,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.08;
  group.add(apron);

  // 3. Central Raised Lawn Mound
  const innerR = radius * 0.66;
  const lawn = new THREE.Mesh(
    new THREE.CircleGeometry(innerR, 32),
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = 0.22;
  lawn.receiveShadow = true;
  group.add(lawn);

  // 4. Centerpiece Monument
  if (monument === 'fountain') {
    // Classic European 2-tier stone fountain
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.65 });
    const poolRing = new THREE.Mesh(new THREE.TorusGeometry(innerR * 0.48, 0.22, 8, 24), stoneMat);
    poolRing.rotation.x = Math.PI / 2;
    poolRing.position.y = 0.38;
    group.add(poolRing);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(innerR * 0.48, 24),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0369a1',
        emissiveIntensity: 0.35,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.42;
    group.add(water);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.6, 12), stoneMat);
    stem.position.y = 1.0;
    const basin2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.4, 0.4, 16), stoneMat);
    basin2.position.y = 1.7;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), stoneMat);
    finial.position.y = 2.05;
    group.add(stem, basin2, finial);
  } else if (monument === 'obelisk') {
    // Modern Bronze / Granite Obelisk
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.35, metalness: 0.85 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), bronzeMat);
    plinth.position.y = 0.52;
    const obelisk = new THREE.Mesh(new THREE.ConeGeometry(0.85, 6.8, 4), bronzeMat);
    obelisk.rotation.y = Math.PI / 4;
    obelisk.position.y = 4.2;
    obelisk.castShadow = true;
    group.add(plinth, obelisk);
  } else {
    // Flower garden bed with central tree
    const flowerBed = new THREE.Mesh(
      new THREE.TorusGeometry(innerR * 0.55, 0.16, 6, 20),
      new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.8 })
    );
    flowerBed.rotation.x = Math.PI / 2;
    flowerBed.position.y = 0.32;
    group.add(flowerBed);

    // Center ornamental tree
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: '#3f2d21', roughness: 0.9 })
    );
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    const foliage = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 })
    );
    foliage.position.y = 3.6;
    foliage.castShadow = true;
    group.add(trunk, foliage);
  }

  return group;
}

export function createBusStop(x: number, z: number, rotY: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.85 });

  // 4 corner metal pillars
  for (const [px, pz] of [
    [-1.8, -0.6],
    [1.8, -0.6],
    [-1.8, 0.6],
    [1.8, 0.6],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.7, 8), frameMat);
    post.position.set(px, 1.35, pz);
    group.add(post);
  }

  // Modern curved roof canopy
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(3.9, 0.12, 1.6),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.7 })
  );
  roof.position.set(0, 2.72, 0);
  roof.castShadow = true;
  group.add(roof);

  // Tempered glass back panel
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.42,
    roughness: 0.05,
  });
  const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), glassMat);
  backGlass.position.set(0, 1.45, -0.58);
  group.add(backGlass);

  // Wooden bench inside
  const woodMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.42), woodMat);
  bench.position.set(0, 0.48, -0.2);
  bench.castShadow = true;
  group.add(bench);

  // Timetable schedule poster
  const mapMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.65, 0.95),
    new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.5 })
  );
  mapMesh.position.set(1.4, 1.45, -0.55);
  group.add(mapMesh);

  return group;
}

export function createFireHydrant(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.95 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.78, 12), redMat);
  body.position.y = 0.39;
  body.castShadow = true;
  group.add(body);

  const bonnet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), redMat);
  bonnet.position.y = 0.78;
  group.add(bonnet);

  const nozzle1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), chromeMat);
  nozzle1.rotation.z = Math.PI / 2;
  nozzle1.position.set(0.2, 0.52, 0);
  const nozzle2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), chromeMat);
  nozzle2.rotation.z = -Math.PI / 2;
  nozzle2.position.set(-0.2, 0.52, 0);
  group.add(nozzle1, nozzle2);

  return group;
}

export function createPowerBox(x: number, z: number, rotY: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const boxMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65, metalness: 0.45 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.45), boxMat);
  box.position.y = 0.625;
  box.castShadow = true;
  group.add(box);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.14, 0.55),
    new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.85 })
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
  pole.castShadow = true;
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
      polygonOffsetFactor: -1,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.032, z);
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
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // 1. Lush Green Turf Base
  const turf = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  turf.rotation.x = -Math.PI / 2;
  turf.position.y = 0.035;
  turf.receiveShadow = true;
  group.add(turf);

  // 2. Oval Park Path Loop
  const pathMat = new THREE.MeshStandardMaterial({
    map: textures.parkPath,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const pathMesh = new THREE.Mesh(new THREE.RingGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.38, 32), pathMat);
  pathMesh.rotation.x = -Math.PI / 2;
  pathMesh.position.y = 0.042;
  pathMesh.receiveShadow = true;
  group.add(pathMesh);

  // 3. Central Natural Pond with Shimmering Water
  const pondR = Math.min(w, d) * 0.22;
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(pondR, 24), waterMat);
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.y = 0.045;
  group.add(pondWater);

  // Stone rim surrounding the pond
  const stoneRim = new THREE.Mesh(
    new THREE.TorusGeometry(pondR, 0.22, 6, 24),
    new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.85 })
  );
  stoneRim.rotation.x = Math.PI / 2;
  stoneRim.position.y = 0.08;
  group.add(stoneRim);

  // 4. Park Benches around the pathway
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
  const group = new THREE.Group();

  const oakTrunkMat = new THREE.MeshStandardMaterial({ color: '#3f2d21', roughness: 0.95 });
  const oakCanopyMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });

  const birchTrunkMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.75 });
  const birchCanopyMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.8 });

  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 });

  for (const item of items) {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(item.x, 0, item.z);

    if (item.type === 'oak') {
      // Broadleaf Oak: Sturdy gnarled trunk + 3 overlapping foliage spheres
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 3.2, 8), oakTrunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      const b1 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 8, 8), oakCanopyMat);
      b1.position.set(0, 3.8, 0);
      b1.castShadow = true;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 8), oakCanopyMat);
      b2.position.set(-0.8, 4.4, 0.6);
      b2.castShadow = true;
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 8), oakCanopyMat);
      b3.position.set(0.7, 4.2, -0.6);
      b3.castShadow = true;
      treeGroup.add(b1, b2, b3);
    } else if (item.type === 'birch') {
      // Slender White Birch
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.8, 8), birchTrunkMat);
      trunk.position.y = 2.4;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      const foliage = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.2, 8), birchCanopyMat);
      foliage.position.y = 5.2;
      foliage.castShadow = true;
      treeGroup.add(foliage);
    } else {
      // Tropical / Luxury Palm Tree
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 6.2, 8), palmTrunkMat);
      trunk.position.y = 3.1;
      trunk.rotation.z = 0.08;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      // 6 radiating palm fronds
      for (let f = 0; f < 6; f++) {
        const frondAngle = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 2.6), palmLeafMat);
        frond.rotation.y = frondAngle;
        frond.rotation.x = 0.45;
        frond.position.set(Math.sin(frondAngle) * 1.1, 6.0, Math.cos(frondAngle) * 1.1);
        frond.castShadow = true;
        treeGroup.add(frond);
      }
    }

    group.add(treeGroup);
  }

  return group;
}


