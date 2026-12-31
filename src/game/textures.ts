import * as THREE from 'three';

function makeSeededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface TerrainPbrMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createTerrainPbrTextures(maxAniso: number): TerrainPbrMaps {
  const size = 256;
  const rand = makeSeededRand(4242);

  // Subtle neutral grain albedo so vertexColors carry biome hues crisply
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;
  actx.fillStyle = '#d8d8d4';
  actx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);

  // Multi-scale organic soil, grass-tuft & volcanic pebble noise (no corduroy streaks)
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 0.8 + rand() * 3.8;
    const tone = Math.floor(172 + rand() * 78);
    actx.fillStyle = `rgba(${tone},${tone + 2},${tone - 6},0.17)`;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();

    const bv = Math.floor(45 + rand() * 165);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bctx.beginPath();
    bctx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
    bctx.fill();

    const rv = Math.floor(190 + rand() * 64);
    rctx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  // Short organic grass/twig micro-strokes at varied angles
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 2 + rand() * 5.5;
    const dark = rand() > 0.45;
    actx.strokeStyle = dark ? 'rgba(65,68,58,0.12)' : 'rgba(245,248,236,0.11)';
    actx.lineWidth = 0.9 + rand() * 0.9;
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    actx.stroke();
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(30, 30);
    tex.anisotropy = Math.min(8, maxAniso);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: setup(albedoCanvas, true),
    bumpMap: setup(bumpCanvas, false),
    roughnessMap: setup(roughCanvas, false),
  };
}

export function createRockBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const rand = makeSeededRand(9911);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 2 + rand() * 8;
    const g = Math.floor(40 + rand() * 180);
    ctx.fillStyle = `rgba(${g},${g},${g},0.35)`;
    ctx.fillRect(x, y, s, s * (0.5 + rand() * 0.8));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

export function createWoodSignTexture(topLine: string, bottomLine: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(topLine.length * 131 + bottomLine.length * 37);

  // Dark weathered Indonesian timber planks
  ctx.fillStyle = '#4e3726';
  ctx.fillRect(0, 0, 512, 192);
  for (let i = 0; i < 65; i++) {
    const y = rand() * 192;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(30,20,12,0.38)' : 'rgba(130,96,65,0.22)';
    ctx.lineWidth = 1 + rand() * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }

  // Plank divider & subtle border
  ctx.strokeStyle = 'rgba(20,12,6,0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 184);

  // Painted arrow triangle
  ctx.fillStyle = '#f5eedc';
  ctx.beginPath();
  ctx.moveTo(32, 96);
  ctx.lineTo(62, 74);
  ctx.lineTo(62, 118);
  ctx.closePath();
  ctx.fill();

  // Crisp sign text
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7f3e8';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 4;
  ctx.font = 'bold 42px "Barlow Condensed", sans-serif';
  ctx.fillText(topLine.toUpperCase().slice(0, 22), 82, 76);

  ctx.fillStyle = '#f5c542';
  ctx.font = 'bold 30px "Barlow Condensed", sans-serif';
  ctx.fillText(bottomLine.toUpperCase().slice(0, 28), 82, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createSoftSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(245, 245, 242, 0.72)');
  grad.addColorStop(0.45, 'rgba(232, 234, 230, 0.35)');
  grad.addColorStop(1, 'rgba(220, 224, 220, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createIndonesianFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 170;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(0, 0, 256, 85);
  ctx.fillStyle = '#f8f8f5';
  ctx.fillRect(0, 85, 256, 85);
  // Subtle fabric weave
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  for (let y = 0; y < 170; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGodRayTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const gradX = ctx.createLinearGradient(0, 0, w, 0);
  gradX.addColorStop(0, 'rgba(255,232,175,0)');
  gradX.addColorStop(0.5, 'rgba(255,232,175,0.22)');
  gradX.addColorStop(1, 'rgba(255,232,175,0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'destination-in';
  const gradY = ctx.createLinearGradient(0, 0, 0, h);
  gradY.addColorStop(0, 'rgba(255,255,255,0)');
  gradY.addColorStop(0.2, 'rgba(255,255,255,0.9)');
  gradY.addColorStop(0.7, 'rgba(255,255,255,0.35)');
  gradY.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
