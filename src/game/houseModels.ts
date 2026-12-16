import * as THREE from 'three';
import { FURNITURE_CATALOG, HouseDef, InteriorStairDef } from './housesData';
import { ProceduralTextures } from './materials';
import type { PlacedFurniturePlant } from './types';

export interface HouseExteriorRig {
  group: THREE.Group;
  signMesh: THREE.Mesh | null;
  doorRing: THREE.Mesh;
  forSaleTex: THREE.CanvasTexture | null;
  ownedTex: THREE.CanvasTexture | null;
  lockedTex: THREE.CanvasTexture | null;
}

export interface HouseInteriorWallCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor: number;
}

export interface HouseInteriorBuild {
  group: THREE.Group;
  floorMeshes: THREE.Mesh[];
  stairZones: InteriorStairDef[];
  wallColliders: HouseInteriorWallCollider[];
  exitDoorPos: { x: number; z: number };
}

function makeHouseSignTexture(
  house: HouseDef,
  status: 'owned' | 'available' | 'locked'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg =
    status === 'owned'
      ? '#064e3b'
      : status === 'available'
        ? '#0f172a'
        : '#27272a';
  const border =
    status === 'owned'
      ? '#34d399'
      : status === 'available'
        ? '#f59e0b'
        : '#71717a';
  const badgeBg =
    status === 'owned'
      ? '#10b981'
      : status === 'available'
        ? '#f59e0b'
        : '#52525b';
  const badgeText =
    status === 'owned'
      ? 'IM BESITZ · BETRETEN'
      : status === 'available'
        ? 'ZU VERKAUFEN'
        : 'GEBIETSQUEST NÖTIG';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);

  // Header badge
  ctx.fillStyle = badgeBg;
  ctx.fillRect(24, 22, 464, 52);
  ctx.fillStyle = status === 'available' ? '#09090b' : '#ffffff';
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 256, 48);

  // House Name
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
  const shortName = house.name.length > 26 ? `${house.name.slice(0, 25)}…` : house.name;
  ctx.fillText(shortName, 256, 114);

  // Price & Specs
  ctx.fillStyle = status === 'owned' ? '#a7f3d0' : '#fcd347';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    status === 'owned'
      ? `${house.livingAreaSqm} m² · ${house.floors} Etage(n)`
      : `$${house.price.toLocaleString('de-DE')}`,
    256,
    166
  );

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${house.roomCount} Zimmer · ${house.lotSizeSqm} m² Grundstück · [E] Öffnen`,
    256,
    214
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function frontDirToRotY(frontDir: HouseDef['frontDir']): number {
  switch (frontDir) {
    case 'e':
      return Math.PI / 2;
    case 'w':
      return -Math.PI / 2;
    case 'n':
      return Math.PI;
    case 's':
    default:
      return 0;
  }
}

function addWindowGrid(
  parent: THREE.Group,
  width: number,
  height: number,
  zPos: number,
  cols: number,
  rows: number,
  yStart: number,
  yStep: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material
): void {
  const spanX = width * 0.72;
  const stepX = cols > 1 ? spanX / (cols - 1) : 0;
  for (let r = 0; r < rows; r++) {
    const wy = yStart + r * yStep;
    if (wy + 0.8 > height) continue;
    for (let c = 0; c < cols; c++) {
      const wx = cols > 1 ? -spanX / 2 + c * stepX : 0;
      // Skip ground-floor center window if door occupies it
      if (r === 0 && Math.abs(wx) < 1.55) continue;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 0.14), frameMat);
      frame.position.set(wx, wy, zPos);
      parent.add(frame);

      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.12), glassMat);
      pane.position.set(wx, wy, zPos + (zPos >= 0 ? 0.08 : -0.08));
      if (zPos < 0) pane.rotation.y = Math.PI;
      parent.add(pane);
    }
  }
}

export function createHouseExteriorGroup(
  house: HouseDef,
  textures: ProceduralTextures,
  initialStatus: 'owned' | 'available' | 'locked'
): HouseExteriorRig {
  const group = new THREE.Group();

  // Architectural building sub-group centered at buildingCenter, rotated so local +Z is frontDir
  const archGroup = new THREE.Group();
  archGroup.position.set(house.buildingCenter.x, 0, house.buildingCenter.z);
  archGroup.rotation.y = frontDirToRotY(house.frontDir);
  group.add(archGroup);

  const isEw = house.frontDir === 'e' || house.frontDir === 'w';
  const lw = isEw ? house.buildingSize.d : house.buildingSize.w;
  const ld = isEw ? house.buildingSize.w : house.buildingSize.d;
  const lh = house.buildingSize.h;

  const wallMat = new THREE.MeshStandardMaterial({
    color: house.wallColor,
    roughness: house.exteriorStyle === 'townhouse_modern' || house.exteriorStyle === 'luxury_villa' ? 0.42 : 0.78,
    metalness: house.exteriorStyle === 'harbor_warehouse' ? 0.35 : 0.06,
    map:
      house.exteriorStyle === 'apartment_small' || house.exteriorStyle === 'family_garage' || house.exteriorStyle === 'industrial_loft'
        ? textures.brick
        : house.exteriorStyle === 'harbor_warehouse'
          ? textures.corrugated
          : undefined,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: house.exteriorStyle === 'luxury_villa' ? '#eab308' : house.exteriorStyle === 'cartel_mansion' ? '#d97706' : '#e2e8f0',
    roughness: 0.38,
    metalness: house.exteriorStyle === 'luxury_villa' ? 0.55 : 0.15,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: house.roofColor,
    roughness: 0.68,
    metalness: 0.14,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.3 });
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#fef08a',
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.35,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });

  // Foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.5, 0.4, ld + 0.5), plinthMat);
  plinth.position.y = 0.2;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  archGroup.add(plinth);

  // Main structure body
  const mainH =
    house.exteriorStyle === 'suburban_cottage' || house.exteriorStyle === 'family_garage'
      ? lh * 0.72
      : house.exteriorStyle === 'luxury_villa'
        ? lh * 0.68
        : lh;
  const body = new THREE.Mesh(new THREE.BoxGeometry(lw, mainH, ld), wallMat);
  body.position.y = 0.4 + mainH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  archGroup.add(body);

  // Style-specific architectural details
  if (house.exteriorStyle === 'apartment_small') {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.3, 0.45, ld + 0.3), roofMat);
    parapet.position.y = 0.4 + mainH + 0.22;
    archGroup.add(parapet);
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.2), plinthMat);
    acBox.position.set(-lw * 0.25, 0.4 + mainH + 0.8, -ld * 0.2);
    archGroup.add(acBox);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.18, 1.3),
      new THREE.MeshStandardMaterial({ color: house.accentColor, roughness: 0.5 })
    );
    awning.position.set(0, 2.75, ld / 2 + 0.6);
    archGroup.add(awning);
  } else if (house.exteriorStyle === 'suburban_cottage') {
    // Pitched roof prism via scaled 4-sided cone/cylinder
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(lw, ld) * 0.74, lh * 0.38, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(lw / Math.max(lw, ld), 1, ld / Math.max(lw, ld));
    roof.position.y = 0.4 + mainH + lh * 0.18;
    roof.castShadow = true;
    archGroup.add(roof);

    // Front wooden porch & white fence corners
    const porch = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.3, 2.2),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.82 })
    );
    porch.position.set(0, 0.25, ld / 2 + 1.0);
    archGroup.add(porch);
    for (const px of [-2.0, 2.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.5, 0.22), trimMat);
      post.position.set(px, 1.5, ld / 2 + 1.85);
      archGroup.add(post);
    }
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.2, 2.4), roofMat);
    porchRoof.position.set(0, 2.8, ld / 2 + 1.1);
    archGroup.add(porchRoof);
  } else if (house.exteriorStyle === 'townhouse_modern') {
    // Upper terrace overhang & glass balcony railing
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.66, 0.26, 2.2), plinthMat);
    balcony.position.set(0, lh * 0.52, ld / 2 + 0.9);
    archGroup.add(balcony);
    const glassRail = new THREE.Mesh(
      new THREE.BoxGeometry(lw * 0.66, 1.0, 0.1),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    glassRail.position.set(0, lh * 0.52 + 0.62, ld / 2 + 1.95);
    archGroup.add(glassRail);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.4, 0.35, ld + 0.4), trimMat);
    roofTrim.position.y = 0.4 + mainH + 0.15;
    archGroup.add(roofTrim);
  } else if (house.exteriorStyle === 'family_garage') {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(lw, ld) * 0.75, lh * 0.35, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(lw / Math.max(lw, ld), 1, ld / Math.max(lw, ld));
    roof.position.y = 0.4 + mainH + lh * 0.17;
    roof.castShadow = true;
    archGroup.add(roof);
    // Garage door section on front-right
    const garageDoor = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 3.0, 0.22),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', map: textures.corrugated, roughness: 0.55 })
    );
    garageDoor.position.set(lw * 0.24, 1.9, ld / 2 + 0.08);
    archGroup.add(garageDoor);
  } else if (house.exteriorStyle === 'harbor_warehouse') {
    // Sawtooth skylights on roof + huge roll-up cargo door
    for (const sx of [-lw * 0.25, 0, lw * 0.25]) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.22, 1.3, ld * 0.94), roofMat);
      ridge.position.set(sx, 0.4 + mainH + 0.65, 0);
      archGroup.add(ridge);
    }
    const cargoDoor = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 4.4, 0.28),
      new THREE.MeshStandardMaterial({ color: '#0284c7', map: textures.corrugated, roughness: 0.45, metalness: 0.4 })
    );
    cargoDoor.position.set(lw * 0.22, 2.6, ld / 2 + 0.12);
    archGroup.add(cargoDoor);
  } else if (house.exteriorStyle === 'industrial_loft') {
    // Steel ribs + rooftop terrace + smokestack pipe
    for (let rx = -lw * 0.42; rx <= lw * 0.42 + 0.1; rx += lw * 0.21) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.35, mainH, ld + 0.35), frameMat);
      rib.position.set(rx, 0.4 + mainH / 2, 0);
      archGroup.add(rib);
    }
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 4.2, 12), frameMat);
    stack.position.set(-lw * 0.32, 0.4 + mainH + 2.0, -ld * 0.25);
    archGroup.add(stack);
  } else if (house.exteriorStyle === 'cartel_mansion') {
    // Grand stepped hacienda roof + portico + upper balcony
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(lw, ld) * 0.72, 3.4, 4), roofMat);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.scale.set(lw / Math.max(lw, ld), 1, ld / Math.max(lw, ld));
    upperRoof.position.y = 0.4 + mainH + 1.65;
    upperRoof.castShadow = true;
    archGroup.add(upperRoof);

    const portico = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 3.0), trimMat);
    portico.position.set(0, 4.4, ld / 2 + 1.3);
    archGroup.add(portico);
    for (const px of [-2.8, 2.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.2, 12), trimMat);
      col.position.set(px, 2.3, ld / 2 + 2.3);
      archGroup.add(col);
    }
  } else if (house.exteriorStyle === 'luxury_villa') {
    // Tiered 3-story architectural penthouse volume + rooftop terrace + side pool patio
    const topPenthouse = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.64, lh * 0.34, ld * 0.66), wallMat);
    topPenthouse.position.set(-lw * 0.1, 0.4 + mainH + lh * 0.17, -ld * 0.08);
    topPenthouse.castShadow = true;
    archGroup.add(topPenthouse);

    const goldBand1 = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.5, 0.28, ld + 0.5), trimMat);
    goldBand1.position.y = 0.4 + mainH * 0.5;
    archGroup.add(goldBand1);
    const goldBand2 = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.6, 0.32, ld + 0.6), trimMat);
    goldBand2.position.y = 0.4 + mainH;
    archGroup.add(goldBand2);

    // Double glass garage door
    const dGarage = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 3.2, 0.24),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.6 })
    );
    dGarage.position.set(lw * 0.26, 2.0, ld / 2 + 0.1);
    archGroup.add(dGarage);

    // Sparkling turquoise pool patio on the left wing
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.22, 9.5),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 })
    );
    deck.position.set(-lw / 2 - 4.0, 0.11, 0);
    archGroup.add(deck);
    const pool = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.18, 7.6),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        emissive: '#0284c7',
        emissiveIntensity: 0.35,
        roughness: 0.1,
      })
    );
    pool.position.set(-lw / 2 - 4.0, 0.17, 0);
    archGroup.add(pool);
  }

  // Front & back window grids
  const floorsVis = Math.max(1, house.floors);
  const colsVis = house.tier >= 5 ? 5 : house.tier >= 3 ? 4 : 3;
  addWindowGrid(archGroup, lw, mainH, ld / 2 + 0.02, colsVis, Math.min(2, floorsVis), 2.3, 3.4, frameMat, warmGlassMat);
  addWindowGrid(archGroup, lw, mainH, -ld / 2 - 0.02, colsVis, Math.min(2, floorsVis), 2.3, 3.4, frameMat, warmGlassMat);

  // Recessed Main Entrance Door on front face (+Z in archGroup)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.9, 0.24), frameMat);
  doorFrame.position.set(0, 1.85, ld / 2 + 0.05);
  archGroup.add(doorFrame);
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 2.65, 0.14),
    new THREE.MeshStandardMaterial({
      color: house.tier >= 7 ? '#78350f' : '#27272a',
      roughness: 0.45,
      metalness: 0.2,
    })
  );
  doorLeaf.position.set(0, 1.75, ld / 2 + 0.12);
  archGroup.add(doorLeaf);

  // Porch warm lamp above entrance
  const porchLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fbbf24', emissiveIntensity: 1.8 })
  );
  porchLamp.position.set(0, 3.35, ld / 2 + 0.35);
  archGroup.add(porchLamp);

  // Interactive Door Beacon Ring at doorPos
  const doorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.4, 28),
    new THREE.MeshBasicMaterial({
      color: initialStatus === 'owned' ? '#10b981' : initialStatus === 'available' ? '#f59e0b' : '#94a3b8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  doorRing.rotation.x = -Math.PI / 2;
  doorRing.position.set(house.doorPos.x, 0.05, house.doorPos.z);
  group.add(doorRing);

  // 3D "ZU VERKAUFEN" / "IM BESITZ" Real-Estate Sign Post at house.signPos
  // Kaufschild / Info sign in front yard (ONLY for purchasable houses; never for starter house!)
  let signMesh: THREE.Mesh | null = null;
  let forSaleTex: THREE.CanvasTexture | null = null;
  let ownedTex: THREE.CanvasTexture | null = null;
  let lockedTex: THREE.CanvasTexture | null = null;

  if (!house.isStarterHouse) {
    const signGroup = new THREE.Group();
    signGroup.position.set(house.signPos.x, 0, house.signPos.z);
    signGroup.rotation.y = frontDirToRotY(house.frontDir);
    group.add(signGroup);

    const postMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.4 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.1), postMat);
    postL.position.set(-0.95, 1.15, 0);
    signGroup.add(postL);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.1), postMat);
    postR.position.set(0.95, 1.15, 0);
    signGroup.add(postR);

    forSaleTex = makeHouseSignTexture(house, 'available');
    ownedTex = makeHouseSignTexture(house, 'owned');
    lockedTex = makeHouseSignTexture(house, 'locked');

    const initialTex =
      initialStatus === 'owned' ? ownedTex : initialStatus === 'available' ? forSaleTex : lockedTex;
    const signMat = new THREE.MeshStandardMaterial({
      map: initialTex,
      roughness: 0.35,
      metalness: 0.08,
      emissive: '#ffffff',
      emissiveMap: initialTex,
      emissiveIntensity: 0.22,
    });
    signMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.12), signMat);
    signMesh.position.set(0, 1.8, 0);
    signMesh.castShadow = true;
    signGroup.add(signMesh);
  }

  return { group, signMesh, doorRing, forSaleTex, ownedTex, lockedTex };
}

export function updateHouseExteriorRigStatus(
  rig: HouseExteriorRig,
  status: 'owned' | 'available' | 'locked'
): void {
  if (rig.signMesh) {
    const mat = rig.signMesh.material as THREE.MeshStandardMaterial;
    const nextTex =
      status === 'owned' ? rig.ownedTex : status === 'available' ? rig.forSaleTex : rig.lockedTex;
    if (nextTex && mat.map !== nextTex) {
      mat.map = nextTex;
      mat.emissiveMap = nextTex;
      mat.needsUpdate = true;
    }
  }
  const ringMat = rig.doorRing.material as THREE.MeshBasicMaterial;
  ringMat.color.set(
    status === 'owned' ? '#10b981' : status === 'available' ? '#f59e0b' : '#94a3b8'
  );
}

export function createHouseInteriorGroup(
  house: HouseDef,
  textures: ProceduralTextures
): HouseInteriorBuild {
  const group = new THREE.Group();
  const floorMeshes: THREE.Mesh[] = [];
  const wallColliders: HouseInteriorWallCollider[] = [];

  const minX = house.interiorBounds.minX;
  const maxX = house.interiorBounds.maxX;
  const minZ = house.interiorBounds.minZ;
  const maxZ = house.interiorBounds.maxZ;
  const totalW = maxX - minX;
  const totalD = maxZ - minZ;
  const fh = house.floorHeight;

  const floorMaterials: Record<'wood' | 'tile' | 'concrete' | 'carpet' | 'marble', THREE.MeshStandardMaterial> = {
    wood: new THREE.MeshStandardMaterial({ color: '#855836', roughness: 0.62, metalness: 0.05 }),
    tile: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.08 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#475569', map: textures.concrete, roughness: 0.85, metalness: 0.08 }),
    carpet: new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.94, metalness: 0.0 }),
    marble: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.18, metalness: 0.12 }),
  };

  const innerWallMat = new THREE.MeshStandardMaterial({
    color: house.tier >= 7 ? '#f5f0e8' : house.tier === 5 || house.tier === 6 ? '#334155' : '#e5e0d8',
    roughness: 0.82,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });

  // Build each floor & its rooms
  for (let f = 0; f < house.floors; f++) {
    const fy = f * fh;
    const roomsOnFloor = house.rooms.filter((r) => r.floor === f);

    for (const rm of roomsOnFloor) {
      const rw = rm.maxX - rm.minX;
      const rd = rm.maxZ - rm.minZ;
      const cx = (rm.minX + rm.maxX) / 2;
      const cz = (rm.minZ + rm.maxZ) / 2;

      const floorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(rw, 0.18, rd),
        floorMaterials[rm.floorType]
      );
      floorMesh.position.set(cx, fy - 0.09, cz);
      floorMesh.receiveShadow = true;
      floorMesh.userData = { isInteriorFloor: true, floor: f, roomId: rm.id };
      group.add(floorMesh);
      floorMeshes.push(floorMesh);
    }

    // Room divider accent pillars/beams (open doorways so player walks freely between rooms!)
    for (let i = 1; i < roomsOnFloor.length; i++) {
      const rm = roomsOnFloor[i];
      if (rm.minX > minX + 0.5 && rm.minX < maxX - 0.5) {
        const rd = rm.maxZ - rm.minZ;
        const cz = (rm.minZ + rm.maxZ) / 2;
        // Leave wide 2.8m doorway in the center
        const segLen = Math.max(0.4, (rd - 2.8) / 2);
        if (segLen > 0.45) {
          const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, fh - 0.1, segLen), innerWallMat);
          w1.position.set(rm.minX, fy + (fh - 0.1) / 2, rm.minZ + segLen / 2);
          group.add(w1);
          const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, fh - 0.1, segLen), innerWallMat);
          w2.position.set(rm.minX, fy + (fh - 0.1) / 2, rm.maxZ - segLen / 2);
          group.add(w2);
          wallColliders.push(
            { minX: rm.minX - 0.15, maxX: rm.minX + 0.15, minZ: rm.minZ, maxZ: rm.minZ + segLen, floor: f },
            { minX: rm.minX - 0.15, maxX: rm.minX + 0.15, minZ: rm.maxZ - segLen, maxZ: rm.maxZ, floor: f }
          );
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 2.9), trimMat);
        lintel.position.set(rm.minX, fy + fh - 0.35, cz);
        group.add(lintel);
      }
    }

    // Exterior perimeter walls for this floor
    const wallH = fh;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.4, wallH, 0.25), innerWallMat);
    northWall.position.set((minX + maxX) / 2, fy + wallH / 2, minZ - 0.12);
    group.add(northWall);

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.4, wallH, 0.25), innerWallMat);
    southWall.position.set((minX + maxX) / 2, fy + wallH / 2, maxZ + 0.12);
    group.add(southWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, wallH, totalD + 0.4), innerWallMat);
    westWall.position.set(minX - 0.12, fy + wallH / 2, (minZ + maxZ) / 2);
    group.add(westWall);

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, wallH, totalD + 0.4), innerWallMat);
    eastWall.position.set(maxX + 0.12, fy + wallH / 2, (minZ + maxZ) / 2);
    group.add(eastWall);

    // Interior glowing windows on North & East walls
    const winGlass = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#e0f2fe',
      emissiveIntensity: 0.5,
      roughness: 0.15,
    });
    for (const wx of [minX + totalW * 0.28, minX + totalW * 0.72]) {
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 0.08), trimMat);
      winFrame.position.set(wx, fy + 1.85, minZ + 0.04);
      group.add(winFrame);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.26), winGlass);
      pane.position.set(wx, fy + 1.85, minZ + 0.09);
      group.add(pane);
    }

    // Warm overhead ceiling pendant lights
    const ceilingLightMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fde68a',
      emissiveIntensity: 1.6,
    });
    for (const rm of roomsOnFloor) {
      const cx = (rm.minX + rm.maxX) / 2;
      const cz = (rm.minZ + rm.maxZ) / 2;
      const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.18, 12), ceilingLightMat);
      fixture.position.set(cx, fy + fh - 0.25, cz);
      group.add(fixture);
      const pl = new THREE.PointLight('#fff7ed', 1.4, Math.max(12, totalW * 0.75), 1.5);
      pl.position.set(cx, fy + fh - 0.55, cz);
      group.add(pl);
    }
  }

  // Top ceiling slab
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(totalW + 0.5, 0.22, totalD + 0.5),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
  );
  ceiling.position.set((minX + maxX) / 2, house.floors * fh + 0.1, (minZ + maxZ) / 2);
  group.add(ceiling);

  // Build Stairs for multi-floor houses
  for (const st of house.stairs) {
    const baseY = st.fromFloor * fh;
    const steps = 10;
    const stepH = fh / steps;
    const stepD = st.depth / steps;
    const stepMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.55 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.6 });

    for (let s = 0; s < steps; s++) {
      const signZ = st.dir === 'n' ? -1 : 1;
      const zOff = (s - (steps - 1) / 2) * stepD * signZ;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(st.width, stepH * (s + 1), stepD + 0.05), stepMat);
      stepMesh.position.set(st.x, baseY + (stepH * (s + 1)) / 2, st.z + zOff);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      group.add(stepMesh);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, st.depth), railMat);
    rail.position.set(st.x + st.width / 2 - 0.05, baseY + fh * 0.55, st.z);
    group.add(rail);
  }

  // Exit Door Frame + Glowing Exit Mat on Ground Floor
  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.75, 0.25), trimMat);
  exitFrame.position.set(house.exitDoorLocal.x, 1.38, maxZ - 0.05);
  group.add(exitFrame);
  const exitDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 2.5, 0.14),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.5 })
  );
  exitDoor.position.set(house.exitDoorLocal.x, 1.25, maxZ - 0.08);
  group.add(exitDoor);

  const exitMat = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.95, 24),
    new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  exitMat.rotation.x = -Math.PI / 2;
  exitMat.position.set(house.exitDoorLocal.x, 0.03, house.exitDoorLocal.z);
  group.add(exitMat);

  return {
    group,
    floorMeshes,
    stairZones: house.stairs,
    wallColliders,
    exitDoorPos: house.exitDoorLocal,
  };
}

export function createFurnitureMesh(itemId: string, plant?: PlacedFurniturePlant): THREE.Group {
  const def = FURNITURE_CATALOG[itemId];
  const group = new THREE.Group();
  const baseColor = def?.color ?? '#64748b';
  const mainMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.65, metalness: 0.12 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.72 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.9 });

  if (itemId === 'pot_basic' || itemId === 'pot_hydro') {
    const isHydro = itemId === 'pot_hydro';
    const potBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.3, 0.56, 14),
      new THREE.MeshStandardMaterial({
        color: isHydro ? '#0f172a' : '#b45309',
        roughness: isHydro ? 0.3 : 0.82,
        metalness: isHydro ? 0.55 : 0.05,
      })
    );
    potBody.position.y = 0.28;
    potBody.castShadow = true;
    group.add(potBody);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.44, 0.09, 14),
      isHydro ? new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#06b6d4', emissiveIntensity: 0.55 }) : mainMat
    );
    rim.position.y = 0.56;
    group.add(rim);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: '#291c14', roughness: 0.96 })
    );
    soil.position.y = 0.54;
    group.add(soil);

    if (isHydro) {
      // LED grow arch
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06), darkMat);
      pole.position.set(0, 0.95, -0.35);
      group.add(pole);
      const lampBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.07, 0.22),
        new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#c084fc', emissiveIntensity: 1.5 })
      );
      lampBar.position.set(0, 1.42, -0.1);
      group.add(lampBar);
    }

    if (plant) {
      const elapsedSec = Math.max(0, (Date.now() - plant.plantedAt) / 1000);
      const progress = Math.min(1, elapsedSec / Math.max(1, plant.growDurationSec));
      const scale = 0.25 + progress * 0.85;
      const leafMat = new THREE.MeshStandardMaterial({
        color: progress >= 1 ? '#22c55e' : '#16a34a',
        roughness: 0.72,
      });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.72 * scale, 6), leafMat);
      stem.position.y = 0.54 + 0.36 * scale;
      group.add(stem);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14 * scale, 0.38 * scale, 5), leafMat);
        leaf.position.set(Math.cos(ang) * 0.16 * scale, 0.62 + 0.32 * scale, Math.sin(ang) * 0.16 * scale);
        leaf.rotation.z = -Math.cos(ang) * 0.7;
        leaf.rotation.x = Math.sin(ang) * 0.7;
        group.add(leaf);
      }

      if (progress >= 1) {
        const budColor =
          plant.seedId === 'samen_purple_haze'
            ? '#a855f7'
            : plant.seedId === 'samen_blue_dream'
              ? '#3b82f6'
              : '#fde047';
        const budMat = new THREE.MeshStandardMaterial({
          color: budColor,
          emissive: budColor,
          emissiveIntensity: 0.9,
        });
        const topBud = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), budMat);
        topBud.position.y = 0.56 + 0.75 * scale;
        group.add(topBud);
      }
    }
    return group;
  }

  if (itemId === 'mixer_lab') {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 0.82), darkMat);
    bench.position.y = 0.425;
    bench.castShadow = true;
    group.add(bench);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.08, 0.88),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.75 })
    );
    topPlate.position.y = 0.88;
    group.add(topPlate);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
      metalness: 0.2,
    });
    const jar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.46, 14), glassMat);
    jar1.position.set(-0.32, 1.15, 0);
    group.add(jar1);
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.13, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.85 })
    );
    liquid.position.set(-0.32, 1.08, 0);
    group.add(liquid);

    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.42), darkMat);
    consoleBox.position.set(0.36, 1.1, 0);
    group.add(consoleBox);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.2),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 1.4 })
    );
    screen.position.set(0.36, 1.14, 0.22);
    group.add(screen);
    return group;
  }

  if (itemId === 'sofa_modern') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, 0.92), mainMat);
    base.position.y = 0.22;
    base.castShadow = true;
    group.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 0.22), mainMat);
    back.position.set(0, 0.62, -0.35);
    group.add(back);
    for (const ax of [-1.05, 1.05]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.92), mainMat);
      arm.position.set(ax, 0.48, 0);
      group.add(arm);
    }
    return group;
  }

  if (itemId === 'armchair_leather') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 0.92), mainMat);
    base.position.y = 0.24;
    group.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.22), mainMat);
    back.position.set(0, 0.62, -0.35);
    group.add(back);
    return group;
  }

  if (itemId === 'chair_office') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.55), mainMat);
    seat.position.y = 0.48;
    group.add(seat);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), darkMat);
    stem.position.y = 0.24;
    group.add(stem);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.08), mainMat);
    back.position.set(0, 0.74, -0.24);
    group.add(back);
    return group;
  }

  if (itemId === 'table_wood' || itemId === 'desk_office') {
    const w = def?.size.w ?? 2.0;
    const d = def?.size.d ?? 1.0;
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), mainMat);
    top.position.y = 0.76;
    top.castShadow = true;
    group.add(top);
    for (const lx of [-w / 2 + 0.12, w / 2 - 0.12]) {
      for (const lz of [-d / 2 + 0.12, d / 2 - 0.12]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.75, 0.09), darkMat);
        leg.position.set(lx, 0.375, lz);
        group.add(leg);
      }
    }
    if (itemId === 'desk_office') {
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.06), darkMat);
      monitor.position.set(0, 1.08, -0.2);
      group.add(monitor);
    }
    return group;
  }

  if (itemId === 'bed_single' || itemId === 'bed_king') {
    const w = def?.size.w ?? 1.4;
    const d = def?.size.d ?? 2.1;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), woodMat);
    frame.position.y = 0.2;
    group.add(frame);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.22, d - 0.1), fabricMat);
    mattress.position.y = 0.42;
    group.add(mattress);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.23, d * 0.58), mainMat);
    blanket.position.set(0, 0.43, d * 0.18);
    group.add(blanket);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.14), woodMat);
    headboard.position.set(0, 0.55, -d / 2 + 0.07);
    group.add(headboard);
    return group;
  }

  if (itemId === 'shelf_storage') {
    for (const lx of [-0.85, 0.85]) {
      for (const lz of [-0.28, 0.28]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.05, 0.07), darkMat);
        post.position.set(lx, 1.025, lz);
        group.add(post);
      }
    }
    for (const sy of [0.25, 0.85, 1.45, 2.0]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.62), mainMat);
      board.position.y = sy;
      group.add(board);
    }
    return group;
  }

  if (itemId === 'wardrobe_classic' || itemId === 'safe_steel') {
    const w = def?.size.w ?? 1.2;
    const d = def?.size.d ?? 0.7;
    const h = def?.size.h ?? 1.8;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mainMat);
    box.position.y = h / 2;
    box.castShadow = true;
    group.add(box);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.8, roughness: 0.2 })
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(w * 0.2, h * 0.52, d / 2 + 0.04);
    group.add(handle);
    return group;
  }

  if (itemId === 'kitchen_unit') {
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.88, 0.8), mainMat);
    counter.position.y = 0.44;
    group.add(counter);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.84), darkMat);
    top.position.y = 0.91;
    group.add(top);
    const sink = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.03, 0.45),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.2 })
    );
    sink.position.set(-0.55, 0.95, 0);
    group.add(sink);
    return group;
  }

  if (itemId === 'tv_stand') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.48, 0.55), woodMat);
    stand.position.y = 0.24;
    group.add(stand);
    const tv = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.92, 0.08), darkMat);
    tv.position.set(0, 1.0, -0.05);
    group.add(tv);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.8),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.45 })
    );
    panel.position.set(0, 1.0, 0);
    group.add(panel);
    return group;
  }

  if (itemId === 'lamp_floor') {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.22, 1.5, 10), darkMat);
    stand.position.y = 0.75;
    group.add(stand);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 1.5 })
    );
    shade.position.y = 1.62;
    group.add(shade);
    return group;
  }

  if (itemId === 'rug_persian') {
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.04, 2.2),
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.96 })
    );
    rug.position.y = 0.02;
    group.add(rug);
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.045, 1.7),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.96 })
    );
    border.position.y = 0.024;
    group.add(border);
    return group;
  }

  const fallback = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mainMat);
  fallback.position.y = 0.5;
  group.add(fallback);
  return group;
}
