import * as THREE from 'three';
import { ShopDef } from './shopsData';
import { ProceduralTextures } from './materials';

export interface ShopExteriorRig {
  group: THREE.Group;
  signMesh: THREE.Mesh;
  doorRing: THREE.Mesh;
}

function makeShopSignTexture(shop: ShopDef): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg = shop.exteriorStyle === 'furniture_store' ? '#082f49' : shop.exteriorStyle === 'garden_store' ? '#052e16' : '#451a03';
  const border = shop.accentColor;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);

  // Header badge
  ctx.fillStyle = shop.accentColor;
  ctx.fillRect(24, 22, 464, 52);
  ctx.fillStyle = shop.exteriorStyle === 'seed_store' ? '#09090b' : '#ffffff';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OFFIZIELLER FACHGESCHÄFT', 256, 48);

  // Shop Name
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  const shortName = shop.name.length > 28 ? `${shop.name.slice(0, 27)}…` : shop.name;
  ctx.fillText(shortName, 256, 116);

  // Subtitle
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(shop.subtitle, 256, 166);

  ctx.fillStyle = shop.accentColor;
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Verkäufer: ${shop.vendorName} · [E] Shop betreten`, 256, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createShopExteriorGroup(shop: ShopDef, _textures: ProceduralTextures): ShopExteriorRig {
  const group = new THREE.Group();
  const archGroup = new THREE.Group();
  archGroup.position.set(shop.pos.x, 0, shop.pos.z);
  group.add(archGroup);

  const wallMat = new THREE.MeshStandardMaterial({
    color: shop.exteriorStyle === 'furniture_store' ? '#334155' : shop.exteriorStyle === 'garden_store' ? '#166534' : '#78350f',
    roughness: 0.65,
    metalness: 0.15,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: shop.accentColor, roughness: 0.3, metalness: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#38bdf8', emissiveIntensity: 0.25, roughness: 0.2 });

  // Building Body (16m x 14m x 7m)
  const body = new THREE.Mesh(new THREE.BoxGeometry(16, 7, 14), wallMat);
  body.position.y = 3.5;
  body.castShadow = true;
  body.receiveShadow = true;
  archGroup.add(body);

  // Flat roof with parapet
  const roof = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.5, 14.8), roofMat);
  roof.position.y = 7.25;
  archGroup.add(roof);

  // Large Glass Storefront Windows facing front
  const windowL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.2, 0.2), glassMat);
  windowL.position.set(-4.2, 2.8, 7.05);
  archGroup.add(windowL);

  const windowR = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.2, 0.2), glassMat);
  windowR.position.set(4.2, 2.8, 7.05);
  archGroup.add(windowR);

  // Entrance Doorway Frame
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 0.4), trimMat);
  frameL.position.set(-1.1, 2.2, 7.1);
  archGroup.add(frameL);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 0.4), trimMat);
  frameR.position.set(1.1, 2.2, 7.1);
  archGroup.add(frameR);
  const frameT = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.3, 0.4), trimMat);
  frameT.position.set(0, 4.35, 7.1);
  archGroup.add(frameT);

  // Door interaction ring on floor / entrance
  const doorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.95, 24),
    new THREE.MeshBasicMaterial({ color: shop.accentColor, side: THREE.DoubleSide })
  );
  doorRing.rotation.x = -Math.PI / 2;
  doorRing.position.set(shop.doorPos.x - shop.pos.x, 0.05, shop.doorPos.z - shop.pos.z);
  group.add(doorRing);

  // Sign in front yard
  const signGroup = new THREE.Group();
  signGroup.position.set(shop.signPos.x - shop.pos.x, 0, shop.signPos.z - shop.pos.z);
  archGroup.add(signGroup);

  const postMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.4 });
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), postMat);
  postL.position.set(-1.1, 1.2, 0);
  signGroup.add(postL);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), postMat);
  postR.position.set(1.1, 1.2, 0);
  signGroup.add(postR);

  const signTex = makeShopSignTexture(shop);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.3,
    metalness: 0.1,
    emissive: '#ffffff',
    emissiveMap: signTex,
    emissiveIntensity: 0.28,
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.12), signMat);
  signMesh.position.set(0, 1.9, 0);
  signMesh.castShadow = true;
  signGroup.add(signMesh);

  return { group, signMesh, doorRing };
}
