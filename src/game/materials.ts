import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  plainAsphalt: THREE.CanvasTexture;
  crosswalk: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  glassFacade: THREE.CanvasTexture;
  glassEmissive: THREE.CanvasTexture;
  corrugated: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  shopInterior: THREE.CanvasTexture;
  openNeon: THREE.CanvasTexture;
  waterTower: THREE.CanvasTexture;
  sunHalo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  benzieCrest: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  roofTiles: THREE.CanvasTexture;
  woodPlanks: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  stucco: THREE.CanvasTexture;
  parkPath: THREE.CanvasTexture;
  cobblestone: THREE.CanvasTexture;
  manholeCover: THREE.CanvasTexture;
  trafficSigns: THREE.CanvasTexture;
  roundaboutAsphalt: THREE.CanvasTexture;
  roundaboutSign: THREE.CanvasTexture;
  yieldSign: THREE.CanvasTexture;
  chevronBoard: THREE.CanvasTexture;
  comicGradient: THREE.DataTexture;
  billboardTextures: THREE.CanvasTexture[];
  anisotropy: number;
}

const _sharedInkMaterials = new Map<string, THREE.LineBasicMaterial>();

/**
 * Adds crisp comic-book black ink edge lines to a mesh.
 * Reuses shared LineBasicMaterial instances per color/opacity for minimal draw-state overhead.
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thresholdAngle = 22,
  color = '#0b0b12',
  opacity = 0.88
): THREE.LineSegments {
  const key = `${color}_${opacity}`;
  let lineMat = _sharedInkMaterials.get(key);
  if (!lineMat) {
    lineMat = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
    });
    _sharedInkMaterials.set(key, lineMat);
  }
  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edgesGeo, lineMat);
  lines.scale.setScalar(1.002);
  lines.raycast = () => {};
  mesh.add(lines);
  return lines;
}

/**
 * Creates a crisp 4-band cel-shading gradient map for THREE.MeshToonMaterial.
 */
export function createComicGradientMap(): THREE.DataTexture {
  // 4 distinct graphic comic shading steps: deep shade, mid-shade, lit, bright highlight
  const data = new Uint8Array([
    98, 98, 98, 255,
    158, 158, 158, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createSignTexture(
  title: string,
  bgColor = '#fef3c7',
  textColor = '#0b0b12',
  accentColor = '#16a34a',
  withCross = false
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle comic halftone corner stripe
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 114, 512, 14);

  // Thick comic black ink border
  ctx.strokeStyle = '#0b0b12';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 118);

  if (withCross) {
    ctx.fillStyle = '#0b0b12';
    ctx.fillRect(36, 48, 56, 20);
    ctx.fillRect(54, 30, 20, 56);
    ctx.fillStyle = accentColor;
    ctx.fillRect(34, 46, 56, 20);
    ctx.fillRect(52, 28, 20, 56);
    ctx.strokeStyle = '#0b0b12';
    ctx.lineWidth = 3;
    ctx.strokeRect(34, 46, 56, 20);
    ctx.strokeRect(52, 28, 20, 56);
  }

  ctx.font = 'bold 42px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = withCross ? 'left' : 'center';
  const tx = withCross ? 112 : 256;
  // Crisp comic offset drop shadow
  ctx.fillStyle = textColor === '#ffffff' || textColor === '#f4f4f5' ? '#0b0b12' : 'rgba(11,11,18,0.22)';
  ctx.fillText(title, tx + 3, 69);
  ctx.fillStyle = textColor;
  ctx.fillText(title, tx, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createComicBillboardTexture(
  headline: string,
  sub: string,
  bgA: string,
  bgB: string,
  accent: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, bgA);
  grad.addColorStop(1, bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Comic sunburst rays
  ctx.save();
  ctx.translate(410, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const a1 = (i * Math.PI) / 6;
    const a2 = a1 + 0.22;
    ctx.lineTo(Math.cos(a1) * 520, Math.sin(a1) * 520);
    ctx.lineTo(Math.cos(a2) * 520, Math.sin(a2) * 520);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Accent diagonal ribbon
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 180);
  ctx.lineTo(512, 150);
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // Halftone dots bottom corner
  ctx.fillStyle = 'rgba(11,11,18,0.16)';
  for (let y = 18; y < 140; y += 18) {
    for (let x = 18; x < 160; x += 18) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Headline with thick comic stroke
  ctx.font = 'bold 58px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#0b0b12';
  ctx.strokeText(headline, 256, 98);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(headline, 256, 98);

  // Subtitle
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0b0b12';
  ctx.fillText(sub, 256, 206);

  // Outer comic frame
  ctx.strokeStyle = '#0b0b12';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 496, 240);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const comicGradient = createComicGradientMap();

  // 1. Crisp Graphic Comic Asphalt (slate-blue road with bold yellow dashes)
  const [asphCanvas, asphCtx] = makeCanvas(256, 256);
  asphCtx.fillStyle = '#2d3340';
  asphCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    asphCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(11,11,18,0.12)';
    asphCtx.fillRect(x, y, 4, 4);
  }
  // 1a. Plain Asphalt (for intersections & roundabout aprons without yellow dashes)
  const [plainAsphCanvas, plainAsphCtx] = makeCanvas(256, 256);
  plainAsphCtx.drawImage(asphCanvas, 0, 0);
  const plainAsphalt = finalizeTexture(plainAsphCanvas, aniso, 1, 1, true);

  // Crisp outer ink curbs & white lane edges
  asphCtx.fillStyle = '#0b0b12';
  asphCtx.fillRect(0, 0, 8, 256);
  asphCtx.fillRect(248, 0, 8, 256);
  asphCtx.fillStyle = '#f8fafc';
  asphCtx.fillRect(12, 0, 6, 256);
  asphCtx.fillRect(238, 0, 6, 256);
  // Bold comic yellow dashed center line with black ink outline
  for (const dy of [16, 144]) {
    asphCtx.fillStyle = '#0b0b12';
    asphCtx.fillRect(119, dy - 3, 18, 92);
    asphCtx.fillStyle = '#facc15';
    asphCtx.fillRect(122, dy, 12, 86);
  }
  const asphalt = finalizeTexture(asphCanvas, aniso, 1, 1, true);

  // 1b. Crisp White Zebra Crosswalk with Black Ink Outline
  const [cwCanvas, cwCtx] = makeCanvas(256, 128);
  cwCtx.clearRect(0, 0, 256, 128);
  for (let x = 12; x < 244; x += 36) {
    cwCtx.fillStyle = '#0b0b12';
    cwCtx.fillRect(x - 2, 10, 24, 108);
    cwCtx.fillStyle = '#fefce8';
    cwCtx.fillRect(x, 12, 20, 104);
  }
  const crosswalk = new THREE.CanvasTexture(cwCanvas);
  crosswalk.colorSpace = THREE.SRGBColorSpace;
  crosswalk.anisotropy = aniso;

  // 2. Warm Sunlit Comic Sidewalk Slabs with Crisp Ink Mortar
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#c4bab0';
  swCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const tint = (x / 64 + y / 64) % 2 === 0 ? '#d6ccc2' : '#c9bfb5';
      swCtx.fillStyle = tint;
      swCtx.fillRect(x + 3, y + 3, 58, 58);
      // Comic highlight bevel on top-left
      swCtx.fillStyle = 'rgba(255,255,255,0.28)';
      swCtx.fillRect(x + 4, y + 4, 56, 6);
      // Crisp dark ink slab line
      swCtx.strokeStyle = '#3b3532';
      swCtx.lineWidth = 4;
      swCtx.strokeRect(x, y, 64, 64);
    }
  }
  const sidewalk = finalizeTexture(swCanvas, aniso, 46, 46, true);

  // 3. Comic-Art Brick & Window Facade (neutral-warm base so building color tints pop!)
  const [brCanvas, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#f5ebe0';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const offset = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      const v = 224 + ((x * 7 + y * 13) % 28);
      brCtx.fillStyle = `rgb(${v},${v - 8},${v - 14})`;
      brCtx.fillRect(x + offset + 2, y + 2, 28, 12);
      // Comic ink mortar
      brCtx.strokeStyle = 'rgba(18, 18, 28, 0.34)';
      brCtx.lineWidth = 2;
      brCtx.strokeRect(x + offset + 1, y + 1, 30, 14);
    }
  }
  // Crisp Comic Windows with ink frames, shutters, sills & diagonal specular sheen
  for (let wy = 24; wy < 240; wy += 64) {
    for (let wx = 18; wx < 238; wx += 64) {
      const isLit = ((wx + wy) % 128) === 42 || ((wx * 3 + wy) % 5) === 0;
      // Window recess shadow
      brCtx.fillStyle = '#0b0b12';
      brCtx.fillRect(wx - 4, wy - 4, 38, 46);
      // Glass pane
      brCtx.fillStyle = isLit ? '#fde047' : '#38bdf8';
      brCtx.fillRect(wx, wy, 30, 38);
      // Upper half sky reflection / diagonal comic slash
      brCtx.fillStyle = isLit ? '#fef9c3' : '#bae6fd';
      brCtx.beginPath();
      brCtx.moveTo(wx, wy + 22);
      brCtx.lineTo(wx + 20, wy);
      brCtx.lineTo(wx + 30, wy);
      brCtx.lineTo(wx + 6, wy + 38);
      brCtx.lineTo(wx, wy + 38);
      brCtx.closePath();
      brCtx.fill();
      // White frame mullions
      brCtx.fillStyle = '#0b0b12';
      brCtx.fillRect(wx + 13, wy, 4, 38);
      brCtx.fillRect(wx, wy + 17, 30, 4);
      // Crisp comic window sill
      brCtx.fillStyle = '#e7e5e4';
      brCtx.fillRect(wx - 6, wy + 38, 42, 7);
      brCtx.strokeStyle = '#0b0b12';
      brCtx.lineWidth = 3;
      brCtx.strokeRect(wx - 6, wy + 38, 42, 7);
    }
  }
  const brick = finalizeTexture(brCanvas, aniso, 2, 2, true);

  // 4. Stylized Comic Glass Skyscraper Curtain Wall + Vibrant Night Emissive Map
  const [glCanvas, glCtx] = makeCanvas(256, 256);
  const [emCanvas, emCtx] = makeCanvas(256, 256);
  glCtx.fillStyle = '#0b0b12';
  glCtx.fillRect(0, 0, 256, 256);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 256);

  for (let y = 6; y < 256; y += 32) {
    for (let x = 6; x < 256; x += 32) {
      const r = (x * 17 + y * 31) % 10;
      const lit = r > 3;
      // Vibrant comic sky/teal glass panes
      glCtx.fillStyle = lit ? (r > 7 ? '#fef08a' : '#38bdf8') : '#1e3a5f';
      glCtx.fillRect(x, y, 24, 24);

      // Bold comic diagonal specular slash
      glCtx.fillStyle = 'rgba(255,255,255,0.45)';
      glCtx.beginPath();
      glCtx.moveTo(x + 2, y + 18);
      glCtx.lineTo(x + 16, y + 2);
      glCtx.lineTo(x + 22, y + 2);
      glCtx.lineTo(x + 8, y + 22);
      glCtx.closePath();
      glCtx.fill();

      // Thick comic ink border around each pane
      glCtx.strokeStyle = '#0b0b12';
      glCtx.lineWidth = 3;
      glCtx.strokeRect(x, y, 24, 24);

      if (lit) {
        const warm = r > 6;
        emCtx.fillStyle = warm ? '#fde047' : '#67e8f9';
        emCtx.fillRect(x + 1, y + 1, 22, 22);
      }
    }
  }
  const glassFacade = finalizeTexture(glCanvas, aniso, 2, 3, true);
  const glassEmissive = finalizeTexture(emCanvas, aniso, 2, 3, true);

  // 5. Comic Corrugated Metal (bold cel-shaded ribs + ink lines + rivets)
  const [coCanvas, coCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x += 24) {
    coCtx.fillStyle = '#f4f4f5';
    coCtx.fillRect(x, 0, 10, 256);
    coCtx.fillStyle = '#cbd5e1';
    coCtx.fillRect(x + 10, 0, 10, 256);
    coCtx.fillStyle = '#0b0b12';
    coCtx.fillRect(x + 20, 0, 4, 256);
  }
  // Horizontal seam with rivets
  for (let y = 64; y < 256; y += 64) {
    coCtx.fillStyle = '#0b0b12';
    coCtx.fillRect(0, y, 256, 3);
    for (let x = 12; x < 256; x += 24) {
      coCtx.fillStyle = '#334155';
      coCtx.beginPath();
      coCtx.arc(x, y - 8, 2.5, 0, Math.PI * 2);
      coCtx.fill();
    }
  }
  const corrugated = finalizeTexture(coCanvas, aniso, 3, 1, true);

  // 6. Graphic Comic Concrete Panels (neutral light so tint pops cleanly)
  const [cnCanvas, cnCtx] = makeCanvas(256, 256);
  cnCtx.fillStyle = '#e5e7eb';
  cnCtx.fillRect(0, 0, 256, 256);
  // Subtle halftone shadow strip on bottom of each panel
  for (let y = 0; y < 256; y += 64) {
    cnCtx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    cnCtx.fillRect(0, y + 48, 256, 16);
    // Bold panel seam
    cnCtx.fillStyle = '#0b0b12';
    cnCtx.fillRect(0, y, 256, 4);
    for (let x = 16; x < 256; x += 64) {
      cnCtx.fillStyle = 'rgba(15,23,42,0.16)';
      cnCtx.beginPath();
      cnCtx.arc(x, y + 14, 2.5, 0, Math.PI * 2);
      cnCtx.arc(x + 32, y + 14, 2.5, 0, Math.PI * 2);
      cnCtx.fill();
    }
  }
  // Vertical panel seams
  for (let x = 0; x < 256; x += 128) {
    cnCtx.fillStyle = '#0b0b12';
    cnCtx.fillRect(x, 0, 3, 256);
  }
  // Comic accent square windows
  for (let wy = 18; wy < 256; wy += 64) {
    for (let wx = 26; wx < 256; wx += 64) {
      cnCtx.fillStyle = '#0b0b12';
      cnCtx.fillRect(wx - 3, wy - 3, 30, 28);
      cnCtx.fillStyle = ((wx + wy) % 128 === 44) ? '#fef08a' : '#38bdf8';
      cnCtx.fillRect(wx, wy, 24, 22);
      cnCtx.fillStyle = 'rgba(255,255,255,0.45)';
      cnCtx.fillRect(wx + 2, wy + 2, 10, 8);
    }
  }
  const concrete = finalizeTexture(cnCanvas, aniso, 2, 2, true);

  // 7. Bright Comic Shopfront Interior Shelves
  const [siCanvas, siCtx] = makeCanvas(512, 256);
  const siGrad = siCtx.createLinearGradient(0, 0, 0, 256);
  siGrad.addColorStop(0, '#fef3c7');
  siGrad.addColorStop(0.35, '#fde68a');
  siGrad.addColorStop(1, '#78350f');
  siCtx.fillStyle = siGrad;
  siCtx.fillRect(0, 0, 512, 256);
  // Comic ceiling lights
  siCtx.fillStyle = '#ffffff';
  siCtx.fillRect(42, 14, 172, 16);
  siCtx.fillRect(298, 14, 172, 16);
  siCtx.strokeStyle = '#0b0b12';
  siCtx.lineWidth = 4;
  siCtx.strokeRect(42, 14, 172, 16);
  siCtx.strokeRect(298, 14, 172, 16);
  const itemColors = ['#0ea5e9', '#22c55e', '#f97316', '#ef4444', '#a855f7', '#facc15'];
  for (let row = 78; row <= 198; row += 42) {
    siCtx.fillStyle = '#0b0b12';
    siCtx.fillRect(18, row + 24, 476, 10);
    siCtx.fillStyle = '#92400e';
    siCtx.fillRect(20, row + 26, 472, 6);
    for (let x = 28; x < 480; x += 26) {
      if ((x + row) % 9 === 0) continue;
      siCtx.fillStyle = itemColors[(x + row) % itemColors.length];
      siCtx.fillRect(x, row + 2, 18, 22);
      siCtx.strokeStyle = '#0b0b12';
      siCtx.lineWidth = 2.5;
      siCtx.strokeRect(x, row + 2, 18, 22);
    }
  }
  const shopInterior = new THREE.CanvasTexture(siCanvas);
  shopInterior.colorSpace = THREE.SRGBColorSpace;
  shopInterior.anisotropy = aniso;

  // 8. Punchy Comic "OPEN" Neon Sign
  const [opCanvas, opCtx] = makeCanvas(256, 128);
  opCtx.fillStyle = '#180c2e';
  opCtx.fillRect(0, 0, 256, 128);
  opCtx.strokeStyle = '#0b0b12';
  opCtx.lineWidth = 14;
  opCtx.strokeRect(8, 8, 240, 112);
  opCtx.strokeStyle = '#f43f5e';
  opCtx.lineWidth = 7;
  opCtx.strokeRect(14, 14, 228, 100);
  opCtx.font = 'bold 64px "Chakra Petch", sans-serif';
  opCtx.textAlign = 'center';
  opCtx.textBaseline = 'middle';
  opCtx.lineWidth = 8;
  opCtx.strokeStyle = '#0b0b12';
  opCtx.strokeText('OPEN', 128, 66);
  opCtx.fillStyle = '#fef08a';
  opCtx.fillText('OPEN', 128, 66);
  const openNeon = new THREE.CanvasTexture(opCanvas);
  openNeon.colorSpace = THREE.SRGBColorSpace;

  // 8b. Benzie Cartel Crimson & Gold Comic Crest Banner
  const [bzCanvas, bzCtx] = makeCanvas(512, 160);
  bzCtx.fillStyle = '#2d060e';
  bzCtx.fillRect(0, 0, 512, 160);
  bzCtx.strokeStyle = '#dc2626';
  bzCtx.lineWidth = 12;
  bzCtx.strokeRect(6, 6, 500, 148);
  bzCtx.strokeStyle = '#facc15';
  bzCtx.lineWidth = 4;
  bzCtx.strokeRect(16, 16, 480, 128);
  bzCtx.fillStyle = '#dc2626';
  bzCtx.beginPath();
  bzCtx.moveTo(64, 30);
  bzCtx.lineTo(100, 80);
  bzCtx.lineTo(64, 130);
  bzCtx.lineTo(28, 80);
  bzCtx.closePath();
  bzCtx.fill();
  bzCtx.strokeStyle = '#facc15';
  bzCtx.lineWidth = 4;
  bzCtx.stroke();
  bzCtx.font = 'bold 42px "Chakra Petch", sans-serif';
  bzCtx.textAlign = 'left';
  bzCtx.textBaseline = 'middle';
  bzCtx.lineWidth = 6;
  bzCtx.strokeStyle = '#0b0b12';
  bzCtx.strokeText('BENZIE KARTELL', 118, 70);
  bzCtx.fillStyle = '#fef08a';
  bzCtx.fillText('BENZIE KARTELL', 118, 70);
  bzCtx.fillStyle = '#fca5a5';
  bzCtx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  bzCtx.fillText('FAMILIA · EHRE · KONTROLLE', 120, 114);
  const benzieCrest = new THREE.CanvasTexture(bzCanvas);
  benzieCrest.colorSpace = THREE.SRGBColorSpace;
  benzieCrest.anisotropy = aniso;

  // 9. Comic Water Tower Tank ("HAFENSTADT")
  const [wtCanvas, wtCtx] = makeCanvas(512, 256);
  wtCtx.fillStyle = '#e0f2fe';
  wtCtx.fillRect(0, 0, 512, 256);
  wtCtx.fillStyle = '#0284c7';
  wtCtx.fillRect(0, 0, 512, 42);
  wtCtx.fillRect(0, 214, 512, 42);
  wtCtx.fillStyle = '#0b0b12';
  for (let y = 42; y <= 214; y += 86) {
    wtCtx.fillRect(0, y, 512, 5);
  }
  wtCtx.font = 'bold 54px "Chakra Petch", sans-serif';
  wtCtx.textAlign = 'center';
  wtCtx.textBaseline = 'middle';
  wtCtx.lineWidth = 6;
  wtCtx.strokeStyle = '#0b0b12';
  wtCtx.strokeText('HAFENSTADT', 256, 128);
  wtCtx.fillStyle = '#facc15';
  wtCtx.fillText('HAFENSTADT', 256, 128);
  const waterTower = new THREE.CanvasTexture(wtCanvas);
  waterTower.colorSpace = THREE.SRGBColorSpace;
  waterTower.anisotropy = aniso;

  // 10. Radial Sun / Lamp Glow Halo Texture
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(255, 245, 200, 1.0)');
  shGrad.addColorStop(0.28, 'rgba(255, 190, 95, 0.75)');
  shGrad.addColorStop(0.6, 'rgba(251, 146, 60, 0.25)');
  shGrad.addColorStop(1, 'rgba(251, 146, 60, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const sunHalo = new THREE.CanvasTexture(shCanvas);
  sunHalo.colorSpace = THREE.SRGBColorSpace;

  // 11. Radial Soft Contact Shadow Texture
  const [csCanvas, csCtx] = makeCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(11,11,18,0.62)');
  grad.addColorStop(0.6, 'rgba(11,11,18,0.32)');
  grad.addColorStop(1, 'rgba(11,11,18,0.0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 12. Vivid Stylized Comic Grass with Clover & Flower Pops
  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#4ade80';
  grCtx.fillRect(0, 0, 256, 256);
  // Stylized mowed lawn stripes
  grCtx.fillStyle = '#22c55e';
  for (let x = 0; x < 256; x += 64) {
    grCtx.fillRect(x, 0, 32, 256);
  }
  // Playful comic grass tufts
  grCtx.strokeStyle = '#15803d';
  grCtx.lineWidth = 3;
  for (let i = 0; i < 65; i++) {
    const gx = (i * 47) % 246 + 5;
    const gy = (i * 83) % 246 + 5;
    grCtx.beginPath();
    grCtx.moveTo(gx, gy);
    grCtx.lineTo(gx - 3, gy - 7);
    grCtx.moveTo(gx, gy);
    grCtx.lineTo(gx + 3, gy - 6);
    grCtx.stroke();
  }
  // Tiny comic daisy/buttercup specks
  const flowerCols = ['#fef08a', '#ffffff', '#f472b6', '#fb923c'];
  for (let i = 0; i < 28; i++) {
    const fx = (i * 97 + 15) % 240 + 8;
    const fy = (i * 61 + 23) % 240 + 8;
    grCtx.fillStyle = flowerCols[i % flowerCols.length];
    grCtx.beginPath();
    grCtx.arc(fx, fy, 3.2, 0, Math.PI * 2);
    grCtx.fill();
    grCtx.strokeStyle = '#0b0b12';
    grCtx.lineWidth = 1.2;
    grCtx.stroke();
  }
  const grass = finalizeTexture(grCanvas, aniso, 16, 16, true);

  // 13. Stylized Comic Terracotta / Slate Shingle Roof Tiles
  const [rfCanvas, rfCtx] = makeCanvas(256, 256);
  rfCtx.fillStyle = '#dc2626';
  rfCtx.fillRect(0, 0, 256, 256);
  const tileH = 32;
  const tileW = 32;
  for (let y = 0; y < 256; y += tileH) {
    const rowOffset = (y / tileH) % 2 === 0 ? 0 : tileW / 2;
    for (let x = -tileW; x < 256 + tileW; x += tileW) {
      rfCtx.fillStyle = ((x + y) / tileW) % 2 === 0 ? '#ef4444' : '#c2410c';
      rfCtx.beginPath();
      rfCtx.roundRect(x + rowOffset + 1, y + 1, tileW - 2, tileH - 2, [2, 2, 10, 10]);
      rfCtx.fill();
      rfCtx.fillStyle = 'rgba(255,255,255,0.22)';
      rfCtx.fillRect(x + rowOffset + 5, y + 4, tileW - 10, 5);
      rfCtx.strokeStyle = '#0b0b12';
      rfCtx.lineWidth = 2.5;
      rfCtx.stroke();
    }
  }
  const roofTiles = finalizeTexture(rfCanvas, aniso, 5, 5, true);

  // 13b. Warm Comic Wood Planks (balconies, shutters, porches, fences, doors)
  const [wdCanvas, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#c28b59';
  wdCtx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let y = 0; y < 256; y += plankH) {
    const shade = ((y / plankH) % 3) * 10 - 10;
    wdCtx.fillStyle = `rgb(${205 + shade}, ${152 + shade}, ${104 + shade})`;
    wdCtx.fillRect(0, y + 2, 256, plankH - 4);
    // Highlight top edge
    wdCtx.fillStyle = 'rgba(255,248,220,0.22)';
    wdCtx.fillRect(0, y + 2, 256, 5);
    // Subtle wood grain strokes
    wdCtx.strokeStyle = 'rgba(92,50,18,0.22)';
    wdCtx.lineWidth = 2;
    for (let g = 0; g < 3; g++) {
      const gy = y + 9 + g * 8;
      wdCtx.beginPath();
      wdCtx.moveTo(0, gy);
      wdCtx.bezierCurveTo(85, gy + (g % 2 === 0 ? 3 : -3), 170, gy + (g % 2 === 0 ? -2 : 2), 256, gy);
      wdCtx.stroke();
    }
    // Vertical plank joint & nails
    const jx = ((y / plankH) * 97 + 42) % 220 + 18;
    wdCtx.fillStyle = '#1f1209';
    wdCtx.fillRect(jx, y, 3, plankH);
    wdCtx.fillRect(0, y, 256, 3);
    wdCtx.fillStyle = '#3b2414';
    wdCtx.beginPath();
    wdCtx.arc(jx - 8, y + 8, 2, 0, Math.PI * 2);
    wdCtx.arc(jx - 8, y + plankH - 8, 2, 0, Math.PI * 2);
    wdCtx.arc(jx + 10, y + 8, 2, 0, Math.PI * 2);
    wdCtx.arc(jx + 10, y + plankH - 8, 2, 0, Math.PI * 2);
    wdCtx.fill();
  }
  const woodPlanks = finalizeTexture(wdCanvas, aniso, 2, 2, true);

  // 13c. Dressed Ashlar Stone Wall (foundations, plinths, garden walls, chimneys)
  const [stCanvas, stCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#334155';
  stCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const sy = row * 32;
    const shift = row % 2 === 0 ? 0 : 28;
    for (let sx = -32; sx < 288; sx += 64) {
      const v = 138 + ((sx * 7 + row * 19) % 34);
      stCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 8})`;
      stCtx.beginPath();
      stCtx.roundRect(sx + shift + 2, sy + 2, 60, 28, 4);
      stCtx.fill();
      stCtx.fillStyle = 'rgba(255,255,255,0.22)';
      stCtx.fillRect(sx + shift + 5, sy + 4, 54, 4);
      stCtx.fillStyle = 'rgba(15,23,42,0.16)';
      stCtx.fillRect(sx + shift + 4, sy + 22, 56, 6);
      stCtx.strokeStyle = '#0f172a';
      stCtx.lineWidth = 2.5;
      stCtx.stroke();
    }
  }
  const stoneWall = finalizeTexture(stCanvas, aniso, 2, 1, true);

  // 13d. Warm Comic Stucco Plaster (neutral light tintable facade with subtle weathering)
  const [suCanvas, suCtx] = makeCanvas(256, 256);
  suCtx.fillStyle = '#f8fafc';
  suCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    suCtx.fillStyle = i % 3 === 0 ? 'rgba(15,23,42,0.045)' : 'rgba(255,255,255,0.18)';
    suCtx.fillRect(x, y, 6 + (i % 5), 4 + (i % 4));
  }
  // Subtle horizontal architectural plaster relief seams
  suCtx.fillStyle = 'rgba(15,23,42,0.07)';
  for (let y = 64; y < 256; y += 64) {
    suCtx.fillRect(0, y, 256, 2);
  }
  const stucco = finalizeTexture(suCanvas, aniso, 2, 2, true);

  // 14. Warm Comic Park Stepping-Stone Walkway
  const [ppCanvas, ppCtx] = makeCanvas(256, 256);
  ppCtx.fillStyle = '#fde68a';
  ppCtx.fillRect(0, 0, 256, 256);
  for (let y = 10; y < 256; y += 52) {
    for (let x = 10; x < 256; x += 52) {
      ppCtx.fillStyle = ((x + y) % 2 === 0) ? '#f5deb3' : '#e7c9a9';
      ppCtx.beginPath();
      ppCtx.roundRect(x + ((y / 52) % 2) * 14, y, 38, 36, 10);
      ppCtx.fill();
      ppCtx.strokeStyle = '#78350f';
      ppCtx.lineWidth = 3;
      ppCtx.stroke();
    }
  }
  const parkPath = finalizeTexture(ppCanvas, aniso, 10, 10, true);

  // 15. Stylized Cobblestone Square
  const [cbCanvas, cbCtx] = makeCanvas(256, 256);
  cbCtx.fillStyle = '#334155';
  cbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shift = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      cbCtx.fillStyle = ((x / 32 + y / 32) % 2 === 0) ? '#cbd5e1' : '#94a3b8';
      cbCtx.beginPath();
      cbCtx.roundRect(x + shift + 2, y + 2, 28, 28, 6);
      cbCtx.fill();
      cbCtx.strokeStyle = '#0b0b12';
      cbCtx.lineWidth = 2.5;
      cbCtx.stroke();
    }
  }
  const cobblestone = finalizeTexture(cbCanvas, aniso, 16, 16, true);

  // 16. Cast-Iron City Sewer Manhole Cover
  const [mhCanvas, mhCtx] = makeCanvas(256, 256);
  mhCtx.clearRect(0, 0, 256, 256);
  mhCtx.fillStyle = '#0b0b12';
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 124, 0, Math.PI * 2);
  mhCtx.fill();
  mhCtx.fillStyle = '#475569';
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 110, 0, Math.PI * 2);
  mhCtx.fill();
  mhCtx.strokeStyle = '#0b0b12';
  mhCtx.lineWidth = 6;
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 86, 0, Math.PI * 2);
  mhCtx.stroke();
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
    mhCtx.beginPath();
    mhCtx.moveTo(128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60);
    mhCtx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    mhCtx.stroke();
  }
  mhCtx.fillStyle = '#facc15';
  mhCtx.font = 'bold 18px "Chakra Petch", sans-serif';
  mhCtx.textAlign = 'center';
  mhCtx.textBaseline = 'middle';
  mhCtx.fillText('STADTWERKE', 128, 128);
  const manholeCover = new THREE.CanvasTexture(mhCanvas);
  manholeCover.colorSpace = THREE.SRGBColorSpace;
  manholeCover.anisotropy = aniso;

  // 17. High-Contrast Comic Traffic Signs Atlas
  const [tsCanvas, tsCtx] = makeCanvas(512, 256);
  tsCtx.fillStyle = '#0b0b12';
  tsCtx.fillRect(0, 0, 512, 256);

  const drawOctagon = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4 + Math.PI / 8;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  tsCtx.fillStyle = '#ef4444';
  drawOctagon(tsCtx, 128, 128, 108);
  tsCtx.fill();
  tsCtx.strokeStyle = '#ffffff';
  tsCtx.lineWidth = 10;
  drawOctagon(tsCtx, 128, 128, 96);
  tsCtx.stroke();
  tsCtx.fillStyle = '#ffffff';
  tsCtx.font = 'bold 58px "Chakra Petch", sans-serif';
  tsCtx.textAlign = 'center';
  tsCtx.textBaseline = 'middle';
  tsCtx.fillText('STOP', 128, 128);

  tsCtx.fillStyle = '#ffffff';
  tsCtx.beginPath();
  tsCtx.arc(384, 128, 106, 0, Math.PI * 2);
  tsCtx.fill();
  tsCtx.strokeStyle = '#ef4444';
  tsCtx.lineWidth = 20;
  tsCtx.stroke();
  tsCtx.fillStyle = '#0b0b12';
  tsCtx.font = 'bold 96px "Chakra Petch", sans-serif';
  tsCtx.textAlign = 'center';
  tsCtx.textBaseline = 'middle';
  tsCtx.fillText('50', 384, 132);

  const trafficSigns = new THREE.CanvasTexture(tsCanvas);
  trafficSigns.colorSpace = THREE.SRGBColorSpace;
  trafficSigns.anisotropy = aniso;

  // 17b. Circular Roundabout Asphalt Roadway Texture (1024x1024, CCW markings + edge lines)
  const [rbCanvas, rbCtx] = makeCanvas(1024, 1024);
  rbCtx.fillStyle = '#2d3340';
  rbCtx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 4200; i++) {
    const x = ((i * 7919) % 1024);
    const y = ((i * 104729) % 1024);
    rbCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.038)' : 'rgba(11,11,18,0.11)';
    rbCtx.fillRect(x, y, 4, 4);
  }
  // Inner subtle cobblestone/slate shoulder ring near island (ratio ~0.46..0.52 of outer R=512 -> r=235..266)
  rbCtx.strokeStyle = 'rgba(11,11,18,0.45)';
  rbCtx.lineWidth = 10;
  rbCtx.beginPath();
  rbCtx.arc(512, 512, 246, 0, Math.PI * 2);
  rbCtx.stroke();
  // Crisp inner white edge line around island curb
  rbCtx.strokeStyle = '#f8fafc';
  rbCtx.lineWidth = 10;
  rbCtx.beginPath();
  rbCtx.arc(512, 512, 256, 0, Math.PI * 2);
  rbCtx.stroke();
  // Subtle circular lane guide dash around orbit center (r ~ 374px)
  rbCtx.save();
  rbCtx.setLineDash([34, 34]);
  rbCtx.strokeStyle = 'rgba(248, 250, 252, 0.36)';
  rbCtx.lineWidth = 7;
  rbCtx.beginPath();
  rbCtx.arc(512, 512, 374, 0, Math.PI * 2);
  rbCtx.stroke();
  rbCtx.restore();
  // Outer roadway dashed yield guide + shark-teeth (Haifischzähne) across the 4 cardinal mouths
  const rbFlareAlpha = 0.48;
  for (let q = 0; q < 4; q++) {
    const baseAngle = q * (Math.PI / 2);
    // Solid white outer edge along the 4 curved sidewalk corners (aligned with ROUNDABOUT_FLARE_ALPHA)
    rbCtx.strokeStyle = '#0b0b12';
    rbCtx.lineWidth = 18;
    rbCtx.beginPath();
    rbCtx.arc(512, 512, 498, baseAngle + rbFlareAlpha, baseAngle + Math.PI / 2 - rbFlareAlpha);
    rbCtx.stroke();
    rbCtx.strokeStyle = '#f8fafc';
    rbCtx.lineWidth = 10;
    rbCtx.beginPath();
    rbCtx.arc(512, 512, 498, baseAngle + rbFlareAlpha, baseAngle + Math.PI / 2 - rbFlareAlpha);
    rbCtx.stroke();

    // Dashed white yield line + crisp shark-teeth triangles across the incoming half of each road mouth
    rbCtx.save();
    rbCtx.setLineDash([16, 14]);
    rbCtx.strokeStyle = '#fefce8';
    rbCtx.lineWidth = 10;
    rbCtx.beginPath();
    rbCtx.arc(512, 512, 492, baseAngle - (rbFlareAlpha - 0.04), baseAngle - 0.05);
    rbCtx.stroke();
    rbCtx.restore();

    for (let t = 0; t < 4; t++) {
      const ta = baseAngle - (rbFlareAlpha - 0.08) + t * 0.095;
      const tipR = 468;
      const baseR = 490;
      rbCtx.fillStyle = '#0b0b12';
      rbCtx.beginPath();
      rbCtx.moveTo(512 + Math.cos(ta) * tipR, 512 + Math.sin(ta) * tipR);
      rbCtx.lineTo(512 + Math.cos(ta - 0.028) * baseR, 512 + Math.sin(ta - 0.028) * baseR);
      rbCtx.lineTo(512 + Math.cos(ta + 0.028) * baseR, 512 + Math.sin(ta + 0.028) * baseR);
      rbCtx.closePath();
      rbCtx.fill();
      rbCtx.fillStyle = '#fefce8';
      rbCtx.beginPath();
      rbCtx.moveTo(512 + Math.cos(ta) * (tipR + 4), 512 + Math.sin(ta) * (tipR + 4));
      rbCtx.lineTo(512 + Math.cos(ta - 0.022) * (baseR - 2), 512 + Math.sin(ta - 0.022) * (baseR - 2));
      rbCtx.lineTo(512 + Math.cos(ta + 0.022) * (baseR - 2), 512 + Math.sin(ta + 0.022) * (baseR - 2));
      rbCtx.closePath();
      rbCtx.fill();
    }

    // Curved Counter-Clockwise directional circulation arrow at r = 374px
    const aMid = baseAngle + Math.PI / 4;
    const aStart = aMid + 0.24;
    const aEnd = aMid - 0.20;
    rbCtx.strokeStyle = '#0b0b12';
    rbCtx.lineWidth = 22;
    rbCtx.beginPath();
    rbCtx.arc(512, 512, 374, aStart, aEnd, true);
    rbCtx.stroke();
    rbCtx.strokeStyle = '#f8fafc';
    rbCtx.lineWidth = 14;
    rbCtx.beginPath();
    rbCtx.arc(512, 512, 374, aStart, aEnd, true);
    rbCtx.stroke();

    // Arrowhead pointing CCW (tangent (+sin(aEnd), -cos(aEnd)))
    const tipX = 512 + Math.cos(aEnd - 0.09) * 374;
    const tipY = 512 + Math.sin(aEnd - 0.09) * 374;
    const leftX = 512 + Math.cos(aEnd + 0.02) * 348;
    const leftY = 512 + Math.sin(aEnd + 0.02) * 348;
    const rightX = 512 + Math.cos(aEnd + 0.02) * 400;
    const rightY = 512 + Math.sin(aEnd + 0.02) * 400;
    rbCtx.fillStyle = '#0b0b12';
    rbCtx.beginPath();
    rbCtx.moveTo(tipX, tipY);
    rbCtx.lineTo(leftX, leftY);
    rbCtx.lineTo(rightX, rightY);
    rbCtx.closePath();
    rbCtx.fill();
    rbCtx.fillStyle = '#f8fafc';
    rbCtx.beginPath();
    rbCtx.moveTo(
      512 + Math.cos(aEnd - 0.075) * 374,
      512 + Math.sin(aEnd - 0.075) * 374
    );
    rbCtx.lineTo(
      512 + Math.cos(aEnd + 0.01) * 354,
      512 + Math.sin(aEnd + 0.01) * 354
    );
    rbCtx.lineTo(
      512 + Math.cos(aEnd + 0.01) * 394,
      512 + Math.sin(aEnd + 0.01) * 394
    );
    rbCtx.closePath();
    rbCtx.fill();
  }
  const roundaboutAsphalt = new THREE.CanvasTexture(rbCanvas);
  roundaboutAsphalt.colorSpace = THREE.SRGBColorSpace;
  roundaboutAsphalt.anisotropy = aniso;

  // 17c. German/European "Kreisverkehr" Blue Roundabout Sign (Zeichen 215)
  const [rkCanvas, rkCtx] = makeCanvas(256, 256);
  rkCtx.clearRect(0, 0, 256, 256);
  rkCtx.fillStyle = '#0b0b12';
  rkCtx.beginPath();
  rkCtx.arc(128, 128, 120, 0, Math.PI * 2);
  rkCtx.fill();
  rkCtx.fillStyle = '#ffffff';
  rkCtx.beginPath();
  rkCtx.arc(128, 128, 112, 0, Math.PI * 2);
  rkCtx.fill();
  rkCtx.fillStyle = '#1d4ed8';
  rkCtx.beginPath();
  rkCtx.arc(128, 128, 102, 0, Math.PI * 2);
  rkCtx.fill();
  for (let i = 0; i < 3; i++) {
    const a1 = (i * Math.PI * 2) / 3 - Math.PI / 2 + 0.28;
    const a2 = a1 + 1.35;
    rkCtx.strokeStyle = '#ffffff';
    rkCtx.lineWidth = 18;
    rkCtx.lineCap = 'round';
    rkCtx.beginPath();
    rkCtx.arc(128, 128, 56, a1, a2);
    rkCtx.stroke();
    // CCW arrow head on arc start (a1)
    const tx = 128 + Math.cos(a1 - 0.16) * 56;
    const ty = 128 + Math.sin(a1 - 0.16) * 56;
    const lx = 128 + Math.cos(a1 + 0.12) * 36;
    const ly = 128 + Math.sin(a1 + 0.12) * 36;
    const rx = 128 + Math.cos(a1 + 0.12) * 76;
    const ry = 128 + Math.sin(a1 + 0.12) * 76;
    rkCtx.fillStyle = '#ffffff';
    rkCtx.beginPath();
    rkCtx.moveTo(tx, ty);
    rkCtx.lineTo(lx, ly);
    rkCtx.lineTo(rx, ry);
    rkCtx.closePath();
    rkCtx.fill();
  }
  const roundaboutSign = new THREE.CanvasTexture(rkCanvas);
  roundaboutSign.colorSpace = THREE.SRGBColorSpace;
  roundaboutSign.anisotropy = aniso;

  // 17d. German/European "Vorfahrt gewähren" Yield Sign (Zeichen 205)
  const [ydCanvas, ydCtx] = makeCanvas(256, 256);
  ydCtx.clearRect(0, 0, 256, 256);
  ydCtx.fillStyle = '#0b0b12';
  ydCtx.beginPath();
  ydCtx.moveTo(16, 24);
  ydCtx.lineTo(240, 24);
  ydCtx.lineTo(128, 236);
  ydCtx.closePath();
  ydCtx.fill();
  ydCtx.fillStyle = '#ef4444';
  ydCtx.beginPath();
  ydCtx.moveTo(26, 30);
  ydCtx.lineTo(230, 30);
  ydCtx.lineTo(128, 224);
  ydCtx.closePath();
  ydCtx.fill();
  ydCtx.fillStyle = '#ffffff';
  ydCtx.beginPath();
  ydCtx.moveTo(60, 52);
  ydCtx.lineTo(196, 52);
  ydCtx.lineTo(128, 182);
  ydCtx.closePath();
  ydCtx.fill();
  const yieldSign = new THREE.CanvasTexture(ydCanvas);
  yieldSign.colorSpace = THREE.SRGBColorSpace;
  yieldSign.anisotropy = aniso;

  // 17e. Reflective Directional Chevron Panel for Central Island (Richtungsweiser)
  const [chCanvas, chCtx] = makeCanvas(256, 96);
  chCtx.fillStyle = '#ffffff';
  chCtx.fillRect(0, 0, 256, 96);
  chCtx.fillStyle = '#0b0b12';
  chCtx.fillRect(0, 0, 256, 8);
  chCtx.fillRect(0, 88, 256, 8);
  chCtx.fillStyle = '#ef4444';
  for (let cx = 24; cx < 236; cx += 62) {
    chCtx.beginPath();
    chCtx.moveTo(cx + 28, 12);
    chCtx.lineTo(cx, 48);
    chCtx.lineTo(cx + 28, 84);
    chCtx.lineTo(cx + 52, 84);
    chCtx.lineTo(cx + 24, 48);
    chCtx.lineTo(cx + 52, 12);
    chCtx.closePath();
    chCtx.fill();
  }
  const chevronBoard = new THREE.CanvasTexture(chCanvas);
  chevronBoard.colorSpace = THREE.SRGBColorSpace;
  chevronBoard.anisotropy = aniso;

  // 18. Vibrant Comic Rooftop Billboards
  const billboardTextures = [
    createComicBillboardTexture('SYNDICAT I', 'STADT DER CHANCEN', '#0ea5e9', '#1d4ed8', '#facc15'),
    createComicBillboardTexture('KRAUT & CO.', '100% STADTFRISCH', '#16a34a', '#065f46', '#fde047'),
    createComicBillboardTexture('NIGHT CLUB', 'OPEN AB 20 UHR', '#db2777', '#7e22ce', '#67e8f9'),
    createComicBillboardTexture('AUTO-PROFI', 'SCHNELL & LAUT', '#ea580c', '#b91c1c', '#fef08a'),
  ];

  return {
    asphalt,
    plainAsphalt,
    crosswalk,
    sidewalk,
    brick,
    glassFacade,
    glassEmissive,
    corrugated,
    concrete,
    shopInterior,
    openNeon,
    benzieCrest,
    waterTower,
    sunHalo,
    contactShadow,
    grass,
    roofTiles,
    parkPath,
    cobblestone,
    manholeCover,
    trafficSigns,
    roundaboutAsphalt,
    roundaboutSign,
    yieldSign,
    chevronBoard,
    woodPlanks,
    stoneWall,
    stucco,
    comicGradient,
    billboardTextures,
    anisotropy: aniso,
  };
}

export function createSkyDomeMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: {
    uZenithColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunIntensity: { value: number };
  };
} {
  const uniforms = {
    uZenithColor: { value: new THREE.Color('#2563eb') },
    uMidColor: { value: new THREE.Color('#f472b6') },
    uHorizonColor: { value: new THREE.Color('#fbbf24') },
    uSunDir: { value: new THREE.Vector3(-0.85, 0.14, -0.45).normalize() },
    uSunIntensity: { value: 1.0 },
  };

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uSunIntensity;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Stylized crisp cel-banded sky gradient
        float band1 = smoothstep(0.0, 0.25, h);
        float band2 = smoothstep(0.22, 0.72, h);
        vec3 sky = mix(uHorizonColor, uMidColor, band1);
        sky = mix(sky, uZenithColor, band2);

        // Crisp stylized comic cloud bands
        if (dir.y > 0.05) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.35;
          float n = noise(uv * 1.9) * 0.65 + noise(uv * 4.2) * 0.35;
          float cloudMask = smoothstep(0.56, 0.60, n) * smoothstep(0.05, 0.20, dir.y) * 0.65;
          vec3 cloudCol = mix(uHorizonColor * 1.15, vec3(1.0, 0.98, 0.92), 0.72);
          sky = mix(sky, cloudCol, cloudMask);
        }

        // Crisp comic sun disc with hard golden ring halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9962, 0.9969, sunDot) * uSunIntensity;
        float sunRing = smoothstep(0.990, 0.992, sunDot) * (1.0 - sunDisc) * 0.45 * uSunIntensity;
        float sunWide = pow(sunDot, 5.0) * 0.22 * uSunIntensity;
        sky += vec3(1.0, 0.78, 0.32) * sunWide;
        sky += vec3(1.0, 0.88, 0.45) * sunRing;
        sky += vec3(1.0, 0.97, 0.82) * sunDisc * 1.4;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  return { material, uniforms };
}

export function createHarborWaterMaterial(): {
  material: THREE.MeshStandardMaterial;
  uniforms: { uTime: { value: number } };
} {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0284c7'),
    emissive: new THREE.Color('#0369a1'),
    emissiveIntensity: 0.18,
    roughness: 0.16,
    metalness: 0.15,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float wave1 = sin(position.x * 0.25 + uTime * 1.5) * 0.16;
         float wave2 = cos(position.z * 0.3 + uTime * 1.15) * 0.14;
         transformed.y += wave1 + wave2;`
      );
  };

  return { material, uniforms };
}
