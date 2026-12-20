import * as THREE from 'three';
import {
  FURNITURE_CATALOG,
  HouseDef,
  InteriorStairDef,
  computePlantGrowthStatus,
  getSoilColor,
} from './housesData';
import { ProceduralTextures, addInkOutline } from './materials';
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
  getArchMaterials,
} from './architectureKit';
import { mergeStaticGroupByMaterial } from './meshOptimizer';
import type { PlacedFurniturePlant } from './types';

export interface HouseExteriorRig {
  group: THREE.Group;
  signMesh: THREE.Mesh | null;
  doorRing: THREE.Mesh;
  forSaleTex: THREE.CanvasTexture | null;
  ownedTex: THREE.CanvasTexture | null;
  lockedTex: THREE.CanvasTexture | null;
  glowMeshes: THREE.Mesh[];
  detailGroup: THREE.Group;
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
      ? '#059669'
      : status === 'available'
        ? '#f59e0b'
        : '#475569';
  const panelBg =
    status === 'owned'
      ? '#ecfdf5'
      : status === 'available'
        ? '#fffbeb'
        : '#f1f5f9';
  const badgeBg =
    status === 'owned'
      ? '#065f46'
      : status === 'available'
        ? '#0f172a'
        : '#334155';
  const badgeText =
    status === 'owned'
      ? 'IM BESITZ · BETRETEN'
      : status === 'available'
        ? 'ZU VERKAUFEN'
        : 'GEBIETSQUEST NÖTIG';

  // Vibrant comic frame background with diagonal halftone stripes
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = -256; i < 640; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 20, 0);
    ctx.lineTo(i - 100, 256);
    ctx.lineTo(i - 120, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Inner comic card with hard ink shadow
  ctx.fillStyle = '#09090b';
  ctx.fillRect(26, 26, 468, 212);
  ctx.fillStyle = panelBg;
  ctx.fillRect(18, 18, 468, 212);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 468, 212);

  // Header badge
  ctx.fillStyle = badgeBg;
  ctx.fillRect(26, 26, 452, 52);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(26, 78);
  ctx.lineTo(478, 78);
  ctx.stroke();

  ctx.fillStyle = status === 'available' ? '#fde047' : '#ffffff';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 252, 52);

  // House Name with subtle shadow
  const shortName = house.name.length > 26 ? `${house.name.slice(0, 25)}…` : house.name;
  ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#09090b';
  ctx.fillText(shortName, 254, 118);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(shortName, 252, 116);

  // Price & Specs
  const priceLabel =
    status === 'owned'
      ? `${house.livingAreaSqm} m² · ${house.floors} Etage(n)`
      : `$${house.price.toLocaleString('de-DE')}`;
  ctx.font = '900 36px "Plus Jakarta Sans", sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#09090b';
  ctx.strokeText(priceLabel, 252, 166);
  ctx.fillStyle = status === 'owned' ? '#10b981' : '#facc15';
  ctx.fillText(priceLabel, 252, 166);

  ctx.fillStyle = '#334155';
  ctx.font = '700 19px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${house.roomCount} Zimmer · ${house.lotSizeSqm} m² · [E] Öffnen`,
    252,
    208
  );

  // Outer comic ink border
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 246);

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

export function createHouseExteriorGroup(
  house: HouseDef,
  textures: ProceduralTextures,
  initialStatus: 'owned' | 'available' | 'locked'
): HouseExteriorRig {
  const group = new THREE.Group();
  const glowMeshes: THREE.Mesh[] = [];
  const mats = getArchMaterials(textures);

  // Architectural building sub-group centered at buildingCenter, rotated so local +Z is frontDir
  const archGroup = new THREE.Group();
  archGroup.position.set(house.buildingCenter.x, 0, house.buildingCenter.z);
  archGroup.rotation.y = frontDirToRotY(house.frontDir);
  group.add(archGroup);

  const detailGroup = new THREE.Group();
  detailGroup.userData.isArchDetail = true;
  archGroup.add(detailGroup);

  const isEw = house.frontDir === 'e' || house.frontDir === 'w';
  const lw = isEw ? house.buildingSize.d : house.buildingSize.w;
  const ld = isEw ? house.buildingSize.w : house.buildingSize.d;
  const lh = house.buildingSize.h;
  const style = house.exteriorStyle;

  const wallMat = new THREE.MeshToonMaterial({
    color: house.wallColor,
    gradientMap: textures.comicGradient,
    map:
      style === 'apartment_small' || style === 'family_garage' || style === 'industrial_loft'
        ? textures.brick
        : style === 'harbor_warehouse'
          ? textures.corrugated
          : textures.stucco,
  });
  const trimMat = new THREE.MeshToonMaterial({
    color:
      style === 'luxury_villa'
        ? '#facc15'
        : style === 'cartel_mansion'
          ? '#f59e0b'
          : '#f8fafc',
    gradientMap: textures.comicGradient,
  });
  const roofMat = new THREE.MeshToonMaterial({
    color: house.roofColor,
    gradientMap: textures.comicGradient,
    map:
      style === 'suburban_cottage' || style === 'family_garage' || style === 'cartel_mansion'
        ? textures.roofTiles
        : undefined,
  });
  const frameMat = new THREE.MeshToonMaterial({
    color: style === 'industrial_loft' || style === 'harbor_warehouse' ? '#1e293b' : '#f8fafc',
    gradientMap: textures.comicGradient,
  });

  // Stepped stone foundation plinth
  const plinthH = 0.52;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(lw + 0.65, plinthH, ld + 0.65),
    mats.stonePlinth
  );
  plinth.position.y = plinthH / 2;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  addInkOutline(plinth, 24);
  archGroup.add(plinth);

  const plinthCap = new THREE.Mesh(
    new THREE.BoxGeometry(lw + 0.78, 0.12, ld + 0.78),
    mats.trimCream
  );
  plinthCap.position.y = plinthH + 0.04;
  addInkOutline(plinthCap, 28);
  archGroup.add(plinthCap);

  // Main structure body
  const mainH =
    style === 'suburban_cottage' || style === 'family_garage'
      ? lh * 0.72
      : style === 'luxury_villa'
        ? lh * 0.68
        : lh;
  const body = new THREE.Mesh(new THREE.BoxGeometry(lw, mainH, ld), wallMat);
  body.position.y = plinthH + mainH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  addInkOutline(body, 22);
  archGroup.add(body);

  // Corner pilasters / quoins
  add3DCornerPilasters(
    archGroup,
    mats,
    lw,
    mainH,
    ld,
    plinthH,
    style === 'luxury_villa' || style === 'cartel_mansion'
      ? trimMat
      : style === 'industrial_loft' || style === 'harbor_warehouse'
        ? mats.darkMetal
        : mats.trimCream
  );

  // Mid-level horizontal cornice band on multi-floor homes
  if (mainH >= 6.8) {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(lw + 0.42, 0.24, ld + 0.42),
      style === 'luxury_villa' || style === 'cartel_mansion' ? trimMat : mats.trimCream
    );
    band.position.y = plinthH + mainH * 0.5;
    addInkOutline(band, 26);
    archGroup.add(band);
  }

  // Helper to populate real 3D recessed windows across all 4 walls
  const addAllSidesWindows = (opts: {
    rows: number;
    frontCols: number;
    sideCols: number;
    yStart: number;
    yStep: number;
    w?: number;
    h?: number;
    shutters?: boolean;
    shutterColor?: string;
    flowerBox?: boolean;
    skipFrontCenterGround?: boolean;
    skipFrontRightGround?: boolean;
  }) => {
    const ww = opts.w ?? 1.45;
    const wh = opts.h ?? 1.55;
    for (let r = 0; r < opts.rows; r++) {
      const wy = opts.yStart + r * opts.yStep;
      if (wy + wh * 0.5 + 0.35 > plinthH + mainH) continue;

      // Front (+Z) & Back (-Z)
      const fSpan = lw * 0.76;
      const fStep = opts.frontCols > 1 ? fSpan / (opts.frontCols - 1) : 0;
      for (let c = 0; c < opts.frontCols; c++) {
        const wx = opts.frontCols > 1 ? -fSpan / 2 + c * fStep : 0;
        const lit = (r + c + house.tier) % 3 === 0 ? 'warm' : (r + c) % 4 === 0 ? 'cool' : 'dark';
        // Back wall
        add3DWindow(archGroup, detailGroup, mats, {
          x: wx,
          y: wy,
          z: -ld / 2,
          rotY: Math.PI,
          w: ww,
          h: wh,
          lit,
          shutters: opts.shutters,
          shutterColor: opts.shutterColor,
          flowerBox: opts.flowerBox && r === 0,
          flowerSeed: c + r * 3 + house.tier,
          frameMat,
          glowMeshes,
        });
        // Front wall (leave room for door/garage)
        if (r === 0 && opts.skipFrontCenterGround && Math.abs(wx) < 2.2) continue;
        if (r === 0 && opts.skipFrontRightGround && wx > lw * 0.1) continue;
        if (r >= 1 && Math.abs(wx) < 2.0) continue; // room for balcony doors on upper floor
        add3DWindow(archGroup, detailGroup, mats, {
          x: wx,
          y: wy,
          z: ld / 2,
          w: ww,
          h: wh,
          lit: r === 0 ? 'warm' : lit,
          shutters: opts.shutters,
          shutterColor: opts.shutterColor,
          flowerBox: opts.flowerBox,
          flowerSeed: c + 2 + house.tier,
          frameMat,
          glowMeshes,
        });
      }

      // Left (-X) & Right (+X)
      const sSpan = ld * 0.68;
      const sStep = opts.sideCols > 1 ? sSpan / (opts.sideCols - 1) : 0;
      for (let c = 0; c < opts.sideCols; c++) {
        const wz = opts.sideCols > 1 ? -sSpan / 2 + c * sStep : 0;
        const lit = (r + c + 1) % 3 === 0 ? 'warm' : 'dark';
        for (const side of [-1, 1]) {
          add3DWindow(archGroup, detailGroup, mats, {
            x: side * (lw / 2),
            y: wy,
            z: wz,
            rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2,
            w: ww,
            h: wh,
            lit,
            shutters: opts.shutters && side === 1,
            shutterColor: opts.shutterColor,
            flowerBox: opts.flowerBox && r === 0 && side === 1,
            flowerSeed: c + house.tier + side,
            frameMat,
            glowMeshes,
          });
        }
      }
    }
  };

  // Style-specific 3D architecture
  const houseNumberLabel = String(10 + house.tier * 4);
  if (style === 'apartment_small') {
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(lw + 0.55, 0.56, ld + 0.55),
      roofMat
    );
    parapet.position.y = plinthH + mainH + 0.28;
    parapet.castShadow = true;
    addInkOutline(parapet, 24);
    archGroup.add(parapet);

    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(lw + 0.72, 0.16, ld + 0.72),
      mats.trimCream
    );
    roofCap.position.y = plinthH + mainH + 0.62;
    addInkOutline(roofCap, 26);
    archGroup.add(roofCap);

    // Rooftop skylight + AC unit
    const sky = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 2.0), mats.glassReflective);
    sky.position.set(lw * 0.18, plinthH + mainH + 0.75, -ld * 0.12);
    addInkOutline(sky, 26);
    archGroup.add(sky);
    add3DAcUnit(detailGroup, mats, -lw * 0.25, plinthH + mainH + 0.85, -ld * 0.2);

    // Gutters & downspouts
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH, side: 1 });
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH, side: -1 });

    // Compact rear/side balcony + striped entrance awning
    add3DBalcony(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH + 2.8,
      z: -ld / 2,
      rotY: Math.PI,
      w: 3.4,
      d: 1.25,
      railStyle: 'metal',
      withPlanter: true,
      flowerSeed: 3,
      glowMeshes,
    });
    add3DAcUnit(detailGroup, mats, lw / 2 + 0.24, plinthH + 2.6, ld * 0.22, Math.PI / 2);

    addAllSidesWindows({
      rows: 1,
      frontCols: 3,
      sideCols: 2,
      yStart: plinthH + 2.2,
      yStep: 3.0,
      w: 1.35,
      h: 1.5,
      shutters: true,
      shutterColor: house.accentColor,
      flowerBox: true,
      skipFrontCenterGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: house.accentColor,
      canopyColor: house.accentColor,
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
    add3DYardProps(detailGroup, mats, textures, {
      w: lw * 0.88,
      dFront: 2.35,
      zStart: ld / 2 + 0.15,
      fenceStyle: 'iron',
      hasMailbox: true,
      hasTrashBin: true,
      seed: 1,
      glowMeshes,
    });
  } else if (style === 'suburban_cottage') {
    const roofH = lh * 0.42;
    add3DHipRoof(archGroup, mats, {
      w: lw,
      d: ld,
      yBase: plinthH + mainH,
      roofH,
      roofMat,
      fasciaColor: '#f8fafc',
    });
    add3DChimney(archGroup, mats, textures, -lw * 0.28, plinthH + mainH + 0.4, -ld * 0.2, 3.2);
    add3DDormer(archGroup, mats, {
      x: -lw * 0.24,
      y: plinthH + mainH + 1.25,
      z: ld * 0.34,
      roofMat,
      wallColor: house.wallColor,
      glowMeshes,
    });
    add3DDormer(archGroup, mats, {
      x: lw * 0.24,
      y: plinthH + mainH + 1.25,
      z: ld * 0.34,
      roofMat,
      wallColor: house.wallColor,
      glowMeshes,
    });
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH + 0.08, side: 1 });

    // Cozy covered wooden front veranda/porch
    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, plinthH + 0.06, 2.3),
      mats.wood
    );
    porchDeck.position.set(0, (plinthH + 0.06) / 2, ld / 2 + 1.15);
    porchDeck.receiveShadow = true;
    addInkOutline(porchDeck, 24);
    archGroup.add(porchDeck);

    // Porch wood railings flanking entrance
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.12), mats.trimWhite);
      rail.position.set(side * 1.95, plinthH + 0.95, ld / 2 + 2.2);
      archGroup.add(rail);
      for (let i = 0; i < 4; i++) {
        const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), mats.trimWhite);
        bal.position.set(side * (1.2 + i * 0.48), plinthH + 0.5, ld / 2 + 2.2);
        archGroup.add(bal);
      }
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, 0.24), mats.trimWhite);
      post.position.set(side * 2.65, plinthH + 1.4, ld / 2 + 2.1);
      post.castShadow = true;
      addInkOutline(post, 26);
      archGroup.add(post);
    }
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.26, 2.65), roofMat);
    porchRoof.position.set(0, plinthH + 2.95, ld / 2 + 1.2);
    porchRoof.rotation.x = 0.14;
    porchRoof.castShadow = true;
    addInkOutline(porchRoof, 24);
    archGroup.add(porchRoof);

    // Rear bay window
    add3DBayWindow(archGroup, mats, {
      x: 0,
      y: plinthH + 1.8,
      z: -ld / 2,
      rotY: Math.PI,
      wallColor: house.wallColor,
      roofColor: house.roofColor,
      glowMeshes,
    });

    addAllSidesWindows({
      rows: 1,
      frontCols: 3,
      sideCols: 2,
      yStart: plinthH + 2.0,
      yStep: 3.0,
      w: 1.4,
      h: 1.5,
      shutters: true,
      shutterColor: '#166534',
      flowerBox: true,
      skipFrontCenterGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#b45309',
      withCanopy: false,
      withSteps: false,
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
    add3DYardProps(detailGroup, mats, textures, {
      w: lw * 0.92,
      dFront: 2.8,
      zStart: ld / 2 + 2.25,
      fenceStyle: 'picket',
      hasMailbox: true,
      hasPathLamp: true,
      hasSeating: true,
      seed: 4,
      glowMeshes,
    });
  } else if (style === 'townhouse_modern') {
    // Crisp overhanging flat roof cornice + wood fascia accent
    const roofOver = new THREE.Mesh(
      new THREE.BoxGeometry(lw + 0.9, 0.42, ld + 0.9),
      mats.trimWhite
    );
    roofOver.position.y = plinthH + mainH + 0.21;
    roofOver.castShadow = true;
    addInkOutline(roofOver, 24);
    archGroup.add(roofOver);

    const woodClad = new THREE.Mesh(
      new THREE.BoxGeometry(lw * 0.34, mainH * 0.92, 0.24),
      mats.wood
    );
    woodClad.position.set(-lw * 0.32, plinthH + mainH * 0.5, ld / 2 + 0.08);
    addInkOutline(woodClad, 26);
    archGroup.add(woodClad);

    // Wide protruding glass balcony with partial pergola roof
    add3DBalcony(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH + mainH * 0.49,
      z: ld / 2,
      w: lw * 0.62,
      d: 1.85,
      railStyle: 'glass',
      withRoof: true,
      roofColor: '#1e293b',
      withPlanter: true,
      withSeating: true,
      flowerSeed: 6,
      glowMeshes,
    });
    // Rear upper glass balcony
    add3DBalcony(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH + mainH * 0.49,
      z: -ld / 2,
      rotY: Math.PI,
      w: lw * 0.48,
      d: 1.45,
      railStyle: 'glass',
      withPlanter: true,
      flowerSeed: 8,
      glowMeshes,
    });

    // Rooftop skylight + AC units
    const sky = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.45, 0.45, ld * 0.32), mats.glassReflective);
    sky.position.set(0, plinthH + mainH + 0.62, 0);
    addInkOutline(sky, 26);
    archGroup.add(sky);
    add3DAcUnit(detailGroup, mats, lw * 0.3, plinthH + mainH + 0.72, -ld * 0.25);
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH, side: -1 });

    addAllSidesWindows({
      rows: 2,
      frontCols: 4,
      sideCols: 3,
      yStart: plinthH + 2.0,
      yStep: 3.9,
      w: 1.65,
      h: 1.85,
      skipFrontCenterGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#0f172a',
      canopyColor: '#0ea5e9',
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
    add3DYardProps(detailGroup, mats, textures, {
      w: lw * 0.9,
      dFront: 2.35,
      zStart: ld / 2 + 0.15,
      fenceStyle: 'hedge',
      hasPathLamp: true,
      hasMailbox: true,
      seed: 9,
      glowMeshes,
    });
  } else if (style === 'family_garage') {
    const roofH = lh * 0.38;
    add3DHipRoof(archGroup, mats, {
      w: lw,
      d: ld,
      yBase: plinthH + mainH,
      roofH,
      roofMat,
    });
    add3DChimney(archGroup, mats, textures, -lw * 0.3, plinthH + mainH + 0.4, -ld * 0.16, 3.3);
    add3DDormer(archGroup, mats, {
      x: -lw * 0.22,
      y: plinthH + mainH + 1.35,
      z: ld * 0.34,
      roofMat,
      wallColor: house.wallColor,
      glowMeshes,
    });
    add3DDormer(archGroup, mats, {
      x: lw * 0.22,
      y: plinthH + mainH + 1.35,
      z: ld * 0.34,
      roofMat,
      wallColor: house.wallColor,
      glowMeshes,
    });

    // Attached right-side 3D garage wing + driveway apron
    add3DGarage(archGroup, mats, textures, {
      x: lw / 2 + 2.55,
      z: 0.4,
      w: 5.1,
      h: 3.4,
      d: 7.4,
      wallColor: house.wallColor,
      roofColor: house.roofColor,
      glowMeshes,
    });

    // Upper floor front balcony with timber railings
    add3DBalcony(archGroup, detailGroup, mats, {
      x: -lw * 0.18,
      y: plinthH + mainH * 0.5,
      z: ld / 2,
      w: 4.8,
      d: 1.65,
      railStyle: 'wood',
      withRoof: true,
      roofColor: house.roofColor,
      withPlanter: true,
      withSeating: true,
      flowerSeed: 5,
      glowMeshes,
    });

    // Side bay window
    add3DBayWindow(archGroup, mats, {
      x: -lw / 2,
      y: plinthH + 2.0,
      z: 0,
      rotY: -Math.PI / 2,
      wallColor: house.wallColor,
      roofColor: house.roofColor,
      glowMeshes,
    });

    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH + 0.08, side: -1 });

    addAllSidesWindows({
      rows: 2,
      frontCols: 4,
      sideCols: 3,
      yStart: plinthH + 2.0,
      yStep: 3.5,
      w: 1.45,
      h: 1.55,
      shutters: true,
      shutterColor: '#1e3a8a',
      flowerBox: true,
      skipFrontCenterGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#7c2d12',
      canopyColor: house.roofColor,
      withColumns: true,
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
    add3DYardProps(detailGroup, mats, textures, {
      w: lw * 0.9,
      dFront: 2.8,
      zStart: ld / 2 + 0.2,
      fenceStyle: 'picket',
      hasMailbox: true,
      hasTrashBin: true,
      hasPathLamp: true,
      seed: 12,
      glowMeshes,
    });
  } else if (style === 'harbor_warehouse') {
    // 3 sawtooth industrial skylight ridges
    for (const sx of [-lw * 0.28, 0, lw * 0.28]) {
      const ridge = new THREE.Mesh(
        new THREE.BoxGeometry(lw * 0.24, 1.55, ld * 0.94),
        roofMat
      );
      ridge.position.set(sx, plinthH + mainH + 0.77, 0);
      ridge.castShadow = true;
      addInkOutline(ridge, 24);
      archGroup.add(ridge);
      const skylight = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.9, ld * 0.86),
        mats.glassCoolLit
      );
      skylight.position.set(sx + lw * 0.12, plinthH + mainH + 0.9, 0);
      archGroup.add(skylight);
    }

    // Steel exterior I-beams
    for (const bx of [-lw * 0.45, -lw * 0.16, lw * 0.16, lw * 0.45]) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, mainH, ld + 0.42),
        mats.darkMetal
      );
      rib.position.set(bx, plinthH + mainH / 2, 0);
      archGroup.add(rib);
    }

    // Huge roll-up cargo door with loading canopy & safety bollards
    const cargoFrame = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.8, 0.32), mats.darkMetal);
    cargoFrame.position.set(lw * 0.24, plinthH + 2.4, ld / 2 + 0.08);
    archGroup.add(cargoFrame);
    const cargoDoor = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 4.4, 0.24),
      new THREE.MeshToonMaterial({
        color: '#0ea5e9',
        map: textures.corrugated,
        gradientMap: textures.comicGradient,
      })
    );
    cargoDoor.position.set(lw * 0.24, plinthH + 2.2, ld / 2 + 0.16);
    addInkOutline(cargoDoor, 24);
    archGroup.add(cargoDoor);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 2.2), mats.darkMetal);
    canopy.position.set(lw * 0.24, plinthH + 4.9, ld / 2 + 1.05);
    canopy.castShadow = true;
    addInkOutline(canopy, 24);
    archGroup.add(canopy);
    for (const ox of [-3.1, 3.1]) {
      const bollard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 1.05, 8),
        new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: textures.comicGradient })
      );
      bollard.position.set(lw * 0.24 + ox, 0.52, ld / 2 + 1.4);
      detailGroup.add(bollard);
    }

    // Industrial office balcony & rooftop AC
    add3DBalcony(archGroup, detailGroup, mats, {
      x: -lw * 0.22,
      y: plinthH + 5.8,
      z: ld / 2,
      w: 5.2,
      d: 1.5,
      railStyle: 'metal',
      glowMeshes,
    });
    add3DAcUnit(detailGroup, mats, -lw * 0.25, plinthH + mainH + 1.9, -ld * 0.2);
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH, side: -1 });

    addAllSidesWindows({
      rows: 2,
      frontCols: 4,
      sideCols: 4,
      yStart: plinthH + 2.8,
      yStep: 4.1,
      w: 2.1,
      h: 1.65,
      skipFrontCenterGround: true,
      skipFrontRightGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#0284c7',
      canopyColor: '#1e293b',
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
  } else if (style === 'industrial_loft') {
    // Bold exterior brick + steel frame loft ribs + rooftop deck
    for (let rx = -lw * 0.44; rx <= lw * 0.44 + 0.1; rx += lw * 0.22) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, mainH, ld + 0.48), mats.darkMetal);
      rib.position.set(rx, plinthH + mainH / 2, 0);
      archGroup.add(rib);
    }
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.7, 0.55, ld + 0.7), mats.darkMetal);
    cornice.position.y = plinthH + mainH + 0.27;
    addInkOutline(cornice, 24);
    archGroup.add(cornice);

    // Tall brick smokestack with steel bands
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.92, 5.2, 10),
      mats.darkMetal
    );
    stack.position.set(-lw * 0.34, plinthH + mainH + 2.6, -ld * 0.28);
    stack.castShadow = true;
    addInkOutline(stack, 28);
    archGroup.add(stack);

    // Rooftop penthouse pergola lounge
    const pRoom = new THREE.Mesh(
      new THREE.BoxGeometry(lw * 0.42, 3.0, ld * 0.38),
      mats.stonePlinth
    );
    pRoom.position.set(lw * 0.18, plinthH + mainH + 1.5, -ld * 0.16);
    pRoom.castShadow = true;
    addInkOutline(pRoom, 24);
    archGroup.add(pRoom);

    // Dual metal balconies (fire-escape style)
    for (const bx of [-lw * 0.25, lw * 0.25]) {
      add3DBalcony(archGroup, detailGroup, mats, {
        x: bx,
        y: plinthH + mainH * 0.52,
        z: ld / 2,
        w: 4.8,
        d: 1.55,
        railStyle: 'metal',
        withSupports: true,
        withPlanter: true,
        flowerSeed: bx > 0 ? 11 : 13,
        glowMeshes,
      });
    }
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH, side: 1 });
    add3DAcUnit(detailGroup, mats, -lw * 0.12, plinthH + mainH + 0.85, ld * 0.18);

    addAllSidesWindows({
      rows: 2,
      frontCols: 5,
      sideCols: 4,
      yStart: plinthH + 2.6,
      yStep: 4.8,
      w: 2.0,
      h: 2.6,
      skipFrontCenterGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#b45309',
      canopyColor: '#1e293b',
      w: 1.9,
      h: 2.8,
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
  } else if (style === 'cartel_mansion') {
    // Grand stepped hacienda hipped roof with terracotta dormers & twin chimneys
    add3DHipRoof(archGroup, mats, {
      w: lw,
      d: ld,
      yBase: plinthH + mainH,
      roofH: 4.4,
      roofMat,
      fasciaColor: '#f59e0b',
    });
    add3DChimney(archGroup, mats, textures, -lw * 0.34, plinthH + mainH + 0.4, -ld * 0.2, 4.4);
    add3DChimney(archGroup, mats, textures, lw * 0.34, plinthH + mainH + 0.4, -ld * 0.2, 4.4);
    for (const dx of [-lw * 0.26, 0, lw * 0.26]) {
      add3DDormer(archGroup, mats, {
        x: dx,
        y: plinthH + mainH + 1.65,
        z: ld * 0.32,
        roofMat,
        wallColor: house.wallColor,
        glowMeshes,
      });
    }

    // Grand double-column portico entrance
    const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.55, 3.4), trimMat);
    porticoRoof.position.set(0, plinthH + 4.9, ld / 2 + 1.6);
    porticoRoof.castShadow = true;
    addInkOutline(porticoRoof, 24);
    archGroup.add(porticoRoof);
    for (const px of [-3.4, -1.7, 1.7, 3.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 4.8, 10), trimMat);
      col.position.set(px, plinthH + 2.4, ld / 2 + 2.8);
      col.castShadow = true;
      addInkOutline(col, 28);
      archGroup.add(col);
    }

    // Upper central grand balcony + flanking side balconies
    add3DBalcony(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH + 5.2,
      z: ld / 2,
      w: 7.4,
      d: 2.1,
      railStyle: 'metal',
      withPlanter: true,
      withSeating: true,
      flowerSeed: 1,
      glowMeshes,
    });
    for (const side of [-1, 1]) {
      add3DBalcony(archGroup, detailGroup, mats, {
        x: side * (lw / 2),
        y: plinthH + mainH * 0.5,
        z: 0,
        rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2,
        w: 5.4,
        d: 1.65,
        railStyle: 'metal',
        withRoof: true,
        roofColor: house.roofColor,
        withPlanter: true,
        flowerSeed: 4 + side,
        glowMeshes,
      });
    }
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH + 0.1, side: 1 });
    add3DGutterAndDownspout(detailGroup, mats, { w: lw, d: ld, yRoof: plinthH + mainH + 0.1, side: -1 });

    addAllSidesWindows({
      rows: 2,
      frontCols: 5,
      sideCols: 4,
      yStart: plinthH + 2.2,
      yStep: 5.2,
      w: 1.75,
      h: 2.2,
      shutters: true,
      shutterColor: '#7c2d12',
      flowerBox: true,
      skipFrontCenterGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#451a03',
      w: 2.2,
      h: 3.1,
      withCanopy: false,
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
    add3DYardProps(detailGroup, mats, textures, {
      w: lw * 0.88,
      dFront: 2.8,
      zStart: ld / 2 + 2.9,
      fenceStyle: 'stone',
      hasPathLamp: true,
      seed: 15,
      glowMeshes,
    });
  } else if (style === 'luxury_villa') {
    // Tiered 3-story modernist luxury villa with cantilevered penthouse & pergola
    const pentH = lh * 0.38;
    const pentW = lw * 0.66;
    const pentD = ld * 0.68;
    const topPenthouse = new THREE.Mesh(
      new THREE.BoxGeometry(pentW, pentH, pentD),
      wallMat
    );
    topPenthouse.position.set(-lw * 0.08, plinthH + mainH + pentH / 2, -ld * 0.08);
    topPenthouse.castShadow = true;
    topPenthouse.receiveShadow = true;
    addInkOutline(topPenthouse, 22);
    archGroup.add(topPenthouse);

    const pentRoof = new THREE.Mesh(
      new THREE.BoxGeometry(pentW + 1.8, 0.45, pentD + 1.8),
      mats.trimWhite
    );
    pentRoof.position.set(-lw * 0.08, plinthH + mainH + pentH + 0.22, -ld * 0.08);
    pentRoof.castShadow = true;
    addInkOutline(pentRoof, 22);
    archGroup.add(pentRoof);

    // Sleek gold architectural cornice bands
    for (const bandY of [plinthH + mainH * 0.48, plinthH + mainH]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.9, 0.34, ld + 0.9), trimMat);
      band.position.y = bandY;
      addInkOutline(band, 24);
      archGroup.add(band);
    }

    // Double glass garage wing integrated right
    add3DGarage(archGroup, mats, textures, {
      x: lw * 0.28,
      z: ld / 2 - 1.5,
      w: 6.8,
      h: 3.5,
      d: 3.6,
      wallColor: house.wallColor,
      roofColor: '#1e293b',
      double: true,
      glowMeshes,
    });

    // Panoramic cantilevered glass balconies on 2nd and 3rd floors
    add3DBalcony(archGroup, detailGroup, mats, {
      x: -lw * 0.14,
      y: plinthH + mainH * 0.48,
      z: ld / 2,
      w: lw * 0.56,
      d: 2.35,
      railStyle: 'glass',
      withRoof: true,
      roofColor: '#f8fafc',
      withPlanter: true,
      withSeating: true,
      flowerSeed: 2,
      glowMeshes,
    });
    add3DBalcony(archGroup, detailGroup, mats, {
      x: -lw * 0.08,
      y: plinthH + mainH + 0.18,
      z: pentD / 2 - ld * 0.08,
      w: pentW * 0.85,
      d: 2.2,
      railStyle: 'glass',
      withSeating: true,
      withPlanter: true,
      flowerSeed: 10,
      glowMeshes,
    });
    add3DBalcony(archGroup, detailGroup, mats, {
      x: -lw / 2,
      y: plinthH + mainH * 0.48,
      z: 0,
      rotY: -Math.PI / 2,
      w: 7.4,
      d: 2.0,
      railStyle: 'glass',
      withPlanter: true,
      flowerSeed: 14,
      glowMeshes,
    });

    // Sparkling turquoise infinity pool deck on left wing with 2 loungers & umbrella
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 0.28, 12.2),
      mats.trimWhite
    );
    deck.position.set(-lw / 2 - 4.4, 0.14, 0);
    deck.receiveShadow = true;
    addInkOutline(deck, 26);
    archGroup.add(deck);
    const pool = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.22, 9.2),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        roughness: 0.1,
        metalness: 0.15,
        emissive: '#0284c7',
        emissiveIntensity: 0.42,
      })
    );
    pool.position.set(-lw / 2 - 4.4, 0.21, 0);
    archGroup.add(pool);

    // Sun loungers + poolside parasol inside LOD detail group
    for (const lz of [-2.4, 0.4]) {
      const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 2.05), mats.wood);
      lounger.position.set(-lw / 2 - 7.3, 0.42, lz);
      addInkOutline(lounger, 28);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 1.9), mats.trimCream);
      cushion.position.set(-lw / 2 - 7.3, 0.62, lz);
      detailGroup.add(lounger, cushion);
    }
    const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), mats.darkMetal);
    pPole.position.set(-lw / 2 - 7.3, 1.45, -1.0);
    const pTop = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 0.62, 8),
      new THREE.MeshToonMaterial({ color: '#0ea5e9', gradientMap: textures.comicGradient })
    );
    pTop.position.set(-lw / 2 - 7.3, 2.65, -1.0);
    addInkOutline(pTop, 28);
    detailGroup.add(pPole, pTop);

    // Large penthouse glass windows
    for (const wx of [-pentW * 0.28, 0, pentW * 0.28]) {
      add3DWindow(archGroup, detailGroup, mats, {
        x: -lw * 0.08 + wx,
        y: plinthH + mainH + pentH * 0.46,
        z: pentD / 2 - ld * 0.08,
        w: 2.8,
        h: 2.6,
        lit: 'warm',
        glowMeshes,
      });
    }

    addAllSidesWindows({
      rows: 2,
      frontCols: 5,
      sideCols: 4,
      yStart: plinthH + 2.2,
      yStep: 4.8,
      w: 2.25,
      h: 2.5,
      skipFrontCenterGround: true,
      skipFrontRightGround: true,
    });
    add3DEntranceDoor(archGroup, detailGroup, mats, {
      x: 0,
      y: plinthH,
      z: ld / 2,
      doorColor: '#0f172a',
      canopyColor: '#facc15',
      withColumns: true,
      w: 2.3,
      h: 3.1,
      houseNumber: houseNumberLabel,
      glowMeshes,
    });
    add3DYardProps(detailGroup, mats, textures, {
      w: lw * 0.85,
      dFront: 2.75,
      zStart: ld / 2 + 0.25,
      fenceStyle: 'hedge',
      hasPathLamp: true,
      seed: 18,
      glowMeshes,
    });
  }

  // Interactive Door Beacon Ring at doorPos
  const doorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.4, 28),
    new THREE.MeshBasicMaterial({
      color: initialStatus === 'owned' ? '#10b981' : initialStatus === 'available' ? '#f59e0b' : '#94a3b8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );
  doorRing.rotation.x = -Math.PI / 2;
  doorRing.position.set(house.doorPos.x, 0.058, house.doorPos.z);
  group.add(doorRing);

  // 3D "ZU VERKAUFEN" / "IM BESITZ" Real-Estate Sign Post at house.signPos (never for starter house!)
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
    const signMat = new THREE.MeshToonMaterial({
      map: initialTex,
      gradientMap: textures.comicGradient,
      emissive: '#ffffff',
      emissiveMap: initialTex,
      emissiveIntensity: 0.18,
    });
    signMesh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 0.14), signMat);
    signMesh.position.set(0, 1.85, 0);
    signMesh.castShadow = true;
    addInkOutline(signMesh, 22);
    signGroup.add(signMesh);
  }

  mergeStaticGroupByMaterial(archGroup, new Set([detailGroup]));
  mergeStaticGroupByMaterial(detailGroup);

  return { group, signMesh, doorRing, forSaleTex, ownedTex, lockedTex, glowMeshes, detailGroup };
}

export function updateHouseExteriorRigStatus(
  rig: HouseExteriorRig,
  status: 'owned' | 'available' | 'locked'
): void {
  if (rig.signMesh) {
    const mat = rig.signMesh.material as THREE.MeshStandardMaterial | THREE.MeshToonMaterial;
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

export function createFurnitureMesh(
  itemId: string,
  plant?: PlacedFurniturePlant,
  soilItemId?: string
): THREE.Group {
  const def = FURNITURE_CATALOG[itemId];
  const group = new THREE.Group();
  const baseColor = def?.color ?? '#64748b';
  const mainMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.65, metalness: 0.12 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.72 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.9 });

  if (def?.isPot) {
    const isHydro = itemId === 'pot_hydro' || itemId === 'pot_hydro_shop';
    const isContainer = itemId === 'topf_container';
    const isSmall = itemId === 'topf_klein';
    const potTopR = isContainer ? 0.5 : isSmall ? 0.31 : isHydro ? 0.44 : 0.4;
    const potBotR = potTopR * 0.72;
    const potH = isContainer ? 0.62 : isSmall ? 0.44 : isHydro ? 0.58 : 0.54;
    const potColor =
      isHydro
        ? '#0f172a'
        : isContainer
          ? '#1e293b'
          : itemId === 'topf_keramik'
            ? '#2563eb'
            : itemId === 'topf_kunststoff'
              ? '#475569'
              : baseColor;

    const potBody = new THREE.Mesh(
      new THREE.CylinderGeometry(potTopR, potBotR, potH, isContainer ? 8 : 14),
      new THREE.MeshStandardMaterial({
        color: potColor,
        roughness: isHydro || itemId === 'topf_keramik' ? 0.28 : 0.78,
        metalness: isHydro || isContainer ? 0.48 : 0.06,
      })
    );
    potBody.position.y = potH / 2;
    potBody.castShadow = true;
    potBody.receiveShadow = true;
    group.add(potBody);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(potTopR + 0.045, potTopR + 0.025, 0.085, isContainer ? 8 : 14),
      isHydro
        ? new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#06b6d4', emissiveIntensity: 0.55 })
        : mainMat
    );
    rim.position.y = potH;
    rim.castShadow = true;
    group.add(rim);

    // Saucer base for clean grounded look
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(potBotR + 0.08, potBotR + 0.1, 0.05, isContainer ? 8 : 14),
      darkMat
    );
    saucer.position.y = 0.025;
    group.add(saucer);

    const hasSoil = Boolean(soilItemId || plant);
    if (hasSoil) {
      const soilMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(potTopR - 0.03, potTopR - 0.05, 0.07, isContainer ? 8 : 12),
        new THREE.MeshStandardMaterial({ color: getSoilColor(soilItemId), roughness: 0.96 })
      );
      soilMesh.position.y = potH - 0.015;
      group.add(soilMesh);

      // Subtle textured soil mound granules
      for (let g = 0; g < 5; g++) {
        const ang = (g / 5) * Math.PI * 2 + 0.4;
        const clod = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.055, 0),
          new THREE.MeshStandardMaterial({ color: getSoilColor(soilItemId), roughness: 1 })
        );
        clod.position.set(Math.cos(ang) * (potTopR * 0.48), potH + 0.025, Math.sin(ang) * (potTopR * 0.48));
        group.add(clod);
      }
    } else {
      // Empty dark hollow interior so players clearly see soil is still needed
      const hollow = new THREE.Mesh(
        new THREE.CylinderGeometry(potTopR - 0.04, potTopR - 0.06, 0.03, isContainer ? 8 : 12),
        new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.98 })
      );
      hollow.position.y = potH - 0.06;
      group.add(hollow);
    }

    if (isHydro) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), darkMat);
      pole.position.set(0, potH + 0.45, -potTopR + 0.04);
      group.add(pole);
      const lampBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.07, 0.22),
        new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#c084fc', emissiveIntensity: 1.5 })
      );
      lampBar.position.set(0, potH + 0.98, -0.08);
      group.add(lampBar);
    }

    if (plant) {
      const status = computePlantGrowthStatus(plant, Date.now());
      const seedCfg = status.seedCfg;
      const stage = status.stageIndex; // 1: Klein (0-33%), 2: Mittel (34-66%), 3: Fast ausgewachsen (67-99%), 4: 100%
      const leafColor = seedCfg?.leafColor ?? '#16a34a';
      const budColor = seedCfg?.budColor ?? '#fde047';
      const canonicalId = seedCfg?.seedId ?? plant.seedId;
      const leafMat = new THREE.MeshStandardMaterial({
        color: stage >= 4 ? '#22c55e' : leafColor,
        roughness: 0.68,
      });
      const stemMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.85 });
      const budMat = new THREE.MeshStandardMaterial({
        color: budColor,
        emissive: budColor,
        emissiveIntensity: stage >= 4 ? 0.85 : 0.22,
        roughness: 0.35,
      });

      const baseY = potH + 0.02;
      // Distinct species height & silhouette
      const speciesTall = canonicalId === 'samen_blue_dream' || canonicalId === 'samen_purple_haze' ? 1.12 : canonicalId === 'samen_gorilla_glue' ? 1.05 : 0.94;
      const stemH =
        (stage === 1 ? 0.24 : stage === 2 ? 0.48 : stage === 3 ? 0.72 : 0.86) * speciesTall;
      const stemR = stage === 1 ? 0.022 : stage === 2 ? 0.032 : 0.044;

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(stemR * 0.7, stemR, stemH, 7), stemMat);
      stem.position.y = baseY + stemH / 2;
      stem.castShadow = true;
      group.add(stem);

      // Stage 1: Klein (0–33%) — tiny sprout with 3 baby leaves
      const leafCount = stage === 1 ? 3 : stage === 2 ? 6 : stage === 3 ? 9 : 12;
      const leafSize = stage === 1 ? 0.12 : stage === 2 ? 0.2 : stage === 3 ? 0.26 : 0.3;
      const tiers = stage === 1 ? 1 : stage === 2 ? 2 : 3;

      for (let t = 0; t < tiers; t++) {
        const tierFrac = tiers === 1 ? 0.85 : 0.38 + (t / (tiers - 1)) * 0.56;
        const perTier = Math.max(3, Math.round(leafCount / tiers));
        const tierScale = 1 - t * 0.18;
        for (let i = 0; i < perTier; i++) {
          const ang = (i / perTier) * Math.PI * 2 + t * 0.65;
          let leafGeo: THREE.BufferGeometry;
          if (canonicalId === 'samen_sour_diesel' || canonicalId === 'samen_blue_dream') {
            leafGeo = new THREE.ConeGeometry(0.08 * tierScale + leafSize * 0.18, leafSize * 1.15 * tierScale, 5);
          } else if (canonicalId === 'samen_purple_haze') {
            leafGeo = new THREE.OctahedronGeometry(leafSize * 0.55 * tierScale, 0);
          } else if (canonicalId === 'samen_white_widow') {
            leafGeo = new THREE.DodecahedronGeometry(leafSize * 0.45 * tierScale, 0);
          } else {
            leafGeo = new THREE.ConeGeometry(0.11 * tierScale + leafSize * 0.22, leafSize * tierScale, 5);
          }
          const leaf = new THREE.Mesh(leafGeo, leafMat);
          const dist = (0.09 + leafSize * 0.34) * tierScale;
          leaf.position.set(
            Math.cos(ang) * dist,
            baseY + stemH * tierFrac,
            Math.sin(ang) * dist
          );
          leaf.rotation.z = -Math.cos(ang) * 0.82;
          leaf.rotation.x = Math.sin(ang) * 0.82;
          leaf.castShadow = true;
          group.add(leaf);
        }
      }

      // Stage 2+: side branches for visible structural growth
      if (stage >= 2) {
        const branchCount = stage === 2 ? 2 : 4;
        for (let b = 0; b < branchCount; b++) {
          const ang = (b / branchCount) * Math.PI * 2 + 0.3;
          const bLen = (stage === 2 ? 0.2 : 0.28) * speciesTall;
          const br = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, bLen, 5), stemMat);
          br.position.set(
            Math.cos(ang) * (bLen * 0.38),
            baseY + stemH * (0.48 + (b % 2) * 0.2),
            Math.sin(ang) * (bLen * 0.38)
          );
          br.rotation.z = -Math.cos(ang) * 0.95;
          br.rotation.x = Math.sin(ang) * 0.95;
          group.add(br);
        }
      }

      // Stage 3: Fast ausgewachsen (67–99%) — emerging small unripe buds
      if (stage === 3) {
        const budGeo = new THREE.SphereGeometry(0.055, 7, 7);
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const miniBud = new THREE.Mesh(budGeo, budMat);
          miniBud.position.set(
            Math.cos(ang) * 0.17,
            baseY + stemH * (0.68 + (i % 2) * 0.14),
            Math.sin(ang) * 0.17
          );
          group.add(miniBud);
        }
        const topTip = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), budMat);
        topTip.position.y = baseY + stemH + 0.04;
        group.add(topTip);
      }

      // Stage 4: Vollständig ausgewachsen (100%) — all matching fruits clearly visible + harvest ring
      if (stage === 4) {
        const totalFruits = Math.max(4, Math.min(8, plant.yieldQty || 5));
        for (let i = 0; i < totalFruits; i++) {
          const ang = (i / totalFruits) * Math.PI * 2;
          const ringR = i === 0 ? 0 : 0.22 + (i % 2) * 0.06;
          const fy = i === 0 ? baseY + stemH + 0.09 : baseY + stemH * (0.58 + (i % 3) * 0.16);
          const fruitGeo =
            canonicalId === 'samen_gorilla_glue'
              ? new THREE.OctahedronGeometry(0.095, 0)
              : canonicalId === 'samen_white_widow'
                ? new THREE.IcosahedronGeometry(0.088, 0)
                : canonicalId === 'samen_blue_dream'
                  ? new THREE.SphereGeometry(0.09, 10, 10)
                  : new THREE.DodecahedronGeometry(0.085, 0);
          const fruit = new THREE.Mesh(fruitGeo, budMat);
          fruit.position.set(Math.cos(ang) * ringR, fy, Math.sin(ang) * ringR);
          group.add(fruit);
        }

        const harvestRing = new THREE.Mesh(
          new THREE.RingGeometry(potTopR + 0.06, potTopR + 0.15, 24),
          new THREE.MeshBasicMaterial({
            color: '#4ade80',
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        harvestRing.rotation.x = -Math.PI / 2;
        harvestRing.position.y = 0.03;
        group.add(harvestRing);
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
