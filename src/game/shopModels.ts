import * as THREE from 'three';
import { ShopDef } from './shopsData';
import { ProceduralTextures, addInkOutline } from './materials';
import {
  add3DAcUnit,
  add3DCornerPilasters,
  add3DEntranceDoor,
  add3DGutterAndDownspout,
  add3DWindow,
  getArchMaterials,
} from './architectureKit';
import { mergeStaticGroupByMaterial } from './meshOptimizer';

export interface ShopExteriorRig {
  group: THREE.Group;
  signMesh: THREE.Mesh;
  doorRing: THREE.Mesh;
  glowMeshes: THREE.Mesh[];
  detailGroup: THREE.Group;
}

function makeShopSignTexture(shop: ShopDef): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg =
    shop.exteriorStyle === 'furniture_store'
      ? '#0284c7'
      : shop.exteriorStyle === 'garden_store'
        ? '#16a34a'
        : '#d97706';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle comic diagonal stripes
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = -256; i < 600; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 40, 256);
    ctx.lineTo(i - 64, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Thick comic black ink border
  ctx.strokeStyle = '#0b0b12';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 242);

  // Header badge
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(24, 22, 464, 52);
  ctx.strokeStyle = '#0b0b12';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 22, 464, 52);
  ctx.fillStyle = '#0b0b12';
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OFFIZIELLES FACHGESCHÄFT', 256, 48);

  // Shop Name with bold comic outline
  ctx.font = 'bold 30px "Chakra Petch", sans-serif';
  const shortName = shop.name.length > 26 ? `${shop.name.slice(0, 25)}…` : shop.name;
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0b0b12';
  ctx.strokeText(shortName, 256, 118);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(shortName, 256, 118);

  // Subtitle
  ctx.fillStyle = '#fefce8';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(shop.subtitle, 256, 166);

  ctx.fillStyle = '#0b0b12';
  ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Verkäufer: ${shop.vendorName} · [E] Betreten`, 256, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createShopExteriorGroup(shop: ShopDef, textures: ProceduralTextures): ShopExteriorRig {
  const group = new THREE.Group();
  const glowMeshes: THREE.Mesh[] = [];
  const mats = getArchMaterials(textures);

  const archGroup = new THREE.Group();
  archGroup.position.set(shop.pos.x, 0, shop.pos.z);
  group.add(archGroup);

  const detailGroup = new THREE.Group();
  detailGroup.userData.isArchDetail = true;
  archGroup.add(detailGroup);

  const grad = textures.comicGradient;
  const wallColor =
    shop.exteriorStyle === 'furniture_store'
      ? '#7dd3fc'
      : shop.exteriorStyle === 'garden_store'
        ? '#86efac'
        : '#fde68a';
  const stripeColor =
    shop.exteriorStyle === 'furniture_store'
      ? '#0284c7'
      : shop.exteriorStyle === 'garden_store'
        ? '#16a34a'
        : '#ea580c';

  const wallMat = new THREE.MeshToonMaterial({
    color: wallColor,
    map: textures.stucco,
    gradientMap: grad,
  });
  const trimMat = new THREE.MeshToonMaterial({ color: shop.accentColor, gradientMap: grad });
  const roofMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });

  // Stepped stone foundation plinth
  const plinthH = 0.48;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(16.8, plinthH, 14.8),
    mats.stonePlinth
  );
  plinth.position.y = plinthH / 2;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  addInkOutline(plinth, 24);
  archGroup.add(plinth);

  const plinthCap = new THREE.Mesh(
    new THREE.BoxGeometry(16.95, 0.12, 14.95),
    mats.trimCream
  );
  plinthCap.position.y = plinthH + 0.04;
  addInkOutline(plinthCap, 28);
  archGroup.add(plinthCap);

  // Building Body (16m x 14m x 7m)
  const body = new THREE.Mesh(new THREE.BoxGeometry(16, 7, 14), wallMat);
  body.position.y = plinthH + 3.5;
  body.castShadow = true;
  body.receiveShadow = true;
  addInkOutline(body, 22);
  archGroup.add(body);

  // Corner pilasters framing the facade
  add3DCornerPilasters(archGroup, mats, 16, 7, 14, plinthH, mats.trimWhite);

  // Bright comic accent band under roofline + stepped cornice parapet
  const band = new THREE.Mesh(new THREE.BoxGeometry(16.35, 0.85, 14.35), trimMat);
  band.position.y = plinthH + 6.55;
  addInkOutline(band, 24);
  archGroup.add(band);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.58, 15.2), roofMat);
  roof.position.y = plinthH + 7.28;
  roof.castShadow = true;
  addInkOutline(roof, 24);
  archGroup.add(roof);

  const parapetCap = new THREE.Mesh(new THREE.BoxGeometry(17.45, 0.18, 15.45), mats.trimWhite);
  parapetCap.position.y = plinthH + 7.62;
  addInkOutline(parapetCap, 26);
  archGroup.add(parapetCap);

  // Rooftop skylight + HVAC unit + gutters/downspouts
  const skylight = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 4.2), mats.glassCoolLit);
  skylight.position.set(0, plinthH + 7.9, -2.0);
  addInkOutline(skylight, 26);
  archGroup.add(skylight);
  add3DAcUnit(detailGroup, mats, -5.2, plinthH + 8.0, -3.4);
  add3DAcUnit(detailGroup, mats, 5.2, plinthH + 8.0, -3.4);
  add3DGutterAndDownspout(detailGroup, mats, { w: 16, d: 14, yRoof: plinthH + 7.05, side: 1 });
  add3DGutterAndDownspout(detailGroup, mats, { w: 16, d: 14, yRoof: plinthH + 7.05, side: -1 });

  // Striped Comic Awning over storefront with metal diagonal struts & front valance
  const stripeCount = 8;
  const awSpan = 14.6;
  const sw = awSpan / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const sMat = new THREE.MeshToonMaterial({
      color: i % 2 === 0 ? stripeColor : '#fefce8',
      gradientMap: grad,
    });
    const seg = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.24, 2.35), sMat);
    seg.position.set(-awSpan / 2 + sw * (i + 0.5), 4.78, 8.05);
    seg.rotation.x = 0.24;
    seg.castShadow = true;
    addInkOutline(seg, 25);
    archGroup.add(seg);

    const valance = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.34, 0.12), sMat);
    valance.position.set(-awSpan / 2 + sw * (i + 0.5), 4.38, 9.15);
    archGroup.add(valance);
  }
  for (const sx of [-6.8, -2.2, 2.2, 6.8]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.4), mats.darkMetal);
    strut.position.set(sx, 4.12, 8.0);
    strut.rotation.x = -0.38;
    detailGroup.add(strut);
  }

  // Large 3D Recessed Glass Storefront Display Windows facing front + side/back windows
  for (const wx of [-4.6, 4.6]) {
    add3DWindow(archGroup, detailGroup, mats, {
      x: wx,
      y: plinthH + 2.15,
      z: 7.0,
      w: 4.4,
      h: 3.15,
      lit: 'warm',
      frameMat: trimMat,
      glowMeshes,
    });
  }
  for (const side of [-1, 1]) {
    for (const wz of [-3.4, 2.2]) {
      add3DWindow(archGroup, detailGroup, mats, {
        x: side * 8.0,
        y: plinthH + 2.9,
        z: wz,
        rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2,
        w: 2.6,
        h: 2.2,
        lit: wz > 0 ? 'cool' : 'dark',
        frameMat: mats.trimWhite,
        glowMeshes,
      });
    }
  }
  for (const wx of [-4.2, 4.2]) {
    add3DWindow(archGroup, detailGroup, mats, {
      x: wx,
      y: plinthH + 2.9,
      z: -7.0,
      rotY: Math.PI,
      w: 2.4,
      h: 2.0,
      lit: 'dark',
      frameMat: mats.trimWhite,
      glowMeshes,
    });
  }

  // Detailed double storefront entrance door with steps, brass handles, sconces
  add3DEntranceDoor(archGroup, detailGroup, mats, {
    x: 0,
    y: plinthH,
    z: 7.0,
    doorColor: shop.accentColor,
    withCanopy: false,
    w: 2.2,
    h: 3.25,
    glowMeshes,
  });

  // Flanking shop-themed outdoor props in front of display windows (never blocking door)
  if (shop.exteriorStyle === 'garden_store') {
    for (const px of [-6.0, -3.2, 3.2, 6.0]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.36, 0.62, 8),
        mats.terracotta
      );
      pot.position.set(px, 0.31, 8.2);
      pot.castShadow = true;
      addInkOutline(pot, 26);
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.55, 0),
        px < 0 ? mats.foliageA : mats.foliageB
      );
      bush.position.set(px, 0.96, 8.2);
      bush.castShadow = true;
      addInkOutline(bush, 28);
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 6, 5),
        px % 6 === 0 ? mats.bloomRed : mats.bloomYellow
      );
      bloom.position.set(px + 0.16, 1.32, 8.42);
      detailGroup.add(pot, bush, bloom);
    }
  } else if (shop.exteriorStyle === 'furniture_store') {
    // Showcase patio bench & planter lamp outside furniture store
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.56), mats.wood);
    bench.position.set(-4.8, 0.48, 8.35);
    bench.castShadow = true;
    addInkOutline(bench, 26);
    const bl1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.48), mats.darkMetal);
    bl1.position.set(-5.7, 0.23, 8.35);
    const bl2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.48), mats.darkMetal);
    bl2.position.set(-3.9, 0.23, 8.35);
    detailGroup.add(bench, bl1, bl2);

    const pot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.1), mats.stonePlinth);
    pot.position.set(4.8, 0.32, 8.35);
    addInkOutline(pot, 26);
    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), mats.foliageA);
    shrub.position.set(4.8, 1.05, 8.35);
    addInkOutline(shrub, 28);
    detailGroup.add(pot, shrub);
  }

  // Giant Comic Rooftop Signboard
  const roofSignTex = makeShopSignTexture(shop);
  const roofSignMat = new THREE.MeshToonMaterial({
    map: roofSignTex,
    emissive: '#ffffff',
    emissiveMap: roofSignTex,
    emissiveIntensity: 0.25,
    gradientMap: grad,
  });
  const roofSign = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.1, 0.35), roofSignMat);
  roofSign.position.set(0, plinthH + 9.6, 5.2);
  roofSign.castShadow = true;
  addInkOutline(roofSign, 24);
  archGroup.add(roofSign);
  for (const px of [-3.4, 3.4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.2, 0.24), mats.darkMetal);
    leg.position.set(px, plinthH + 7.9, 5.2);
    archGroup.add(leg);
  }

  // Door interaction ring on floor / entrance
  const doorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1.0, 24),
    new THREE.MeshBasicMaterial({
      color: shop.accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );
  doorRing.rotation.x = -Math.PI / 2;
  doorRing.position.set(shop.doorPos.x - shop.pos.x, 0.058, shop.doorPos.z - shop.pos.z);
  group.add(doorRing);

  // Sign in front yard
  const signGroup = new THREE.Group();
  signGroup.position.set(shop.signPos.x - shop.pos.x, 0, shop.signPos.z - shop.pos.z);
  archGroup.add(signGroup);

  const postMat = new THREE.MeshToonMaterial({ color: '#0b0b12', gradientMap: grad });
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), postMat);
  postL.position.set(-1.1, 1.2, 0);
  signGroup.add(postL);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), postMat);
  postR.position.set(1.1, 1.2, 0);
  signGroup.add(postR);

  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.14), roofSignMat);
  signMesh.position.set(0, 1.9, 0);
  signMesh.castShadow = true;
  addInkOutline(signMesh, 24);
  signGroup.add(signMesh);

  mergeStaticGroupByMaterial(archGroup, new Set<THREE.Object3D>([detailGroup, signGroup]));
  mergeStaticGroupByMaterial(detailGroup);

  return { group, signMesh, doorRing, glowMeshes, detailGroup };
}
