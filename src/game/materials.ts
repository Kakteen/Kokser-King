import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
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
  parkPath: THREE.CanvasTexture;
  cobblestone: THREE.CanvasTexture;
  manholeCover: THREE.CanvasTexture;
  trafficSigns: THREE.CanvasTexture;
  anisotropy: number;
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
  bgColor = '#d6d3d1',
  textColor = '#1c1917',
  accentColor = '#166534',
  withCross = false
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  if (withCross) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(36, 46, 56, 20);
    ctx.fillRect(54, 28, 20, 56);
  }

  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = withCross ? 'left' : 'center';
  ctx.fillText(title, withCross ? 112 : 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Dark Sunset-Reflective Asphalt with double/dashed yellow centerline & edge lines
  const [asphCanvas, asphCtx] = makeCanvas(256, 256);
  asphCtx.fillStyle = '#1f2126';
  asphCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 22 + Math.floor(Math.random() * 24);
    asphCtx.fillStyle = `rgb(${v},${v},${v + 3})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  // Subtle edge markings
  asphCtx.fillStyle = 'rgba(228, 228, 231, 0.35)';
  asphCtx.fillRect(10, 0, 4, 256);
  asphCtx.fillRect(242, 0, 4, 256);
  // Warm yellow dashed center line
  asphCtx.fillStyle = '#eab308';
  asphCtx.fillRect(124, 18, 8, 86);
  asphCtx.fillRect(124, 146, 8, 86);
  const asphalt = finalizeTexture(asphCanvas, aniso, 1, 16, true);

  // 1b. White Zebra Crosswalk Stripe Texture
  const [cwCanvas, cwCtx] = makeCanvas(256, 128);
  cwCtx.clearRect(0, 0, 256, 128);
  cwCtx.fillStyle = 'rgba(244, 244, 245, 0.85)';
  for (let x = 12; x < 244; x += 36) {
    cwCtx.fillRect(x, 12, 20, 104);
  }
  const crosswalk = new THREE.CanvasTexture(cwCanvas);
  crosswalk.colorSpace = THREE.SRGBColorSpace;
  crosswalk.anisotropy = aniso;

  // 2. Warm Stone Sidewalk Slabs (catches warm sunset reflection cleanly)
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#78716c';
  swCtx.fillRect(0, 0, 256, 256);
  swCtx.strokeStyle = '#57534e';
  swCtx.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const shade = 112 + Math.floor(Math.random() * 14);
      swCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
      swCtx.fillRect(x + 2, y + 2, 60, 60);
      swCtx.strokeRect(x, y, 64, 64);
    }
  }
  const sidewalk = finalizeTexture(swCanvas, aniso, 46, 46, true);

  // 3. Textured Brick & Stone Facade
  const [brCanvas, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#78463a';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const offset = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      const r = 114 + Math.floor(Math.random() * 32);
      const g = 74 + Math.floor(Math.random() * 22);
      const b = 64 + Math.floor(Math.random() * 20);
      brCtx.fillStyle = `rgb(${r},${g},${b})`;
      brCtx.fillRect(x + offset + 1, y + 1, 30, 14);
    }
  }
  for (let wy = 24; wy < 240; wy += 64) {
    for (let wx = 20; wx < 236; wx += 64) {
      brCtx.fillStyle = '#18181b';
      brCtx.fillRect(wx - 2, wy - 2, 32, 40);
      brCtx.fillStyle = '#334155';
      brCtx.fillRect(wx, wy, 28, 36);
      brCtx.fillStyle = '#94a3b8';
      brCtx.fillRect(wx + 13, wy, 2, 36);
      brCtx.fillRect(wx, wy + 17, 28, 2);
    }
  }
  const brick = finalizeTexture(brCanvas, aniso, 2, 2, true);

  // 4. Modern Glass Tower Facade + Warm Night Window Emissive Map
  const [glCanvas, glCtx] = makeCanvas(256, 256);
  const [emCanvas, emCtx] = makeCanvas(256, 256);
  glCtx.fillStyle = '#0f172a';
  glCtx.fillRect(0, 0, 256, 256);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 256);

  for (let y = 8; y < 256; y += 32) {
    for (let x = 8; x < 256; x += 32) {
      const lit = Math.random() > 0.36;
      glCtx.fillStyle = lit ? '#38bdf8' : '#1e293b';
      glCtx.fillRect(x, y, 22, 22);
      glCtx.fillStyle = 'rgba(255,255,255,0.16)';
      glCtx.fillRect(x + 2, y + 2, 8, 18);

      if (lit) {
        const warm = Math.random() > 0.28;
        emCtx.fillStyle = warm ? '#fde68a' : '#7dd3fc';
        emCtx.fillRect(x + 1, y + 1, 20, 20);
      }
    }
  }
  const glassFacade = finalizeTexture(glCanvas, aniso, 2, 3, true);
  const glassEmissive = finalizeTexture(emCanvas, aniso, 2, 3, true);

  // 5. Corrugated Metal
  const [coCanvas, coCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x += 16) {
    coCtx.fillStyle = '#d4d4d8';
    coCtx.fillRect(x, 0, 8, 256);
    coCtx.fillStyle = '#71717a';
    coCtx.fillRect(x + 8, 0, 8, 256);
  }
  const corrugated = finalizeTexture(coCanvas, aniso, 3, 1, true);

  // 6. Concrete Industrial Wall
  const [cnCanvas, cnCtx] = makeCanvas(256, 256);
  cnCtx.fillStyle = '#71717a';
  cnCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const shade = 95 + Math.floor(Math.random() * 35);
    cnCtx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
    cnCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  cnCtx.strokeStyle = '#52525b';
  cnCtx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 64) {
    cnCtx.beginPath();
    cnCtx.moveTo(0, y);
    cnCtx.lineTo(256, y);
    cnCtx.stroke();
  }
  const concrete = finalizeTexture(cnCanvas, aniso, 2, 2, true);

  // 7. Lit Shopfront Interior Shelves Texture
  const [siCanvas, siCtx] = makeCanvas(512, 256);
  const siGrad = siCtx.createLinearGradient(0, 0, 0, 256);
  siGrad.addColorStop(0, '#44403c');
  siGrad.addColorStop(0.25, '#292524');
  siGrad.addColorStop(1, '#1c1917');
  siCtx.fillStyle = siGrad;
  siCtx.fillRect(0, 0, 512, 256);
  siCtx.fillStyle = '#fef3c7';
  siCtx.fillRect(48, 18, 160, 12);
  siCtx.fillRect(290, 18, 160, 12);
  const itemColors = ['#38bdf8', '#4ade80', '#fbbf24', '#f87171', '#e2e8f0', '#a78bfa'];
  for (let row = 78; row <= 198; row += 40) {
    siCtx.fillStyle = '#57534e';
    siCtx.fillRect(24, row + 24, 464, 5);
    for (let x = 32; x < 476; x += 22) {
      if ((x + row) % 7 === 0) continue;
      siCtx.fillStyle = itemColors[(x + row) % itemColors.length];
      siCtx.fillRect(x, row + 4, 14, 20);
    }
  }
  const shopInterior = new THREE.CanvasTexture(siCanvas);
  shopInterior.colorSpace = THREE.SRGBColorSpace;
  shopInterior.anisotropy = aniso;

  // 8. Glowing "OPEN" Neon Window Sign
  const [opCanvas, opCtx] = makeCanvas(256, 128);
  opCtx.fillStyle = '#09090b';
  opCtx.fillRect(0, 0, 256, 128);
  opCtx.strokeStyle = '#d946ef';
  opCtx.lineWidth = 8;
  opCtx.strokeRect(12, 16, 232, 96);
  opCtx.fillStyle = '#f0abfc';
  opCtx.font = 'bold 62px "Chakra Petch", sans-serif';
  opCtx.textAlign = 'center';
  opCtx.textBaseline = 'middle';
  opCtx.fillText('OPEN', 128, 66);
  const openNeon = new THREE.CanvasTexture(opCanvas);
  openNeon.colorSpace = THREE.SRGBColorSpace;

  // 8b. Benzie Cartel Crimson & Gold Crest Banner
  const [bzCanvas, bzCtx] = makeCanvas(512, 160);
  bzCtx.fillStyle = '#18060a';
  bzCtx.fillRect(0, 0, 512, 160);
  bzCtx.strokeStyle = '#dc2626';
  bzCtx.lineWidth = 8;
  bzCtx.strokeRect(6, 6, 500, 148);
  bzCtx.strokeStyle = '#facc15';
  bzCtx.lineWidth = 3;
  bzCtx.strokeRect(14, 14, 484, 132);
  // Gold diamond crest
  bzCtx.fillStyle = '#dc2626';
  bzCtx.beginPath();
  bzCtx.moveTo(64, 34);
  bzCtx.lineTo(96, 80);
  bzCtx.lineTo(64, 126);
  bzCtx.lineTo(32, 80);
  bzCtx.closePath();
  bzCtx.fill();
  bzCtx.strokeStyle = '#facc15';
  bzCtx.lineWidth = 3;
  bzCtx.stroke();
  bzCtx.fillStyle = '#fef08a';
  bzCtx.font = 'bold 42px "Chakra Petch", sans-serif';
  bzCtx.textAlign = 'left';
  bzCtx.textBaseline = 'middle';
  bzCtx.fillText('BENZIE KARTELL', 118, 72);
  bzCtx.fillStyle = '#fca5a5';
  bzCtx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  bzCtx.fillText('FAMILIA · EHRE · KONTROLLE', 120, 114);
  const benzieCrest = new THREE.CanvasTexture(bzCanvas);
  benzieCrest.colorSpace = THREE.SRGBColorSpace;
  benzieCrest.anisotropy = aniso;

  // 9. Water Tower Tank Texture ("HAFENSTADT")
  const [wtCanvas, wtCtx] = makeCanvas(512, 256);
  wtCtx.fillStyle = '#cbd5e1';
  wtCtx.fillRect(0, 0, 512, 256);
  wtCtx.fillStyle = '#94a3b8';
  for (let y = 0; y < 256; y += 36) {
    wtCtx.fillRect(0, y, 512, 3);
  }
  wtCtx.fillStyle = '#1e293b';
  wtCtx.font = 'bold 46px "Chakra Petch", sans-serif';
  wtCtx.textAlign = 'center';
  wtCtx.textBaseline = 'middle';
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
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0.0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 12. Organic Green Grass with Stippled Lawn Blades & Wildflower Flecks
  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#264e22';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const gx = Math.random() * 256;
    const gy = Math.random() * 256;
    const gShade = 40 + Math.floor(Math.random() * 45);
    grCtx.fillStyle = `rgb(${Math.floor(gShade * 0.7)},${gShade + 25},${Math.floor(gShade * 0.5)})`;
    grCtx.fillRect(gx, gy, 2, 3);
  }
  // Subtle clover and buttercup specks
  for (let i = 0; i < 90; i++) {
    const fx = Math.random() * 256;
    const fy = Math.random() * 256;
    grCtx.fillStyle = Math.random() > 0.4 ? '#fef08a' : '#f8fafc';
    grCtx.beginPath();
    grCtx.arc(fx, fy, 1.6, 0, Math.PI * 2);
    grCtx.fill();
  }
  const grass = finalizeTexture(grCanvas, aniso, 24, 24, true);

  // 13. Overlapping Terracotta / Dark Slate Roof Shingle Tiles
  const [rfCanvas, rfCtx] = makeCanvas(256, 256);
  rfCtx.fillStyle = '#374151';
  rfCtx.fillRect(0, 0, 256, 256);
  const tileH = 24;
  const tileW = 32;
  for (let y = 0; y < 256; y += tileH) {
    const rowOffset = (y / tileH) % 2 === 0 ? 0 : tileW / 2;
    for (let x = -tileW; x < 256 + tileW; x += tileW) {
      const shade = 52 + Math.floor(Math.random() * 24);
      rfCtx.fillStyle = `rgb(${shade + 8},${shade},${shade - 4})`;
      rfCtx.fillRect(x + rowOffset + 1, y + 2, tileW - 2, tileH - 4);
      // Bottom bevel shadow
      rfCtx.fillStyle = 'rgba(0,0,0,0.36)';
      rfCtx.fillRect(x + rowOffset, y + tileH - 3, tileW, 3);
      // Top highlight
      rfCtx.fillStyle = 'rgba(255,255,255,0.12)';
      rfCtx.fillRect(x + rowOffset + 1, y + 2, tileW - 2, 2);
    }
  }
  const roofTiles = finalizeTexture(rfCanvas, aniso, 6, 6, true);

  // 14. Fine Golden-Buff Park Walkway Gravel & Cobblestone Path
  const [ppCanvas, ppCtx] = makeCanvas(256, 256);
  ppCtx.fillStyle = '#c7bca7';
  ppCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const pShade = 175 + Math.floor(Math.random() * 40);
    ppCtx.fillStyle = `rgb(${pShade + 5},${pShade},${pShade - 12})`;
    ppCtx.fillRect(px, py, 2, 2);
  }
  // Soft flagstone stepping stones
  ppCtx.strokeStyle = 'rgba(87, 83, 78, 0.45)';
  ppCtx.lineWidth = 2;
  for (let y = 8; y < 256; y += 48) {
    for (let x = 8; x < 256; x += 48) {
      const stoneShade = 145 + Math.floor(Math.random() * 20);
      ppCtx.fillStyle = `rgb(${stoneShade},${stoneShade - 3},${stoneShade - 8})`;
      ppCtx.beginPath();
      ppCtx.roundRect(x + (y % 32), y + 4, 38, 36, 8);
      ppCtx.fill();
      ppCtx.stroke();
    }
  }
  const parkPath = finalizeTexture(ppCanvas, aniso, 12, 12, true);

  // 15. Historic Old Town Square Cobblestone
  const [cbCanvas, cbCtx] = makeCanvas(256, 256);
  cbCtx.fillStyle = '#292524';
  cbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shift = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      const v = 88 + Math.floor(Math.random() * 28);
      cbCtx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
      cbCtx.beginPath();
      cbCtx.roundRect(x + shift + 2, y + 2, 28, 28, 5);
      cbCtx.fill();
      cbCtx.fillStyle = 'rgba(255,255,255,0.08)';
      cbCtx.fillRect(x + shift + 4, y + 4, 24, 6);
    }
  }
  const cobblestone = finalizeTexture(cbCanvas, aniso, 16, 16, true);

  // 16. Cast-Iron City Sewer Manhole Cover
  const [mhCanvas, mhCtx] = makeCanvas(256, 256);
  mhCtx.clearRect(0, 0, 256, 256);
  // Outer asphalt ring
  mhCtx.fillStyle = '#27272a';
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 124, 0, Math.PI * 2);
  mhCtx.fill();
  // Cast iron disc
  mhCtx.fillStyle = '#18181b';
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 114, 0, Math.PI * 2);
  mhCtx.fill();
  mhCtx.strokeStyle = '#52525b';
  mhCtx.lineWidth = 4;
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 98, 0, Math.PI * 2);
  mhCtx.stroke();
  mhCtx.beginPath();
  mhCtx.arc(128, 128, 64, 0, Math.PI * 2);
  mhCtx.stroke();
  // Grip notches
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const x1 = 128 + Math.cos(a) * 70;
    const y1 = 128 + Math.sin(a) * 70;
    const x2 = 128 + Math.cos(a) * 94;
    const y2 = 128 + Math.sin(a) * 94;
    mhCtx.beginPath();
    mhCtx.moveTo(x1, y1);
    mhCtx.lineTo(x2, y2);
    mhCtx.stroke();
  }
  mhCtx.fillStyle = '#71717a';
  mhCtx.font = 'bold 15px "Chakra Petch", sans-serif';
  mhCtx.textAlign = 'center';
  mhCtx.textBaseline = 'middle';
  mhCtx.fillText('STADTWERKE', 128, 128);
  const manholeCover = new THREE.CanvasTexture(mhCanvas);
  manholeCover.colorSpace = THREE.SRGBColorSpace;
  manholeCover.anisotropy = aniso;

  // 17. High-Fidelity Traffic Signs Atlas (Stop, 50 Speed, Pedestrian Cross, One Way)
  const [tsCanvas, tsCtx] = makeCanvas(512, 256);
  tsCtx.fillStyle = '#18181b';
  tsCtx.fillRect(0, 0, 512, 256);

  // Sign 1: STOP Sign (Top-Left)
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
  tsCtx.fillStyle = '#dc2626';
  drawOctagon(tsCtx, 128, 128, 108);
  tsCtx.fill();
  tsCtx.strokeStyle = '#ffffff';
  tsCtx.lineWidth = 6;
  drawOctagon(tsCtx, 128, 128, 98);
  tsCtx.stroke();
  tsCtx.fillStyle = '#ffffff';
  tsCtx.font = 'bold 56px "Plus Jakarta Sans", sans-serif';
  tsCtx.textAlign = 'center';
  tsCtx.textBaseline = 'middle';
  tsCtx.fillText('STOP', 128, 128);

  // Sign 2: 50 km/h Speed Limit Sign (Top-Right)
  tsCtx.fillStyle = '#ffffff';
  tsCtx.beginPath();
  tsCtx.arc(384, 128, 106, 0, Math.PI * 2);
  tsCtx.fill();
  tsCtx.strokeStyle = '#dc2626';
  tsCtx.lineWidth = 18;
  tsCtx.stroke();
  tsCtx.fillStyle = '#18181b';
  tsCtx.font = 'bold 96px "Plus Jakarta Sans", sans-serif';
  tsCtx.textAlign = 'center';
  tsCtx.textBaseline = 'middle';
  tsCtx.fillText('50', 384, 132);

  const trafficSigns = new THREE.CanvasTexture(tsCanvas);
  trafficSigns.colorSpace = THREE.SRGBColorSpace;
  trafficSigns.anisotropy = aniso;

  return {
    asphalt,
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
    uZenithColor: { value: new THREE.Color('#2e2559') },
    uMidColor: { value: new THREE.Color('#c0566b') },
    uHorizonColor: { value: new THREE.Color('#fb923c') },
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

      // Simple soft procedural cloud bands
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

        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        sky = mix(sky, uZenithColor, smoothstep(0.20, 0.78, h));

        // Soft warm clouds in upper sky
        if (dir.y > 0.04) {
          vec2 uv = dir.xz / (dir.y + 0.18) * 1.4;
          float n = noise(uv * 2.1) * 0.6 + noise(uv * 4.7) * 0.4;
          float cloudMask = smoothstep(0.52, 0.85, n) * smoothstep(0.04, 0.28, dir.y) * 0.48;
          vec3 cloudCol = mix(uMidColor, uHorizonColor * 1.15, 0.55);
          sky = mix(sky, cloudCol, cloudMask);
        }

        // Sun glow & crisp disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9965, 0.9988, sunDot) * uSunIntensity;
        float sunGlow = pow(sunDot, 12.0) * 0.45 * uSunIntensity;
        float sunWide = pow(sunDot, 3.0) * 0.22 * uSunIntensity;
        sky += vec3(1.0, 0.72, 0.35) * sunWide;
        sky += vec3(1.0, 0.85, 0.52) * sunGlow;
        sky += vec3(1.0, 0.96, 0.82) * sunDisc * 1.6;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  return { material, uniforms };
}

export function createHarborWaterMaterial(): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: { uTime: { value: number } };
} {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0c4a6e'),
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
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
         float wave1 = sin(position.x * 0.25 + uTime * 1.4) * 0.14;
         float wave2 = cos(position.z * 0.3 + uTime * 1.1) * 0.12;
         transformed.y += wave1 + wave2;`
      );
  };

  return { material, uniforms };
}
