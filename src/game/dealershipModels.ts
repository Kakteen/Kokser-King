import * as THREE from 'three';
import { addInkOutline, createComicGradientMap } from './materials';
import {
  DEALERSHIP_CONFIG,
  VEHICLE_CATALOG,
  normalizeCatalogModel,
  type LegacyVehicleModelType,
  type VehicleModelType,
} from './vehiclesData';
import { createCharacterRig, createNameplateSprite, type CharacterRig } from './models';
import { mergeStaticGroupByMaterial } from './meshOptimizer';

export interface DetailedVehicleRig {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  headlights: THREE.Mesh[];
  paintMaterials: THREE.MeshToonMaterial[];
  labelSprite: THREE.Sprite | null;
  spawnScale: number;
}

let _cachedVehicleGrad: THREE.DataTexture | null = null;
function getVehicleGrad(): THREE.DataTexture {
  if (!_cachedVehicleGrad) _cachedVehicleGrad = createComicGradientMap();
  return _cachedVehicleGrad;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  ink = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (ink) addInkOutline(m, 26, '#09090b', 0.9);
  parent.add(m);
  return m;
}

function createWheel(
  radius: number,
  width: number,
  rimColor: string,
  grad: THREE.DataTexture,
  chunky = false
): THREE.Mesh {
  const tireMat = new THREE.MeshToonMaterial({ color: '#18181b', gradientMap: grad });
  const rimMat = new THREE.MeshToonMaterial({ color: rimColor, gradientMap: grad });
  const hubMat = new THREE.MeshToonMaterial({ color: '#0f172a', gradientMap: grad });

  const geo = new THREE.CylinderGeometry(radius, radius, width, chunky ? 12 : 16);
  geo.rotateZ(Math.PI / 2);
  const wheel = new THREE.Mesh(geo, tireMat);
  wheel.castShadow = true;
  addInkOutline(wheel, 30, '#09090b', 0.85);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.05, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  wheel.add(hub);

  return wheel;
}

export function createDetailedVehicleRig(
  rawModel: VehicleModelType | LegacyVehicleModelType,
  paintColor: string,
  label: string,
  contactShadowTex: THREE.Texture | null,
  options?: {
    showNameplate?: boolean;
    accentColor?: string;
    plateText?: string;
    gradientMap?: THREE.DataTexture;
  }
): DetailedVehicleRig {
  const model = normalizeCatalogModel(rawModel);
  const grad = options?.gradientMap ?? getVehicleGrad();
  const group = new THREE.Group();

  const paintMat = new THREE.MeshToonMaterial({ color: paintColor, gradientMap: grad });
  const paintMaterials = [paintMat];
  const darkTrimMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });
  const glassMat = new THREE.MeshToonMaterial({ color: '#0f172a', gradientMap: grad });
  const chromeMat = new THREE.MeshToonMaterial({ color: '#e2e8f0', gradientMap: grad });
  const goldMat = new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad });
  const redAccentMat = new THREE.MeshToonMaterial({ color: '#ef4444', gradientMap: grad });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const cyanNeonMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });

  const wheels: THREE.Mesh[] = [];
  const headlights: THREE.Mesh[] = [];

  // Model-specific silhouettes so all 8 vehicles look unmistakably different!
  let bodyW = 2.0;
  let bodyL = 4.3;
  let topY = 1.65;
  let wheelR = 0.36;
  let wheelW = 0.28;
  let wheelX = 0.94;
  let wheelZFront = 1.32;
  let wheelZBack = -1.32;
  let rimColor = '#cbd5e1';
  let chunkyWheels = false;
  let lightY = 0.66;
  let plateY = 0.48;

  if (model === 'compact') {
    // 1. Kleinwagen — short, bubbly, tall hatchback
    bodyW = 1.88;
    bodyL = 3.55;
    topY = 1.62;
    wheelR = 0.32;
    wheelX = 0.88;
    wheelZFront = 1.12;
    wheelZBack = -1.14;
    rimColor = '#f8fafc';
    lightY = 0.64;

    addBox(group, bodyW, 0.56, bodyL, paintMat, 0, 0.6, 0);
    // Tall rounded hatchback cabin
    addBox(group, bodyW - 0.18, 0.66, 2.25, paintMat, 0, 1.2, -0.25);
    addBox(group, bodyW - 0.12, 0.44, 1.98, glassMat, 0, 1.22, -0.24, false);
    // Cute rounded bumpers
    addBox(group, bodyW + 0.08, 0.2, 0.24, darkTrimMat, 0, 0.42, bodyL / 2 + 0.02);
    addBox(group, bodyW + 0.08, 0.2, 0.24, darkTrimMat, 0, 0.42, -bodyL / 2 - 0.02);
    // Hatch rear wiper bar
    addBox(group, 0.62, 0.06, 0.06, chromeMat, 0, 0.98, -bodyL / 2 + 0.34, false);
    // Contrasting white roof cap
    addBox(group, bodyW - 0.26, 0.08, 1.95, chromeMat, 0, 1.56, -0.25);
  } else if (model === 'sedan') {
    // 2. Limousine — classic balanced 3-box sedan
    bodyW = 2.02;
    bodyL = 4.45;
    topY = 1.62;
    wheelR = 0.35;
    wheelX = 0.95;
    wheelZFront = 1.38;
    wheelZBack = -1.38;
    rimColor = '#e2e8f0';
    lightY = 0.66;

    addBox(group, bodyW, 0.6, bodyL, paintMat, 0, 0.62, 0);
    addBox(group, bodyW - 0.22, 0.56, 2.2, paintMat, 0, 1.2, -0.1);
    addBox(group, bodyW - 0.14, 0.38, 1.92, glassMat, 0, 1.2, -0.1, false);
    // Chrome grille & bumpers
    addBox(group, 0.88, 0.24, 0.08, chromeMat, 0, 0.58, bodyL / 2 + 0.04);
    addBox(group, bodyW + 0.06, 0.18, 0.22, darkTrimMat, 0, 0.4, bodyL / 2 + 0.02);
    addBox(group, bodyW + 0.06, 0.18, 0.22, darkTrimMat, 0, 0.4, -bodyL / 2 - 0.02);
    // Subtle trunk lip
    addBox(group, bodyW - 0.3, 0.06, 0.18, chromeMat, 0, 0.95, -bodyL / 2 + 0.16, false);
    // Side chrome trim strip
    addBox(group, bodyW + 0.04, 0.05, bodyL - 0.7, chromeMat, 0, 0.56, 0, false);
  } else if (model === 'sports') {
    // 3. Sportwagen — low wide stance, hood scoop, GT spoiler, racing stripes
    bodyW = 2.18;
    bodyL = 4.42;
    topY = 1.34;
    wheelR = 0.36;
    wheelW = 0.32;
    wheelX = 1.03;
    wheelZFront = 1.38;
    wheelZBack = -1.36;
    rimColor = '#facc15';
    lightY = 0.54;
    plateY = 0.38;

    addBox(group, bodyW, 0.46, bodyL, paintMat, 0, 0.52, 0);
    // Low aggressive cabin
    addBox(group, bodyW - 0.32, 0.46, 1.85, paintMat, 0, 0.96, -0.22);
    addBox(group, bodyW - 0.24, 0.3, 1.56, glassMat, 0, 0.96, -0.22, false);
    // Twin racing stripes
    addBox(group, 0.16, 0.025, bodyL - 0.2, chromeMat, -0.18, 0.76, 0, false);
    addBox(group, 0.16, 0.025, bodyL - 0.2, chromeMat, 0.18, 0.76, 0, false);
    // Hood scoop
    addBox(group, 0.62, 0.12, 0.82, darkTrimMat, 0, 0.79, 1.2);
    // Front splitter
    addBox(group, bodyW + 0.12, 0.08, 0.34, darkTrimMat, 0, 0.28, bodyL / 2 + 0.06);
    // Sport Rear Spoiler
    addBox(group, 0.1, 0.34, 0.16, darkTrimMat, -0.68, 0.9, -bodyL / 2 + 0.26);
    addBox(group, 0.1, 0.34, 0.16, darkTrimMat, 0.68, 0.9, -bodyL / 2 + 0.26);
    addBox(group, bodyW - 0.08, 0.08, 0.38, darkTrimMat, 0, 1.1, -bodyL / 2 + 0.22);
    // Dual exhaust pipes
    addBox(group, 0.14, 0.1, 0.2, chromeMat, -0.46, 0.34, -bodyL / 2 - 0.06, false);
    addBox(group, 0.14, 0.1, 0.2, chromeMat, 0.46, 0.34, -bodyL / 2 - 0.06, false);
  } else if (model === 'suv') {
    // 4. SUV — tall roomy boxy silhouette with roof rails & big glass
    bodyW = 2.24;
    bodyL = 4.68;
    topY = 2.02;
    wheelR = 0.44;
    wheelW = 0.32;
    wheelX = 1.06;
    wheelZFront = 1.44;
    wheelZBack = -1.42;
    rimColor = '#cbd5e1';
    lightY = 0.82;
    plateY = 0.56;

    addBox(group, bodyW, 0.76, bodyL, paintMat, 0, 0.76, 0);
    addBox(group, bodyW - 0.18, 0.72, 3.0, paintMat, 0, 1.48, -0.26);
    addBox(group, bodyW - 0.1, 0.48, 2.7, glassMat, 0, 1.49, -0.26, false);
    // Side running boards
    addBox(group, 0.18, 0.08, 2.4, darkTrimMat, -bodyW / 2 - 0.04, 0.36, 0);
    addBox(group, 0.18, 0.08, 2.4, darkTrimMat, bodyW / 2 + 0.04, 0.36, 0);
    // Roof rails
    addBox(group, 0.08, 0.09, 2.55, chromeMat, -0.78, 1.88, -0.28);
    addBox(group, 0.08, 0.09, 2.55, chromeMat, 0.78, 1.88, -0.28);
    // Front SUV grille + skid plate
    addBox(group, 1.18, 0.34, 0.1, darkTrimMat, 0, 0.82, bodyL / 2 + 0.04);
    addBox(group, 1.24, 0.16, 0.14, chromeMat, 0, 0.42, bodyL / 2 + 0.05);
  } else if (model === 'offroad') {
    // 5. Geländewagen — lifted rugged 4x4, bullbar, lightbar, spare tire, chunky wheels
    bodyW = 2.26;
    bodyL = 4.45;
    topY = 2.2;
    wheelR = 0.5;
    wheelW = 0.38;
    wheelX = 1.09;
    wheelZFront = 1.4;
    wheelZBack = -1.36;
    rimColor = '#f59e0b';
    chunkyWheels = true;
    lightY = 0.98;
    plateY = 0.66;

    addBox(group, bodyW, 0.78, bodyL, paintMat, 0, 0.92, 0);
    addBox(group, bodyW - 0.24, 0.76, 2.45, paintMat, 0, 1.66, -0.32);
    addBox(group, bodyW - 0.16, 0.48, 2.15, glassMat, 0, 1.68, -0.32, false);
    // Rugged black wheel arch flares
    addBox(group, bodyW + 0.22, 0.22, 0.92, darkTrimMat, 0, 0.68, wheelZFront);
    addBox(group, bodyW + 0.22, 0.22, 0.92, darkTrimMat, 0, 0.68, wheelZBack);
    // Steel front bullbar
    addBox(group, bodyW * 0.76, 0.48, 0.18, darkTrimMat, 0, 0.92, bodyL / 2 + 0.16);
    addBox(group, bodyW * 0.82, 0.12, 0.12, chromeMat, 0, 1.15, bodyL / 2 + 0.2, false);
    // Roof rack & LED light bar
    addBox(group, 1.62, 0.12, 1.9, darkTrimMat, 0, 2.1, -0.36);
    addBox(group, 1.25, 0.1, 0.1, headMat, 0, 2.14, 0.62, false);
    // Rear-mounted spare tire!
    const spare = createWheel(0.42, 0.28, '#f59e0b', grad, true);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.18, -bodyL / 2 - 0.18);
    group.add(spare);
  } else if (model === 'pickup') {
    // 6. Pickup — crew cab + open cargo bed + rollbar
    bodyW = 2.28;
    bodyL = 5.1;
    topY = 1.95;
    wheelR = 0.45;
    wheelW = 0.34;
    wheelX = 1.08;
    wheelZFront = 1.62;
    wheelZBack = -1.55;
    rimColor = '#94a3b8';
    chunkyWheels = true;
    lightY = 0.84;
    plateY = 0.56;

    // Chassis + lower hood/body
    addBox(group, bodyW, 0.74, bodyL, paintMat, 0, 0.76, 0);
    // Crew cab (front-middle only)
    addBox(group, bodyW - 0.18, 0.72, 2.05, paintMat, 0, 1.46, 0.45);
    addBox(group, bodyW - 0.1, 0.46, 1.72, glassMat, 0, 1.48, 0.48, false);
    // Open cargo bed liner (dark recessed bed behind cab)
    addBox(group, bodyW - 0.34, 0.16, 1.88, darkTrimMat, 0, 1.1, -1.55, false);
    // Raised bed side walls
    addBox(group, 0.16, 0.32, 1.98, paintMat, -bodyW / 2 + 0.08, 1.24, -1.55);
    addBox(group, 0.16, 0.32, 1.98, paintMat, bodyW / 2 - 0.08, 1.24, -1.55);
    addBox(group, bodyW, 0.32, 0.14, paintMat, 0, 1.24, -bodyL / 2 + 0.07);
    // Sporty rollbar behind cab
    addBox(group, 0.12, 0.62, 0.12, chromeMat, -0.82, 1.46, -0.68);
    addBox(group, 0.12, 0.62, 0.12, chromeMat, 0.82, 1.46, -0.68);
    addBox(group, 1.76, 0.12, 0.12, chromeMat, 0, 1.74, -0.68);
    // Heavy chrome bumpers
    addBox(group, bodyW + 0.1, 0.24, 0.22, chromeMat, 0, 0.5, bodyL / 2 + 0.06);
    addBox(group, bodyW + 0.1, 0.22, 0.2, chromeMat, 0, 0.5, -bodyL / 2 - 0.04);
  } else if (model === 'luxury') {
    // 7. Luxusauto — long executive saloon, gold grille, panoramic glass roof
    bodyW = 2.18;
    bodyL = 5.25;
    topY = 1.66;
    wheelR = 0.38;
    wheelW = 0.3;
    wheelX = 1.03;
    wheelZFront = 1.72;
    wheelZBack = -1.72;
    rimColor = '#facc15';
    lightY = 0.66;
    plateY = 0.46;

    addBox(group, bodyW, 0.62, bodyL, paintMat, 0, 0.64, 0);
    // Executive elongated cabin
    addBox(group, bodyW - 0.2, 0.58, 2.75, paintMat, 0, 1.22, -0.22);
    addBox(group, bodyW - 0.12, 0.4, 2.45, glassMat, 0, 1.22, -0.22, false);
    // Panoramic dark tinted roof panel
    addBox(group, bodyW - 0.36, 0.06, 2.2, glassMat, 0, 1.54, -0.22, false);
    // Signature Gold Rolls-style vertical grille + hood emblem
    addBox(group, 0.96, 0.44, 0.12, goldMat, 0, 0.66, bodyL / 2 + 0.05);
    addBox(group, 0.08, 0.18, 0.08, goldMat, 0, 1.03, bodyL / 2 - 0.14, false);
    // Gold lower side skirt accents
    addBox(group, bodyW + 0.05, 0.07, bodyL - 0.6, goldMat, 0, 0.42, 0, false);
    // Whitewall stripe ring feeling via gold-trimmed bumpers
    addBox(group, bodyW + 0.08, 0.16, 0.2, goldMat, 0, 0.38, -bodyL / 2 - 0.02);
  } else {
    // 8. Supersportwagen — ultra-low wedge hypercar, aero side pods, huge GT wing, neon glow
    bodyW = 2.3;
    bodyL = 4.65;
    topY = 1.24;
    wheelR = 0.36;
    wheelW = 0.36;
    wheelX = 1.09;
    wheelZFront = 1.48;
    wheelZBack = -1.42;
    rimColor = '#22d3ee';
    lightY = 0.48;
    plateY = 0.32;

    // Ultra-low sculpted wedge chassis
    addBox(group, bodyW, 0.38, bodyL, paintMat, 0, 0.44, 0);
    // Dramatic flared rear fenders
    addBox(group, 0.3, 0.48, 1.5, paintMat, -bodyW / 2 + 0.08, 0.56, -1.2);
    addBox(group, 0.3, 0.48, 1.5, paintMat, bodyW / 2 - 0.08, 0.56, -1.2);
    // Bubble cockpit canopy
    addBox(group, 1.52, 0.42, 1.9, glassMat, 0, 0.84, 0.05);
    addBox(group, 1.26, 0.08, 1.1, paintMat, 0, 1.06, -0.1);
    // Neon aero side skirts & front splitter
    addBox(group, bodyW + 0.18, 0.06, 0.42, darkTrimMat, 0, 0.22, bodyL / 2 + 0.08);
    addBox(group, bodyW + 0.1, 0.05, bodyL - 1.2, cyanNeonMat, 0, 0.23, 0, false);
    // Huge Carbon GT Wing
    addBox(group, 0.1, 0.44, 0.2, darkTrimMat, -0.82, 0.84, -bodyL / 2 + 0.2);
    addBox(group, 0.1, 0.44, 0.2, darkTrimMat, 0.82, 0.84, -bodyL / 2 + 0.2);
    addBox(group, bodyW + 0.1, 0.08, 0.46, darkTrimMat, 0, 1.08, -bodyL / 2 + 0.14);
    addBox(group, bodyW + 0.12, 0.04, 0.06, redAccentMat, 0, 1.08, -bodyL / 2 - 0.1, false);
    // Rear diffuser fins
    addBox(group, 1.45, 0.18, 0.24, darkTrimMat, 0, 0.28, -bodyL / 2 - 0.04);
  }

  // Contact shadow
  if (contactShadowTex) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyW + 1.15, bodyL + 1.2),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.56,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.044;
    group.add(shadow);
  }

  // Side mirrors
  addBox(group, 0.22, 0.12, 0.14, darkTrimMat, -bodyW / 2 - 0.08, lightY + 0.34, bodyL * 0.14, false);
  addBox(group, 0.22, 0.12, 0.14, darkTrimMat, bodyW / 2 + 0.08, lightY + 0.34, bodyL * 0.14, false);

  // Headlights & Taillights
  const hlW = model === 'supercar' ? 0.56 : 0.42;
  const hlH = model === 'supercar' ? 0.09 : 0.16;
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(hlW, hlH, 0.08), headMat);
  hlL.position.set(-bodyW * 0.32, lightY, bodyL / 2 + 0.03);
  const hlR = new THREE.Mesh(new THREE.BoxGeometry(hlW, hlH, 0.08), headMat);
  hlR.position.set(bodyW * 0.32, lightY, bodyL / 2 + 0.03);
  group.add(hlL, hlR);
  headlights.push(hlL, hlR);

  const tlW = model === 'supercar' ? bodyW - 0.35 : 0.44;
  if (model === 'supercar') {
    const tlBar = new THREE.Mesh(new THREE.BoxGeometry(tlW, 0.09, 0.08), tailMat);
    tlBar.position.set(0, lightY + 0.08, -bodyL / 2 - 0.03);
    group.add(tlBar);
  } else {
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(tlW, 0.16, 0.08), tailMat);
    tlL.position.set(-bodyW * 0.33, lightY + 0.04, -bodyL / 2 - 0.03);
    const tlR = new THREE.Mesh(new THREE.BoxGeometry(tlW, 0.16, 0.08), tailMat);
    tlR.position.set(bodyW * 0.33, lightY + 0.04, -bodyL / 2 - 0.03);
    group.add(tlL, tlR);
  }

  // Crisp License Plate (front & rear)
  if (options?.plateText) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 160;
    pCanvas.height = 44;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      pCtx.fillStyle = '#f8fafc';
      pCtx.fillRect(0, 0, 160, 44);
      pCtx.fillStyle = '#1d4ed8';
      pCtx.fillRect(0, 0, 22, 44);
      pCtx.strokeStyle = '#09090b';
      pCtx.lineWidth = 4;
      pCtx.strokeRect(2, 2, 156, 40);
      pCtx.fillStyle = '#09090b';
      pCtx.font = 'bold 21px "JetBrains Mono", monospace';
      pCtx.textAlign = 'center';
      pCtx.textBaseline = 'middle';
      pCtx.fillText(options.plateText.slice(0, 9), 90, 23);
      const pTex = new THREE.CanvasTexture(pCanvas);
      pTex.colorSpace = THREE.SRGBColorSpace;
      const pMat = new THREE.MeshBasicMaterial({ map: pTex });
      const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.18), pMat);
      frontPlate.position.set(0, plateY, bodyL / 2 + 0.08);
      const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.18), pMat);
      rearPlate.position.set(0, plateY, -bodyL / 2 - 0.08);
      rearPlate.rotation.y = Math.PI;
      group.add(frontPlate, rearPlate);
    }
  }

  // 4 Distinct Wheels
  const wheelPositions: [number, number][] = [
    [-wheelX, wheelZFront],
    [wheelX, wheelZFront],
    [-wheelX, wheelZBack],
    [wheelX, wheelZBack],
  ];
  for (const [wx, wz] of wheelPositions) {
    const w = createWheel(wheelR, wheelW, rimColor, grad, chunkyWheels);
    w.position.set(wx, wheelR, wz);
    group.add(w);
    wheels.push(w);
  }

  // Optional floating nameplate sprite
  let labelSprite: THREE.Sprite | null = null;
  if (options?.showNameplate !== false) {
    labelSprite = createNameplateSprite(label, options?.accentColor ?? '#0ea5e9');
    labelSprite.position.set(0, topY + 0.65, 0);
    group.add(labelSprite);
  }

  return { group, wheels, headlights, paintMaterials, labelSprite, spawnScale: 1 };
}

function createDealershipSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 192);

  // Diagonal comic speed stripes
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(130, 0);
  ctx.lineTo(80, 192);
  ctx.lineTo(0, 192);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(136, 0);
  ctx.lineTo(164, 0);
  ctx.lineTo(114, 192);
  ctx.lineTo(86, 192);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 1014, 182);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX AUTOHAUS', 550, 82);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('KAUFEN · LACKIEREN · SCHLÜSSEL-SERVICE', 550, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface DealershipShowroomCar {
  catalogId: string;
  pivot: THREE.Group;
  ring: THREE.Mesh;
  baseYaw: number;
}

export interface DealershipBuildResult {
  group: THREE.Group;
  showroomCars: DealershipShowroomCar[];
  salespersonRig: CharacterRig;
  doorBeacon: THREE.Mesh;
  counterBeacon: THREE.Mesh;
}

export function createDealershipBuildingGroup(
  contactShadowTex: THREE.Texture
): DealershipBuildResult {
  const grad = getVehicleGrad();
  const group = new THREE.Group();
  const cx = DEALERSHIP_CONFIG.center.x;
  const cz = DEALERSHIP_CONFIG.center.z;
  const W = DEALERSHIP_CONFIG.width; // 32
  const D = DEALERSHIP_CONFIG.depth; // 20
  const H = DEALERSHIP_CONFIG.height; // 7.8

  group.position.set(cx, 0, cz);

  // Materials
  const wallMat = new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap: grad });
  const trimMat = new THREE.MeshToonMaterial({ color: '#0f172a', gradientMap: grad });
  const accentBlueMat = new THREE.MeshToonMaterial({ color: '#0284c7', gradientMap: grad });
  const accentGoldMat = new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad });
  const chromeMat = new THREE.MeshToonMaterial({ color: '#cbd5e1', gradientMap: grad });
  const glassWallMat = new THREE.MeshToonMaterial({
    color: '#bae6fd',
    gradientMap: grad,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  // 1. Checkered Modern Showroom Floor
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 256;
  floorCanvas.height = 256;
  const fCtx = floorCanvas.getContext('2d')!;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      fCtx.fillStyle = (x + y) % 2 === 0 ? '#e2e8f0' : '#cbd5e1';
      fCtx.fillRect(x * 64, y * 64, 64, 64);
      fCtx.strokeStyle = '#94a3b8';
      fCtx.lineWidth = 2;
      fCtx.strokeRect(x * 64, y * 64, 64, 64);
    }
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(8, 5);
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.22, D),
    new THREE.MeshToonMaterial({ map: floorTex, gradientMap: grad })
  );
  floorMesh.position.set(0, 0.08, 0);
  floorMesh.receiveShadow = true;
  addInkOutline(floorMesh, 30, '#0f172a', 0.8);
  group.add(floorMesh);

  // Exterior Delivery Forecourt Plaza (z: +10 .. +21.5)
  const forecourtMat = new THREE.MeshToonMaterial({ color: '#475569', gradientMap: grad });
  const forecourt = new THREE.Mesh(new THREE.BoxGeometry(W + 4, 0.12, 12.2), forecourtMat);
  forecourt.position.set(0, 0.04, D / 2 + 6.0);
  forecourt.receiveShadow = true;
  group.add(forecourt);

  // Painted yellow/cyan Auslieferungs-Bays (matching spawn pads at local x=-9 and x=+9, z=+16.8)
  for (const bx of [-9, 9]) {
    const padBorder = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 6.2),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.22, depthWrite: false })
    );
    padBorder.rotation.x = -Math.PI / 2;
    padBorder.position.set(bx, 0.11, D / 2 + 6.8);
    group.add(padBorder);

    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.4, 6.2)),
      new THREE.LineBasicMaterial({ color: '#facc15' })
    );
    frame.rotation.x = -Math.PI / 2;
    frame.position.set(bx, 0.12, D / 2 + 6.8);
    group.add(frame);
  }

  // 2. Back solid wall (North) with stylish blue accent panel
  addBox(group, W, H, 0.65, wallMat, 0, H / 2, -D / 2 + 0.32);
  addBox(group, 14, 4.2, 0.24, accentBlueMat, 0, 3.6, -D / 2 + 0.72);
  addBox(group, 14.3, 0.22, 0.3, accentGoldMat, 0, 5.75, -D / 2 + 0.74, false);

  // 3. Left & Right glass walls with steel columns
  addBox(group, 0.45, H, D, glassWallMat, -W / 2 + 0.22, H / 2, 0, false);
  addBox(group, 0.45, H, D, glassWallMat, W / 2 - 0.22, H / 2, 0, false);

  for (const pz of [-D / 2 + 0.4, -3.5, 3.5, D / 2 - 0.4]) {
    addBox(group, 0.7, H, 0.7, trimMat, -W / 2 + 0.35, H / 2, pz);
    addBox(group, 0.7, H, 0.7, trimMat, W / 2 - 0.35, H / 2, pz);
  }

  // 4. Front glass wings (leaving huge 9m wide open entrance x in [-4.5, +4.5]!)
  const wingW = (W - 9) / 2; // 11.5
  addBox(group, wingW, H - 0.4, 0.35, glassWallMat, -4.5 - wingW / 2, H / 2 - 0.2, D / 2 - 0.2, false);
  addBox(group, wingW, H - 0.4, 0.35, glassWallMat, 4.5 + wingW / 2, H / 2 - 0.2, D / 2 - 0.2, false);

  // Doorway portal columns & glowing header arch
  addBox(group, 0.8, H, 0.8, accentBlueMat, -4.6, H / 2, D / 2 - 0.2);
  addBox(group, 0.8, H, 0.8, accentBlueMat, 4.6, H / 2, D / 2 - 0.2);
  addBox(group, 10.2, 0.9, 1.3, trimMat, 0, H - 0.45, D / 2 + 0.15);
  addBox(group, 9.6, 0.16, 1.36, accentGoldMat, 0, H - 0.92, D / 2 + 0.15, false);

  // 5. Modern cantilevered roof + Skylight + Neon Strips
  addBox(group, W + 2.2, 1.15, D + 3.2, trimMat, 0, H + 0.45, 0.8);
  addBox(group, W + 2.35, 0.22, D + 3.35, accentBlueMat, 0, H + 0.05, 0.8, false);
  addBox(group, W + 2.45, 0.14, D + 3.45, accentGoldMat, 0, H + 1.04, 0.8, false);

  // Overhead interior ceiling light rails
  for (const lz of [-5.2, 0, 5.2]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(W - 4, 0.12, 0.45),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    strip.position.set(0, H - 0.18, lz);
    group.add(strip);
  }

  // Rooftop Giant Comic Signboard ("APEX AUTOHAUS")
  const signTex = createDealershipSignTexture();
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(19.5, 3.6, 0.7), [
    trimMat,
    trimMat,
    trimMat,
    trimMat,
    signMat,
    signMat,
  ]);
  signBoard.position.set(0, H + 2.95, D / 2 + 1.3);
  addInkOutline(signBoard, 25, '#09090b', 0.95);
  group.add(signBoard);
  addBox(group, 0.45, 1.5, 0.45, trimMat, -6.5, H + 1.4, D / 2 + 1.3);
  addBox(group, 0.45, 1.5, 0.45, trimMat, 6.5, H + 1.4, D / 2 + 1.3);

  // Colorful Dealership Pennant Flags outside along the plaza corners
  const flagColors = ['#ef4444', '#facc15', '#38bdf8', '#22c55e'];
  for (let i = 0; i < 4; i++) {
    const fx = i < 2 ? -15 + i * 2.5 : 12.5 + (i - 2) * 2.5;
    addBox(group, 0.16, 4.4, 0.16, chromeMat, fx, 2.2, D / 2 + 10.6, false);
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.4, 3),
      new THREE.MeshBasicMaterial({ color: flagColors[i] })
    );
    flag.rotation.z = -Math.PI / 2;
    flag.position.set(fx + 0.65, 3.9, D / 2 + 10.6);
    group.add(flag);
  }

  // 6. Central Sales / Reception Counter + Monitor + Brochures
  const counterMat = new THREE.MeshToonMaterial({ color: '#0f172a', gradientMap: grad });
  const counterTopMat = new THREE.MeshToonMaterial({ color: '#38bdf8', gradientMap: grad });
  addBox(group, 4.8, 1.15, 1.2, counterMat, 0, 0.65, 1.0);
  addBox(group, 5.0, 0.14, 1.4, counterTopMat, 0, 1.28, 1.0);
  // Computer monitor on counter
  addBox(group, 0.9, 0.56, 0.08, trimMat, -0.9, 1.66, 0.95);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.44),
    new THREE.MeshBasicMaterial({ color: '#22d3ee' })
  );
  screen.position.set(-0.9, 1.66, 0.9);
  screen.rotation.y = Math.PI;
  group.add(screen);
  // Golden brochure stand
  addBox(group, 0.55, 0.36, 0.25, accentGoldMat, 1.1, 1.52, 1.05);

  // 7. NPC Verkäufer ("Markus Vance") behind the counter
  const salespersonRig = createCharacterRig({
    shirtColor: '#0284c7',
    pantsColor: '#1e293b',
    hairColor: '#3f2e21',
    skinColor: '#f1c27d',
    tieColor: '#facc15',
    contactShadowTex,
  });
  salespersonRig.group.position.set(0, 0.18, -0.2);
  salespersonRig.group.rotation.y = 0; // facing South (+Z) toward visitors
  const sellerTag = createNameplateSprite(`${DEALERSHIP_CONFIG.salespersonName} · Autohaus`, '#facc15');
  sellerTag.position.set(0, 2.38, 0);
  salespersonRig.group.add(sellerTag);
  group.add(salespersonRig.group);

  // Glowing ground beacon rings (doorway + counter)
  const beaconMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const doorBeacon = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.55, 28), beaconMat.clone());
  doorBeacon.rotation.x = -Math.PI / 2;
  doorBeacon.position.set(0, 0.14, D / 2 + 1.8);
  group.add(doorBeacon);

  const counterBeacon = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.65, 28), beaconMat.clone());
  counterBeacon.rotation.x = -Math.PI / 2;
  counterBeacon.position.set(0, 0.22, 2.55);
  group.add(counterBeacon);

  // 8. Display Pedestals with ALL 8 Slowly Rotating Showroom Cars (strictly non-driveable!)
  const showroomCars: DealershipShowroomCar[] = [];
  const pedestalTopMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });

  for (const item of VEHICLE_CATALOG) {
    const px = item.pedestalOffset.x;
    const pz = item.pedestalOffset.z;

    // Circular raised pedestal
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.05, 0.28, 28), pedestalTopMat);
    ped.position.set(px, 0.28, pz);
    ped.receiveShadow = true;
    addInkOutline(ped, 28, '#09090b', 0.8);
    group.add(ped);

    // Glowing ring around pedestal rim
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.02, 32),
      new THREE.MeshBasicMaterial({
        color: item.defaultColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(px, 0.43, pz);
    group.add(ring);

    // Pivot group for gentle turntable rotation
    const pivot = new THREE.Group();
    pivot.position.set(px, 0.42, pz);
    pivot.rotation.y = item.pedestalOffset.yaw;

    const carRig = createDetailedVehicleRig(item.model, item.defaultColor, item.name, contactShadowTex, {
      showNameplate: true,
      accentColor: item.defaultColor,
      plateText: 'SHOWROOM',
      gradientMap: grad,
    });
    carRig.group.scale.setScalar(0.88);
    if (carRig.labelSprite) {
      carRig.labelSprite.scale.set(2.4, 0.54, 1);
      carRig.labelSprite.position.y += 0.3;
    }
    pivot.add(carRig.group);
    group.add(pivot);

    showroomCars.push({
      catalogId: item.id,
      pivot,
      ring,
      baseYaw: item.pedestalOffset.yaw,
    });
  }

  const skipDynamic = new Set<THREE.Object3D>([
    salespersonRig.group,
    doorBeacon,
    counterBeacon,
    signBoard,
  ]);
  for (const sc of showroomCars) {
    skipDynamic.add(sc.pivot);
    skipDynamic.add(sc.ring);
  }
  mergeStaticGroupByMaterial(group, skipDynamic);

  return { group, showroomCars, salespersonRig, doorBeacon, counterBeacon };
}
