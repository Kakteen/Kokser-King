import * as THREE from 'three';
import { ProceduralTextures, addInkOutline } from './materials';

/**
 * Reusable 3D Comic-Architecture Building Kit
 * Every helper constructs real protruding 3D geometry (sills, frames, mullions, shutters,
 * flower boxes, cantilevered balconies with railings & brackets, gutters/downspouts,
 * chimneys, dormers, bay windows, entrance doors with handles & house numbers, garages,
 * AC units, yard fences, mailboxes, trash bins, seating & garden foliage).
 *
 * Performance: tiny micro-details are appended to `detailGroup` (when provided) so
 * distant buildings can automatically toggle them via lightweight distance LOD.
 */

export interface ArchMaterials {
  grad: THREE.DataTexture;
  darkMetal: THREE.MeshToonMaterial;
  lightMetal: THREE.MeshToonMaterial;
  brass: THREE.MeshStandardMaterial;
  trimWhite: THREE.MeshToonMaterial;
  trimCream: THREE.MeshToonMaterial;
  trimGold: THREE.MeshToonMaterial;
  stonePlinth: THREE.MeshToonMaterial;
  concrete: THREE.MeshToonMaterial;
  wood: THREE.MeshToonMaterial;
  woodDark: THREE.MeshToonMaterial;
  glassReflective: THREE.MeshPhysicalMaterial;
  glassWarmLit: THREE.MeshPhysicalMaterial;
  glassCoolLit: THREE.MeshPhysicalMaterial;
  balconyGlass: THREE.MeshPhysicalMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshToonMaterial;
  foliageA: THREE.MeshToonMaterial;
  foliageB: THREE.MeshToonMaterial;
  bloomRed: THREE.MeshToonMaterial;
  bloomYellow: THREE.MeshToonMaterial;
  bloomPink: THREE.MeshToonMaterial;
  bloomPurple: THREE.MeshToonMaterial;
  trunk: THREE.MeshToonMaterial;
}

const _houseNumberTexCache = new Map<string, THREE.CanvasTexture>();
const _archMatCache = new WeakMap<ProceduralTextures, ArchMaterials>();

export function getArchMaterials(textures: ProceduralTextures): ArchMaterials {
  const existing = _archMatCache.get(textures);
  if (existing) return existing;
  const grad = textures.comicGradient;
  const mats: ArchMaterials = {
    grad,
    darkMetal: new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: grad }),
    lightMetal: new THREE.MeshToonMaterial({ color: '#cbd5e1', gradientMap: grad }),
    brass: new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.85, roughness: 0.25 }),
    trimWhite: new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap: grad }),
    trimCream: new THREE.MeshToonMaterial({ color: '#fef3c7', gradientMap: grad }),
    trimGold: new THREE.MeshToonMaterial({ color: '#fbbf24', gradientMap: grad }),
    stonePlinth: new THREE.MeshToonMaterial({
      color: '#cbd5e1',
      map: textures.stoneWall,
      gradientMap: grad,
    }),
    concrete: new THREE.MeshToonMaterial({
      color: '#e2e8f0',
      map: textures.concrete,
      gradientMap: grad,
    }),
    wood: new THREE.MeshToonMaterial({
      color: '#d9a066',
      map: textures.woodPlanks,
      gradientMap: grad,
    }),
    woodDark: new THREE.MeshToonMaterial({
      color: '#78350f',
      map: textures.woodPlanks,
      gradientMap: grad,
    }),
    glassReflective: new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.08,
      metalness: 0.42,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: '#0284c7',
      emissiveIntensity: 0.14,
    }),
    glassWarmLit: new THREE.MeshPhysicalMaterial({
      color: '#fef08a',
      roughness: 0.1,
      metalness: 0.25,
      clearcoat: 0.9,
      emissive: '#f59e0b',
      emissiveIntensity: 0.34,
    }),
    glassCoolLit: new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.08,
      metalness: 0.45,
      clearcoat: 1.0,
      emissive: '#38bdf8',
      emissiveIntensity: 0.24,
    }),
    balconyGlass: new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.56,
      roughness: 0.06,
      metalness: 0.32,
      clearcoat: 1.0,
      depthWrite: false,
    }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fde047',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    }),
    terracotta: new THREE.MeshToonMaterial({ color: '#c2410c', gradientMap: grad }),
    foliageA: new THREE.MeshToonMaterial({ color: '#22c55e', gradientMap: grad }),
    foliageB: new THREE.MeshToonMaterial({ color: '#15803d', gradientMap: grad }),
    bloomRed: new THREE.MeshToonMaterial({ color: '#ef4444', gradientMap: grad }),
    bloomYellow: new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: grad }),
    bloomPink: new THREE.MeshToonMaterial({ color: '#f472b6', gradientMap: grad }),
    bloomPurple: new THREE.MeshToonMaterial({ color: '#a855f7', gradientMap: grad }),
    trunk: new THREE.MeshToonMaterial({ color: '#78350f', gradientMap: grad }),
  };
  _archMatCache.set(textures, mats);
  return mats;
}

export function getHouseNumberTexture(label: string): THREE.CanvasTexture {
  const cached = _houseNumberTexCache.get(label);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 84);
  ctx.fillStyle = '#fefce8';
  ctx.font = 'bold 48px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _houseNumberTexCache.set(label, tex);
  return tex;
}

/** Simple deterministic hash for varied building styles without Math.random flicker. */
export function buildingHash(x: number, z: number, salt = 0): number {
  const n = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return Math.abs(n - Math.floor(n));
}

function getBloomMat(mats: ArchMaterials, idx: number): THREE.MeshToonMaterial {
  return [mats.bloomRed, mats.bloomYellow, mats.bloomPink, mats.bloomPurple][Math.abs(idx) % 4];
}

/**
 * Adds a real 3D recessed window with outer frame, protruding sill, top lintel,
 * reflective glass pane, cross mullions, optional angled wooden shutters, and optional flower box.
 */
export function add3DWindow(
  parent: THREE.Group,
  detailGroup: THREE.Group | null,
  mats: ArchMaterials,
  opts: {
    x: number;
    y: number;
    z: number;
    rotY?: number;
    w?: number;
    h?: number;
    lit?: 'warm' | 'cool' | 'dark';
    shutters?: boolean;
    shutterColor?: string;
    flowerBox?: boolean;
    flowerSeed?: number;
    frameMat?: THREE.Material;
    glowMeshes?: THREE.Mesh[];
  }
): THREE.Group {
  const w = opts.w ?? 1.45;
  const h = opts.h ?? 1.6;
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  if (opts.rotY) g.rotation.y = opts.rotY;
  parent.add(g);

  const frameMat = opts.frameMat ?? mats.trimWhite;

  // Outer recessed surround
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.14, 0.12), mats.darkMetal);
  back.position.z = 0.04;
  g.add(back);

  // 4-piece 3D frame around glass
  const frameDepth = 0.2;
  const t = 0.11;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, t, frameDepth), frameMat);
  topBar.position.set(0, h / 2 + t / 2 - 0.02, 0.09);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, t, frameDepth), frameMat);
  botBar.position.set(0, -h / 2 - t / 2 + 0.02, 0.09);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(t, h, frameDepth), frameMat);
  leftBar.position.set(-w / 2 - t / 2 + 0.02, 0, 0.09);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(t, h, frameDepth), frameMat);
  rightBar.position.set(w / 2 + t / 2 - 0.02, 0, 0.09);
  g.add(topBar, botBar, leftBar, rightBar);

  // Protruding stone window sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.14, 0.34), mats.trimCream);
  sill.position.set(0, -h / 2 - 0.11, 0.16);
  sill.castShadow = true;
  addInkOutline(sill, 28);
  g.add(sill);

  // Protruding top lintel cornice
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.16, 0.28), frameMat);
  lintel.position.set(0, h / 2 + 0.14, 0.13);
  addInkOutline(lintel, 28);
  g.add(lintel);

  // Reflective glass pane
  const gMat =
    opts.lit === 'warm'
      ? mats.glassWarmLit
      : opts.lit === 'cool'
        ? mats.glassCoolLit
        : mats.glassReflective;
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, 0.06), gMat);
  pane.position.z = 0.09;
  g.add(pane);
  if (opts.glowMeshes && opts.lit === 'warm') {
    opts.glowMeshes.push(pane);
  }

  // Micro-details (mullions, shutters, flower box) go into LOD group when available
  const localD = detailGroup ? new THREE.Group() : g;
  if (detailGroup) {
    localD.position.copy(g.position);
    localD.rotation.copy(g.rotation);
    detailGroup.add(localD);
  }

  // Cross mullions
  const vMull = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.08), frameMat);
  vMull.position.z = 0.14;
  const hMull = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.08), frameMat);
  hMull.position.set(0, h * 0.1, 0.14);
  localD.add(vMull, hMull);

  // Optional 3D shutters flanking the window
  if (opts.shutters) {
    const shutterMat = new THREE.MeshToonMaterial({
      color: opts.shutterColor ?? '#1d4ed8',
      gradientMap: mats.grad,
    });
    const sw = Math.min(0.46, w * 0.34);
    for (const side of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(sw, h + 0.06, 0.07), shutterMat);
      shutter.position.set(side * (w / 2 + t + sw * 0.45), 0, 0.14);
      shutter.rotation.y = side * -0.18;
      addInkOutline(shutter, 28);
      localD.add(shutter);
    }
  }

  // Optional 3D flower box sitting right on the sill
  if (opts.flowerBox) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.22, 0.26), mats.terracotta);
    box.position.set(0, -h / 2 + 0.04, 0.28);
    addInkOutline(box, 28);
    localD.add(box);
    const seed = opts.flowerSeed ?? 1;
    const count = 4;
    for (let i = 0; i < count; i++) {
      const fx = -w * 0.36 + (i / (count - 1)) * (w * 0.72);
      const leaf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.14, 0),
        i % 2 === 0 ? mats.foliageA : mats.foliageB
      );
      leaf.position.set(fx, -h / 2 + 0.2, 0.29);
      leaf.scale.set(1.1, 0.85, 0.9);
      localD.add(leaf);
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 6, 5),
        getBloomMat(mats, seed + i)
      );
      bloom.position.set(fx + (i % 2 === 0 ? 0.05 : -0.05), -h / 2 + 0.29, 0.33);
      localD.add(bloom);
    }
  }

  return g;
}

/**
 * Adds a real cantilevered 3D balcony with floor slab, underside corbel brackets/columns,
 * 3D railing (metal balusters, reflective glass panels, or timber slats), recessed balcony
 * door + sidelight behind, optional partial roof/pergola overhang, and optional planter!
 */
export function add3DBalcony(
  parent: THREE.Group,
  detailGroup: THREE.Group | null,
  mats: ArchMaterials,
  opts: {
    x: number;
    y: number;
    z: number;
    rotY?: number;
    w?: number;
    d?: number;
    railStyle?: 'metal' | 'glass' | 'wood';
    withRoof?: boolean;
    roofColor?: string;
    withPlanter?: boolean;
    withSupports?: boolean;
    withSeating?: boolean;
    flowerSeed?: number;
    glowMeshes?: THREE.Mesh[];
  }
): THREE.Group {
  const w = opts.w ?? 3.6;
  const d = opts.d ?? 1.45;
  const style = opts.railStyle ?? 'metal';
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  if (opts.rotY) g.rotation.y = opts.rotY;
  parent.add(g);

  // Solid slab with visible chamfered underside
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), mats.concrete);
  slab.position.set(0, 0, d / 2);
  slab.castShadow = true;
  slab.receiveShadow = true;
  addInkOutline(slab, 24);
  g.add(slab);

  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.14, 0.12, d + 0.12),
    style === 'wood' ? mats.woodDark : mats.trimWhite
  );
  lip.position.set(0, -0.1, d / 2);
  addInkOutline(lip, 26);
  g.add(lip);

  // Support brackets underneath (corbels) or full-height slender columns
  const bracketCount = w >= 5 ? 4 : 2;
  for (let i = 0; i < bracketCount; i++) {
    const bx = -w * 0.4 + (i / (bracketCount - 1)) * (w * 0.8);
    if (opts.withSupports && opts.y >= 2.2) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, opts.y, 0.18),
        style === 'wood' ? mats.wood : mats.trimWhite
      );
      col.position.set(bx, -opts.y / 2 - 0.1, d - 0.16);
      col.castShadow = true;
      addInkOutline(col, 26);
      g.add(col);
    } else {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, d * 0.62), mats.stonePlinth);
      corbel.position.set(bx, -0.34, d * 0.32);
      corbel.rotation.x = 0.28;
      addInkOutline(corbel, 28);
      g.add(corbel);
    }
  }

  // Railing height & style
  const railH = 1.02;
  const postMat = style === 'wood' ? mats.woodDark : style === 'glass' ? mats.lightMetal : mats.darkMetal;
  const handrail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.1, 0.12), postMat);
  handrail.position.set(0, railH, d - 0.06);
  addInkOutline(handrail, 26);
  g.add(handrail);
  const railSideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, d), postMat);
  railSideL.position.set(-w / 2 + 0.04, railH, d / 2);
  const railSideR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, d), postMat);
  railSideR.position.set(w / 2 - 0.04, railH, d / 2);
  g.add(railSideL, railSideR);

  // Corner posts
  for (const px of [-w / 2 + 0.06, w / 2 - 0.06]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, railH, 0.1), postMat);
    post.position.set(px, railH / 2 + 0.06, d - 0.06);
    g.add(post);
  }

  if (style === 'glass') {
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, railH - 0.18, 0.06), mats.balconyGlass);
    frontGlass.position.set(0, railH / 2 + 0.02, d - 0.06);
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH - 0.18, d - 0.16), mats.balconyGlass);
    sideGlassL.position.set(-w / 2 + 0.06, railH / 2 + 0.02, d / 2);
    const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH - 0.18, d - 0.16), mats.balconyGlass);
    sideGlassR.position.set(w / 2 - 0.06, railH / 2 + 0.02, d / 2);
    g.add(frontGlass, sideGlassL, sideGlassR);
  } else if (style === 'wood') {
    // Warm timber horizontal slats
    for (const ry of [0.34, 0.62, 0.86]) {
      const slatF = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.11, 0.06), mats.wood);
      slatF.position.set(0, ry, d - 0.06);
      const slatL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, d - 0.12), mats.wood);
      slatL.position.set(-w / 2 + 0.06, ry, d / 2);
      const slatR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, d - 0.12), mats.wood);
      slatR.position.set(w / 2 - 0.06, ry, d / 2);
      g.add(slatF, slatL, slatR);
    }
  } else {
    // Metal wrought-iron vertical balusters (real 3D bars)
    const barCount = Math.max(4, Math.floor(w / 0.38));
    for (let i = 1; i < barCount; i++) {
      const bx = -w / 2 + (i / barCount) * w;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, railH - 0.12, 0.05), mats.darkMetal);
      bar.position.set(bx, railH / 2 + 0.05, d - 0.06);
      g.add(bar);
    }
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.05, 0.06), mats.darkMetal);
    midBar.position.set(0, 0.24, d - 0.06);
    g.add(midBar);
  }

  // Balcony French doors & tall glass behind the balcony
  const doorW = Math.min(2.1, w * 0.56);
  const bFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, 2.35, 0.18), mats.trimWhite);
  bFrame.position.set(0, 1.28, 0.06);
  g.add(bFrame);
  const bGlass = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.08, 2.15, 0.08), mats.glassWarmLit);
  bGlass.position.set(0, 1.28, 0.11);
  g.add(bGlass);
  if (opts.glowMeshes) opts.glowMeshes.push(bGlass);
  const bMull = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.1), mats.trimWhite);
  bMull.position.set(0, 1.28, 0.14);
  g.add(bMull);

  // Optional partial roof / pergola overhang
  if (opts.withRoof) {
    const roofH = 2.68;
    const roofMat = opts.roofColor
      ? new THREE.MeshToonMaterial({ color: opts.roofColor, gradientMap: mats.grad })
      : mats.woodDark;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.2, d + 0.22), roofMat);
    canopy.position.set(0, roofH, d / 2 + 0.05);
    canopy.rotation.x = 0.08;
    canopy.castShadow = true;
    addInkOutline(canopy, 26);
    g.add(canopy);
    for (const px of [-w / 2 + 0.12, w / 2 - 0.12]) {
      const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, roofH - railH, 0.11), postMat);
      rPost.position.set(px, railH + (roofH - railH) / 2, d - 0.08);
      g.add(rPost);
    }
  }

  // Micro-details (planter & tiny seating) in LOD group
  const localD = detailGroup ? new THREE.Group() : g;
  if (detailGroup) {
    localD.position.copy(g.position);
    localD.rotation.copy(g.rotation);
    detailGroup.add(localD);
  }

  if (opts.withPlanter) {
    const pw = Math.min(1.5, w * 0.42);
    const pBox = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.26, 0.28), mats.terracotta);
    pBox.position.set(0, railH - 0.02, d + 0.08);
    addInkOutline(pBox, 28);
    localD.add(pBox);
    for (let i = 0; i < 3; i++) {
      const fx = (i - 1) * (pw * 0.3);
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.16, 0),
        i % 2 === 0 ? mats.foliageA : mats.foliageB
      );
      bush.position.set(fx, railH + 0.18, d + 0.08);
      localD.add(bush);
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 6, 5),
        getBloomMat(mats, (opts.flowerSeed ?? 2) + i)
      );
      fl.position.set(fx, railH + 0.29, d + 0.14);
      localD.add(fl);
    }
  }

  if (opts.withSeating && w >= 3.2 && d >= 1.3) {
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.06, 8), mats.trimWhite);
    table.position.set(w * 0.25, 0.62, d * 0.52);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.52, 6), mats.darkMetal);
    leg.position.set(w * 0.25, 0.36, d * 0.52);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), mats.wood);
    chair.position.set(w * 0.25 - 0.48, 0.32, d * 0.52);
    localD.add(table, leg, chair);
  }

  return g;
}

/**
 * Adds a detailed recessed main entrance door with steps, trim frame, paneled door,
 * brass handle, transom light, flanking exterior wall sconces, house number plate & canopy.
 */
export function add3DEntranceDoor(
  parent: THREE.Group,
  detailGroup: THREE.Group | null,
  mats: ArchMaterials,
  opts: {
    x: number;
    y: number;
    z: number;
    rotY?: number;
    doorColor?: string;
    canopyColor?: string;
    houseNumber?: string;
    withSteps?: boolean;
    withCanopy?: boolean;
    withColumns?: boolean;
    w?: number;
    h?: number;
    glowMeshes?: THREE.Mesh[];
  }
): THREE.Group {
  const dw = opts.w ?? 1.55;
  const dh = opts.h ?? 2.45;
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  if (opts.rotY) g.rotation.y = opts.rotY;
  parent.add(g);

  // Stone entry steps
  if (opts.withSteps !== false) {
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(dw + 1.15, 0.2, 1.05), mats.stonePlinth);
    step1.position.set(0, -0.22, 0.48);
    step1.receiveShadow = true;
    addInkOutline(step1, 26);
    g.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.85, 0.2, 0.65), mats.stonePlinth);
    step2.position.set(0, -0.02, 0.28);
    step2.receiveShadow = true;
    addInkOutline(step2, 26);
    g.add(step2);
  }

  // Outer door frame
  const fThick = 0.16;
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(fThick, dh + 0.2, 0.26), mats.trimWhite);
  frameL.position.set(-dw / 2 - fThick / 2 + 0.02, dh / 2, 0.1);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(fThick, dh + 0.2, 0.26), mats.trimWhite);
  frameR.position.set(dw / 2 + fThick / 2 - 0.02, dh / 2, 0.1);
  const frameT = new THREE.Mesh(new THREE.BoxGeometry(dw + fThick * 2, 0.22, 0.28), mats.trimWhite);
  frameT.position.set(0, dh + 0.08, 0.11);
  g.add(frameL, frameR, frameT);

  // Paneled door leaf
  const dMat = new THREE.MeshToonMaterial({
    color: opts.doorColor ?? '#7c2d12',
    gradientMap: mats.grad,
  });
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.04, dh - 0.04, 0.14), dMat);
  leaf.position.set(0, dh / 2, 0.08);
  addInkOutline(leaf, 25);
  g.add(leaf);

  // Door upper glass window + brass handle
  const localD = detailGroup ? new THREE.Group() : g;
  if (detailGroup) {
    localD.position.copy(g.position);
    localD.rotation.copy(g.rotation);
    detailGroup.add(localD);
  }
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.56, dh * 0.28, 0.05), mats.glassWarmLit);
  doorGlass.position.set(0, dh * 0.68, 0.15);
  localD.add(doorGlass);
  if (opts.glowMeshes) opts.glowMeshes.push(doorGlass);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.12), mats.brass);
  handle.position.set(dw * 0.34, dh * 0.42, 0.2);
  localD.add(handle);

  // Flanking exterior wall sconces
  for (const sx of [-dw / 2 - 0.42, dw / 2 + 0.42]) {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.16), mats.darkMetal);
    mount.position.set(sx, dh * 0.72, 0.09);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), mats.lampGlow);
    bulb.position.set(sx, dh * 0.72, 0.18);
    localD.add(mount, bulb);
    if (opts.glowMeshes) opts.glowMeshes.push(bulb);
  }

  // House number plaque
  if (opts.houseNumber) {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.34, 0.06),
      new THREE.MeshBasicMaterial({ map: getHouseNumberTexture(opts.houseNumber) })
    );
    plate.position.set(dw / 2 + 0.42, dh * 0.48, 0.08);
    localD.add(plate);
  }

  // Entrance canopy / portico
  if (opts.withCanopy !== false) {
    const cMat = new THREE.MeshToonMaterial({
      color: opts.canopyColor ?? '#334155',
      gradientMap: mats.grad,
    });
    const cd = opts.withColumns ? 1.85 : 1.25;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(dw + 1.15, 0.2, cd), cMat);
    canopy.position.set(0, dh + 0.42, cd / 2);
    canopy.rotation.x = opts.withColumns ? 0.04 : 0.14;
    canopy.castShadow = true;
    addInkOutline(canopy, 25);
    g.add(canopy);
    if (opts.withColumns) {
      for (const cx of [-dw / 2 - 0.36, dw / 2 + 0.36]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, dh + 0.38, 8), mats.trimWhite);
        col.position.set(cx, (dh + 0.38) / 2, cd - 0.18);
        col.castShadow = true;
        addInkOutline(col, 30);
        g.add(col);
      }
    } else {
      for (const bx of [-dw / 2 - 0.3, dw / 2 + 0.3]) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.72), mats.darkMetal);
        br.position.set(bx, dh + 0.12, 0.38);
        br.rotation.x = 0.55;
        g.add(br);
      }
    }
  }

  return g;
}

/** Adds roof eaves gutter + vertical corner downspout pipe. */
export function add3DGutterAndDownspout(
  detailGroup: THREE.Group,
  mats: ArchMaterials,
  opts: { w: number; d: number; yRoof: number; side?: 1 | -1 }
): void {
  const s = opts.side ?? 1;
  // Front & back gutters
  for (const gz of [opts.d / 2 + 0.14, -opts.d / 2 - 0.14]) {
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.55, 0.14, 0.18), mats.darkMetal);
    gutter.position.set(0, opts.yRoof, gz);
    detailGroup.add(gutter);
  }
  // Vertical corner downspout running down to the ground
  const pipeH = opts.yRoof;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, pipeH, 6), mats.darkMetal);
  pipe.position.set(s * (opts.w / 2 + 0.14), pipeH / 2, opts.d / 2 + 0.12);
  detailGroup.add(pipe);
  // Bottom elbow
  const elbow = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.34), mats.darkMetal);
  elbow.position.set(s * (opts.w / 2 + 0.14), 0.14, opts.d / 2 + 0.25);
  detailGroup.add(elbow);
}

/** Adds a detailed brick/stone chimney with stepped crown and clay pots. */
export function add3DChimney(
  parent: THREE.Group,
  mats: ArchMaterials,
  textures: ProceduralTextures,
  x: number,
  yBase: number,
  z: number,
  h = 2.6
): void {
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, h, 0.95),
    new THREE.MeshToonMaterial({ color: '#b45309', map: textures.brick, gradientMap: mats.grad })
  );
  shaft.position.set(x, yBase + h / 2, z);
  shaft.castShadow = true;
  addInkOutline(shaft, 24);
  parent.add(shaft);

  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 1.22), mats.stonePlinth);
  crown.position.set(x, yBase + h + 0.1, z);
  addInkOutline(crown, 24);
  parent.add(crown);

  for (const px of [-0.22, 0.22]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.42, 8), mats.terracotta);
    pot.position.set(x + px, yBase + h + 0.4, z);
    parent.add(pot);
  }
}

/** Adds a pitched-roof 3D dormer window protruding from a sloped roof. */
export function add3DDormer(
  parent: THREE.Group,
  mats: ArchMaterials,
  opts: { x: number; y: number; z: number; rotY?: number; roofMat: THREE.Material; wallColor: string; glowMeshes?: THREE.Mesh[] }
): void {
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  if (opts.rotY) g.rotation.y = opts.rotY;
  parent.add(g);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.55, 1.9),
    new THREE.MeshToonMaterial({ color: opts.wallColor, gradientMap: mats.grad })
  );
  body.castShadow = true;
  addInkOutline(body, 24);
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.62, 1.05, 4), opts.roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(0.95, 1, 1.08);
  roof.position.y = 1.25;
  roof.castShadow = true;
  addInkOutline(roof, 24);
  g.add(roof);

  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.12), mats.trimWhite);
  winFrame.position.set(0, 0.05, 0.96);
  g.add(winFrame);
  const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.08), mats.glassWarmLit);
  winGlass.position.set(0, 0.05, 1.01);
  g.add(winGlass);
  if (opts.glowMeshes) opts.glowMeshes.push(winGlass);
}

/** Adds a protruding 3D bay window (Erker) with angled glass panes and mini roof. */
export function add3DBayWindow(
  parent: THREE.Group,
  mats: ArchMaterials,
  opts: { x: number; y: number; z: number; rotY?: number; wallColor: string; roofColor: string; glowMeshes?: THREE.Mesh[] }
): void {
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  if (opts.rotY) g.rotation.y = opts.rotY;
  parent.add(g);

  const wMat = new THREE.MeshToonMaterial({ color: opts.wallColor, gradientMap: mats.grad });
  const rMat = new THREE.MeshToonMaterial({ color: opts.roofColor, gradientMap: mats.grad });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, 1.05), mats.stonePlinth);
  base.position.set(0, -1.1, 0.5);
  addInkOutline(base, 26);
  g.add(base);

  const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 0.95), wMat);
  box.position.set(0, 0.1, 0.46);
  box.castShadow = true;
  addInkOutline(box, 24);
  g.add(box);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.32, 1.25), rMat);
  cap.position.set(0, 1.25, 0.54);
  cap.rotation.x = 0.16;
  cap.castShadow = true;
  addInkOutline(cap, 24);
  g.add(cap);

  for (const wx of [-0.7, 0, 0.7]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.35, 0.08), mats.glassWarmLit);
    pane.position.set(wx, 0.12, 0.96);
    g.add(pane);
    if (opts.glowMeshes) opts.glowMeshes.push(pane);
  }
}

/** Proper pitched gable/hipped roof with overhanging eaves and fascia trim. */
export function add3DHipRoof(
  parent: THREE.Group,
  mats: ArchMaterials,
  opts: { w: number; d: number; yBase: number; roofH: number; roofMat: THREE.Material; fasciaColor?: string }
): void {
  const fMat = opts.fasciaColor
    ? new THREE.MeshToonMaterial({ color: opts.fasciaColor, gradientMap: mats.grad })
    : mats.trimWhite;

  const eave = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 1.1, 0.24, opts.d + 1.1), fMat);
  eave.position.y = opts.yBase + 0.12;
  eave.castShadow = true;
  addInkOutline(eave, 24);
  parent.add(eave);

  const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT2 * 0.5, opts.roofH, 4), opts.roofMat);
  cone.rotation.y = Math.PI / 4;
  cone.scale.set(opts.w + 1.25, 1, opts.d + 1.25);
  cone.position.y = opts.yBase + 0.22 + opts.roofH / 2;
  cone.castShadow = true;
  cone.receiveShadow = true;
  addInkOutline(cone, 22);
  parent.add(cone);

  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.4, opts.w * 0.18), 0.18, 0.22),
    mats.darkMetal
  );
  ridge.position.y = opts.yBase + 0.22 + opts.roofH;
  parent.add(ridge);
}

/** Wall-mounted 3D AC unit with dark fan grille and brackets. */
export function add3DAcUnit(
  detailGroup: THREE.Group,
  mats: ArchMaterials,
  x: number,
  y: number,
  z: number,
  rotY = 0
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  detailGroup.add(g);

  const casing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.42), mats.lightMetal);
  casing.castShadow = true;
  addInkOutline(casing, 28);
  g.add(casing);

  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 10), mats.darkMetal);
  fan.rotation.x = Math.PI / 2;
  fan.position.set(-0.14, 0, 0.22);
  g.add(fan);

  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.04), mats.darkMetal);
  vent.position.set(0.28, 0, 0.22);
  g.add(vent);
}

/** Adds an attached 3D garage wing with sectional door, top glazing, lamp & driveway apron. */
export function add3DGarage(
  parent: THREE.Group,
  mats: ArchMaterials,
  textures: ProceduralTextures,
  opts: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    wallColor: string;
    roofColor: string;
    double?: boolean;
    glowMeshes?: THREE.Mesh[];
  }
): void {
  const g = new THREE.Group();
  g.position.set(opts.x, 0, opts.z);
  parent.add(g);

  const base = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.3, 0.36, opts.d + 0.3), mats.stonePlinth);
  base.position.y = 0.18;
  addInkOutline(base, 26);
  g.add(base);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(opts.w, opts.h, opts.d),
    new THREE.MeshToonMaterial({ color: opts.wallColor, map: textures.stucco, gradientMap: mats.grad })
  );
  body.position.y = 0.36 + opts.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  addInkOutline(body, 22);
  g.add(body);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(opts.w + 0.45, 0.32, opts.d + 0.45),
    new THREE.MeshToonMaterial({ color: opts.roofColor, gradientMap: mats.grad })
  );
  roof.position.y = 0.36 + opts.h + 0.16;
  roof.castShadow = true;
  addInkOutline(roof, 24);
  g.add(roof);

  // Recessed sectional garage door with glass strip
  const doorW = opts.w * 0.8;
  const doorH = Math.min(2.65, opts.h - 0.55);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, doorH + 0.18, 0.2), mats.trimWhite);
  frame.position.set(0, 0.36 + doorH / 2, opts.d / 2 + 0.04);
  g.add(frame);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(doorW, doorH, 0.12),
    new THREE.MeshToonMaterial({ color: '#e2e8f0', map: textures.corrugated, gradientMap: mats.grad })
  );
  door.position.set(0, 0.36 + doorH / 2, opts.d / 2 + 0.09);
  addInkOutline(door, 26);
  g.add(door);

  const glassStrip = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.86, 0.34, 0.05), mats.glassReflective);
  glassStrip.position.set(0, 0.36 + doorH - 0.36, opts.d / 2 + 0.15);
  g.add(glassStrip);

  // Concrete driveway apron in front of garage
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(opts.w * 0.92, 0.08, 3.6),
    new THREE.MeshToonMaterial({ color: '#94a3b8', map: textures.concrete, gradientMap: mats.grad })
  );
  apron.position.set(0, 0.04, opts.d / 2 + 1.8);
  apron.receiveShadow = true;
  g.add(apron);

  // Side garage sconce lamp
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.16), mats.lampGlow);
  lamp.position.set(-opts.w * 0.42, 0.36 + doorH - 0.2, opts.d / 2 + 0.12);
  g.add(lamp);
  if (opts.glowMeshes) opts.glowMeshes.push(lamp);
}

/** Adds front yard landscaping & details (lawn, fence segments, mailbox, trash bin, shrubs, blooms, path lamp). */
export function add3DYardProps(
  detailGroup: THREE.Group,
  mats: ArchMaterials,
  textures: ProceduralTextures,
  opts: {
    w: number;
    dFront: number;
    zStart: number;
    fenceStyle?: 'picket' | 'iron' | 'stone' | 'hedge';
    hasMailbox?: boolean;
    hasTrashBin?: boolean;
    hasPathLamp?: boolean;
    hasSeating?: boolean;
    seed?: number;
    glowMeshes?: THREE.Mesh[];
  }
): void {
  const g = new THREE.Group();
  g.position.set(0, 0, opts.zStart);
  detailGroup.add(g);

  // Front lawn bed
  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(opts.w + 1.2, 0.06, opts.dFront),
    new THREE.MeshToonMaterial({ map: textures.grass, gradientMap: mats.grad })
  );
  lawn.position.set(0, 0.03, opts.dFront / 2);
  lawn.receiveShadow = true;
  g.add(lawn);

  // Stepping-stone entrance walkway centered at x=0 (always keeps doorway clear)
  const walk = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.08, opts.dFront + 0.2),
    new THREE.MeshToonMaterial({ map: textures.parkPath, gradientMap: mats.grad })
  );
  walk.position.set(0, 0.04, opts.dFront / 2);
  walk.receiveShadow = true;
  g.add(walk);

  // Low front fence flanking the central walkway
  const fStyle = opts.fenceStyle ?? 'picket';
  const sideSpan = Math.max(1.2, (opts.w + 0.6) / 2 - 1.35);
  for (const s of [-1, 1]) {
    const fx = s * (1.35 + sideSpan / 2);
    if (fStyle === 'hedge') {
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, 0.85, 0.6), mats.foliageB);
      hedge.position.set(fx, 0.43, opts.dFront - 0.35);
      hedge.castShadow = true;
      addInkOutline(hedge, 26);
      g.add(hedge);
    } else if (fStyle === 'stone') {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, 0.72, 0.36), mats.stonePlinth);
      wall.position.set(fx, 0.36, opts.dFront - 0.25);
      wall.castShadow = true;
      addInkOutline(wall, 26);
      g.add(wall);
    } else {
      const fMat = fStyle === 'iron' ? mats.darkMetal : mats.trimWhite;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, 0.08, 0.08), fMat);
      rail.position.set(fx, 0.62, opts.dFront - 0.18);
      const rail2 = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, 0.08, 0.08), fMat);
      rail2.position.set(fx, 0.28, opts.dFront - 0.18);
      g.add(rail, rail2);
      const pickets = Math.max(3, Math.floor(sideSpan / 0.55));
      for (let i = 0; i <= pickets; i++) {
        const px = s * (1.35 + (i / pickets) * sideSpan);
        const picket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.08), fMat);
        picket.position.set(px, 0.44, opts.dFront - 0.18);
        g.add(picket);
      }
    }
  }

  // Flowering shrubs on both sides near facade
  const seed = opts.seed ?? 0;
  for (const s of [-1, 1]) {
    const sx = s * Math.min(opts.w * 0.38, 4.2);
    const shrub = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55, 0),
      s === 1 ? mats.foliageA : mats.foliageB
    );
    shrub.position.set(sx, 0.44, 0.75);
    shrub.scale.set(1.2, 0.82, 0.95);
    shrub.castShadow = true;
    addInkOutline(shrub, 30);
    g.add(shrub);
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 6, 5),
        getBloomMat(mats, seed + k + (s > 0 ? 2 : 0))
      );
      b.position.set(sx + (k - 1) * 0.24, 0.72 + (k % 2) * 0.08, 1.05);
      g.add(b);
    }
  }

  if (opts.hasMailbox) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), mats.woodDark);
    post.position.set(1.55, 0.52, opts.dFront - 0.55);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 0.48),
      new THREE.MeshToonMaterial({ color: '#dc2626', gradientMap: mats.grad })
    );
    box.position.set(1.55, 1.12, opts.dFront - 0.55);
    addInkOutline(box, 26);
    g.add(post, box);
  }

  if (opts.hasTrashBin) {
    const bin = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.86, 0.56),
      new THREE.MeshToonMaterial({ color: '#166534', gradientMap: mats.grad })
    );
    bin.position.set(-opts.w * 0.42, 0.43, 0.55);
    bin.castShadow = true;
    addInkOutline(bin, 26);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), mats.darkMetal);
    lid.position.set(-opts.w * 0.42, 0.9, 0.55);
    g.add(bin, lid);
  }

  if (opts.hasPathLamp) {
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 8), mats.darkMetal);
    lp.position.set(-1.5, 0.68, opts.dFront - 0.55);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), mats.lampGlow);
    lb.position.set(-1.5, 1.45, opts.dFront - 0.55);
    g.add(lp, lb);
    if (opts.glowMeshes) opts.glowMeshes.push(lb);
  }

  if (opts.hasSeating) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.14, 0.48), mats.wood);
    bench.position.set(-opts.w * 0.24, 0.44, 1.35);
    addInkOutline(bench, 26);
    const bl1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.4), mats.darkMetal);
    bl1.position.set(-opts.w * 0.24 - 0.62, 0.21, 1.35);
    const bl2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.4), mats.darkMetal);
    bl2.position.set(-opts.w * 0.24 + 0.62, 0.21, 1.35);
    g.add(bench, bl1, bl2);
  }
}

/** Corner vertical pilasters / quoins that break up rectangular wall edges on any building. */
export function add3DCornerPilasters(
  parent: THREE.Group,
  mats: ArchMaterials,
  w: number,
  h: number,
  d: number,
  yBottom = 0.58,
  mat?: THREE.Material
): void {
  const pm = mat ?? mats.trimCream;
  const pSize = Math.min(0.62, Math.max(0.32, Math.min(w, d) * 0.04));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(pSize, h, pSize), pm);
      pil.position.set(sx * (w / 2 - pSize * 0.22), yBottom + h / 2, sz * (d / 2 - pSize * 0.22));
      addInkOutline(pil, 26);
      parent.add(pil);
    }
  }
}
