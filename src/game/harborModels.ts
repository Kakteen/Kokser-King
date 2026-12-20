import * as THREE from 'three';
import { addInkOutline, createComicGradientMap, type ProceduralTextures } from './materials';
import { mergeStaticGroupByMaterial } from './meshOptimizer';

/**
 * Creates a fully detailed 3D Cargo Ship (Frachter) moored at the harbor pier,
 * complete with hull, deckhouse, bridge windows, masts, cranes, anchor, lifeboats,
 * and stacked color-coded shipping containers.
 */
export function createCargoShipRig(
  hullColor = '#1d4ed8',
  deckHouseColor = '#f8fafc',
  containerColors: string[] = ['#ef4444', '#f59e0b', '#10b981', '#38bdf8', '#8b5cf6'],
  comicGradient?: THREE.DataTexture
): THREE.Group {
  const grad = comicGradient ?? createComicGradientMap();
  const group = new THREE.Group();

  const hullMat = new THREE.MeshToonMaterial({ color: hullColor, gradientMap: grad });
  const redBandMat = new THREE.MeshToonMaterial({ color: '#b91c1c', gradientMap: grad });
  const deckMat = new THREE.MeshToonMaterial({ color: '#334155', gradientMap: grad });
  const deckHouseMat = new THREE.MeshToonMaterial({ color: deckHouseColor, gradientMap: grad });
  const glassMat = new THREE.MeshToonMaterial({ color: '#38bdf8', gradientMap: grad });
  const metalMat = new THREE.MeshToonMaterial({ color: '#64748b', gradientMap: grad });

  // 1. Massive Main Hull
  const shipW = 10.5;
  const shipH = 5.2;
  const shipL = 44.0;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(shipW, shipH, shipL), hullMat);
  hull.position.set(0, shipH / 2 - 0.4, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  addInkOutline(hull, 20);
  group.add(hull);

  // Red waterline anti-fouling band
  const redBand = new THREE.Mesh(new THREE.BoxGeometry(shipW + 0.12, 1.2, shipL + 0.2), redBandMat);
  redBand.position.set(0, 0.6, 0);
  group.add(redBand);

  // Bow (Vordersteven) wedge
  const bow = new THREE.Mesh(new THREE.ConeGeometry(shipW * 0.52, 9.5, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.45);
  bow.position.set(0, shipH / 2 - 0.4, shipL / 2 + 3.8);
  addInkOutline(bow, 22);
  group.add(bow);

  // Stern (Heck) block
  const stern = new THREE.Mesh(new THREE.BoxGeometry(shipW, shipH, 4.5), hullMat);
  stern.position.set(0, shipH / 2 - 0.4, -shipL / 2 - 2.2);
  addInkOutline(stern, 22);
  group.add(stern);

  // 2. Main Deck Plate
  const deck = new THREE.Mesh(new THREE.BoxGeometry(shipW - 0.4, 0.35, shipL + 2.0), deckMat);
  deck.position.set(0, shipH + 0.18, 1.0);
  deck.receiveShadow = true;
  group.add(deck);

  // 3. Multi-Tier Deckhouse / Bridge (Superstructure at stern)
  const dh1 = new THREE.Mesh(new THREE.BoxGeometry(shipW - 1.2, 3.8, 12.0), deckHouseMat);
  dh1.position.set(0, shipH + 2.08, -shipL / 2 + 10.0);
  dh1.castShadow = true;
  addInkOutline(dh1, 22);
  group.add(dh1);

  const dh2 = new THREE.Mesh(new THREE.BoxGeometry(shipW - 2.2, 3.2, 8.5), deckHouseMat);
  dh2.position.set(0, shipH + 5.58, -shipL / 2 + 9.5);
  dh2.castShadow = true;
  addInkOutline(dh2, 22);
  group.add(dh2);

  // Captain's Bridge with panoramic windows
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(shipW - 1.8, 2.6, 5.2), deckHouseMat);
  bridge.position.set(0, shipH + 8.38, -shipL / 2 + 9.2);
  bridge.castShadow = true;
  addInkOutline(bridge, 22);
  group.add(bridge);

  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(shipW - 1.6, 1.8, 4.8), glassMat);
  bridgeGlass.position.set(0, shipH + 8.38, -shipL / 2 + 9.2);
  group.add(bridgeGlass);

  // Radar Mast & Funnel on top of superstructure
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 5.5, 8), metalMat);
  mast.position.set(0, shipH + 11.4, -shipL / 2 + 8.2);
  addInkOutline(mast, 26);
  group.add(mast);

  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 3.8, 12), redBandMat);
  funnel.position.set(0, shipH + 8.5, -shipL / 2 + 12.8);
  addInkOutline(funnel, 26);
  group.add(funnel);

  // 4. Stacked Container Blocks on forward deck
  const cCols = 3;
  const cTiers = 3;
  const cRows = 6;
  const cw = 2.6;
  const ch = 2.4;
  const cl = 5.2;

  for (let r = 0; r < cRows; r++) {
    for (let c = 0; c < cCols; c++) {
      for (let t = 0; t < cTiers; t++) {
        // Leave an aisle or vary stacks slightly for realism
        if (r === 2 && c === 1 && t === 2) continue;
        const colHex = containerColors[(r + c + t) % containerColors.length];
        const cMat = new THREE.MeshToonMaterial({ color: colHex, gradientMap: grad });
        const container = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.08, ch - 0.08, cl - 0.08), cMat);
        container.position.set(
          (c - (cCols - 1) / 2) * cw,
          shipH + 0.35 + ch / 2 + t * ch,
          2.0 + (r - cRows / 2) * cl
        );
        container.castShadow = true;
        container.receiveShadow = true;
        addInkOutline(container, 26);
        group.add(container);
      }
    }
  }

  // 5. Deck Cranes (Stahl-Ladekräne)
  for (const cz of [-6.0, 14.0]) {
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 4.2, 10), metalMat);
    craneBase.position.set(shipW / 2 - 1.2, shipH + 2.3, cz);
    addInkOutline(craneBase, 26);
    const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 12.0), metalMat);
    craneBoom.position.set(shipW / 2 - 1.2, shipH + 4.8, cz + 3.5);
    craneBoom.rotation.x = -0.35;
    addInkOutline(craneBoom, 26);
    group.add(craneBase, craneBoom);
  }

  mergeStaticGroupByMaterial(group);
  return group;
}

/**
 * Creates a smaller Harbor Tugboat (Hafenschlepper) with towing winch and fender tires.
 */
export function createTugboatRig(
  hullColor = '#f59e0b',
  comicGradient?: THREE.DataTexture
): THREE.Group {
  const grad = comicGradient ?? createComicGradientMap();
  const group = new THREE.Group();

  const hullMat = new THREE.MeshToonMaterial({ color: hullColor, gradientMap: grad });
  const deckMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });
  const houseMat = new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap: grad });
  const glassMat = new THREE.MeshToonMaterial({ color: '#38bdf8', gradientMap: grad });
  const tyreMat = new THREE.MeshToonMaterial({ color: '#18181b', gradientMap: grad });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 14.0), hullMat);
  hull.position.y = 1.2;
  hull.castShadow = true;
  addInkOutline(hull, 22);
  group.add(hull);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.25, 13.5), deckMat);
  deck.position.y = 2.45;
  group.add(deck);

  const house = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.6, 6.0), houseMat);
  house.position.set(0, 3.85, -1.0);
  house.castShadow = true;
  addInkOutline(house, 22);
  group.add(house);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.8, 5.2), houseMat);
  bridge.position.set(0, 5.5, -1.0);
  addInkOutline(bridge, 22);
  group.add(bridge);

  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(4.16, 1.1, 4.8), glassMat);
  bridgeGlass.position.set(0, 5.5, -1.0);
  group.add(bridgeGlass);

  // Rubber tyre fenders around bow
  for (let i = -2; i <= 2; i++) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10), tyreMat);
    tyre.rotation.z = Math.PI / 2;
    tyre.position.set(i * 0.9, 1.8, 7.05);
    group.add(tyre);
  }

  mergeStaticGroupByMaterial(group);
  return group;
}

/**
 * Creates massive Port Container Crane (Containerbrücke) on the wharf.
 */
export function createPortCraneRig(
  craneColor = '#eab308',
  comicGradient?: THREE.DataTexture
): THREE.Group {
  const grad = comicGradient ?? createComicGradientMap();
  const group = new THREE.Group();

  const steelMat = new THREE.MeshToonMaterial({ color: craneColor, gradientMap: grad });
  const darkMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad });

  // A-Frame legs
  for (const sx of [-4.5, 4.5]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 22.0, 1.2), steelMat);
    leg.position.set(sx, 11.0, 0);
    leg.rotation.z = sx < 0 ? 0.18 : -0.18;
    leg.castShadow = true;
    addInkOutline(leg, 26);
    group.add(leg);
  }

  // Overhead gantry bridge & cantilever arm over water
  const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.2, 26.0), steelMat);
  bridgeBeam.position.set(0, 21.0, 2.0);
  bridgeBeam.castShadow = true;
  addInkOutline(bridgeBeam, 26);
  group.add(bridgeBeam);

  // Machinery house on top
  const mHouse = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 5.5), darkMat);
  mHouse.position.set(0, 23.5, -2.0);
  mHouse.castShadow = true;
  addInkOutline(mHouse, 24);
  group.add(mHouse);

  mergeStaticGroupByMaterial(group);
  return group;
}
