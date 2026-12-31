import type { MountainConfig, MountainId, Vec2 } from './types';

function hash2D(ix: number, iz: number, seed: number): number {
  let n = ix * 374761393 + iz * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, z * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

export function ridgedNoise2D(x: number, z: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, z * freq, seed + i * 47);
    const r = 1 - Math.abs(n * 2 - 1);
    val += amp * r * r;
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return val / norm;
}

function distToSegment(px: number, pz: number, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const wx = px - a.x;
  const wz = pz - a.z;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(px - (a.x + t * vx), pz - (a.z + t * vz));
}

export function distanceToTrail(m: MountainConfig, x: number, z: number): number {
  let minD = Infinity;
  const pts = m.trailPoints;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(x, z, pts[i], pts[i + 1]);
    if (d < minD) minD = d;
  }
  return minD;
}

export function sampleTrailPoint(m: MountainConfig, t: number): Vec2 {
  const pts = m.trailPoints;
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (pts.length - 1);
  const idx = Math.min(pts.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  return {
    x: pts[idx].x + (pts[idx + 1].x - pts[idx].x) * localT,
    z: pts[idx].z + (pts[idx + 1].z - pts[idx].z) * localT,
  };
}

/**
 * Generates truly distinct procedural terrain heights for each of the 10 Indonesian mountains.
 * Pure deterministic function shared by 3D mesh generation, physics, instanced flora, and minimap.
 */
export function getTerrainHeight(m: MountainConfig, x: number, z: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const normR = r / m.worldRadius;
  const nBroad = fbm2D(x * 0.011, z * 0.011, m.seed, 4);
  const nDetail = ridgedNoise2D(x * 0.024, z * 0.024, m.seed + 101, 3);
  const nFine = fbm2D(x * 0.06, z * 0.06, m.seed + 211, 2);

  let h = 0;

  switch (m.id) {
    case 'sibayak': {
      // Twin jagged volcanic ridges with wide steaming sulfur crater bowl
      const cone = Math.max(0, 1 - normR * 1.15);
      const base = Math.pow(cone, 1.35) * m.peakHeight;
      const ribs = Math.pow(0.5 + 0.5 * Math.cos(angle * 5 + 0.4), 1.4) * 5.2 * smoothstep(0.08, 0.45, normR);
      const twinRidge = Math.exp(-Math.pow((x - 16) / 18, 2) - Math.pow((z + 8) / 28, 2)) * 9;
      const craterDist = Math.hypot(x - 0, z + 6);
      const craterRim = Math.exp(-Math.pow((craterDist - m.craterRadius) / 6.5, 2)) * 6.5;
      const craterBowl = craterDist < m.craterRadius ? (1 - craterDist / m.craterRadius) * m.craterDepth : 0;
      h = base + ribs + twinRidge + craterRim - craterBowl + nDetail * 6.5 + (nBroad - 0.5) * 8 + (nFine - 0.5) * 1.6;
      break;
    }
    case 'sinabung': {
      // Steep stratovolcano cone with dramatic radial pyroclastic gullies
      const cone = Math.exp(-Math.pow(normR * 1.62, 1.65));
      const gullies = Math.sin(angle * 9 + nBroad * 2.5) * 2.8 * smoothstep(0.12, 0.55, normR) * (1 - normR * 0.6);
      const summitCap = Math.exp(-Math.pow(r / 11, 2)) * 3.5;
      h = cone * m.peakHeight + gullies + summitCap + nDetail * 5.2 + (nBroad - 0.5) * 5.5 + (nFine - 0.5) * 1.5;
      break;
    }
    case 'semeru': {
      // Towering Mahameru cone + broad Ranu Kumbolo alpine lake valley in south flank
      const peakX = 0;
      const peakZ = -18;
      const pr = Math.hypot(x - peakX, z - peakZ);
      const pNorm = pr / (m.worldRadius * 0.92);
      const cone = Math.exp(-Math.pow(pNorm * 1.55, 1.52)) * m.peakHeight;
      const screeRibs = Math.sin(Math.atan2(z - peakZ, x - peakX) * 12) * 1.6 * smoothstep(0.1, 0.45, pNorm);
      const crater = pr < m.craterRadius ? (1 - pr / m.craterRadius) * m.craterDepth : 0;
      // Fore-valley plateau & lake near (18, 42)
      const lakeD = m.lake ? Math.hypot(x - m.lake.x, z - m.lake.z) : 999;
      const lakeDip = m.lake && lakeD < m.lake.radius * 1.65 ? smoothstep(m.lake.radius * 1.65, m.lake.radius * 0.35, lakeD) * 7.5 : 0;
      const ridgeSouth = Math.exp(-Math.pow((z - 64) / 28, 2)) * 9 * (0.6 + 0.4 * nBroad);
      h = cone + screeRibs - crater + nDetail * 4.5 + (nBroad - 0.5) * 7 + ridgeSouth - lakeDip + (nFine - 0.5) * 1.3;
      if (m.lake && lakeD < m.lake.radius * 1.1) {
        h = Math.min(h, m.lake.elevation - 1.6 + (lakeD / m.lake.radius) * 1.8);
      }
      break;
    }
    case 'rinjani': {
      // Giant crescent caldera wall around Segara Anak turquoise lake + Barujari inner volcanic cone
      const ringR = 46;
      const ringDist = Math.abs(r - ringR);
      const rimBase = Math.exp(-Math.pow(ringDist / 20, 2)) * 27;
      // North-east summit peaks highest (Rinjani true peak)
      const peakBoost = Math.exp(-Math.pow((x - 10) / 26, 2) - Math.pow((z + 44) / 22, 2)) * 22;
      const outerSlope = Math.max(0, 1 - normR * 0.92) * 12;
      // Barujari small volcano rising inside crater lake
      const barujariR = Math.hypot(x + 6, z - 4);
      const barujari = Math.exp(-Math.pow(barujariR / 11, 2)) * 14.5;
      const lakeD = m.lake ? Math.hypot(x - m.lake.x, z - m.lake.z) : 999;
      h = rimBase + peakBoost + outerSlope + nDetail * 6.0 + (nBroad - 0.5) * 6.5;
      if (lakeD < 34) {
        const basin = smoothstep(34, 18, lakeD) * 19;
        h = h - basin + barujari;
        if (barujariR > 10.5 && lakeD < 28) {
          h = Math.min(h, (m.lake?.elevation ?? 12) - 1.8 + smoothstep(14, 28, lakeD) * 2.2);
        }
      }
      h += (nFine - 0.5) * 1.3;
      break;
    }
    case 'merapi': {
      // Steep asymmetric grey lava dome cone with eroded south-west ravines
      const pr = Math.hypot(x - 4, z + 10);
      const pNorm = pr / m.worldRadius;
      const cone = Math.pow(Math.max(0, 1 - pNorm * 1.12), 1.48) * m.peakHeight;
      const ravines = Math.pow(Math.abs(Math.sin(Math.atan2(z + 10, x - 4) * 7 + nBroad * 1.6)), 0.7) * 4.5 * smoothstep(0.1, 0.5, pNorm);
      const dome = Math.exp(-Math.pow(pr / 9, 2)) * 4.2;
      const crater = pr < m.craterRadius && pr > 4.5 ? (1 - Math.abs(pr - 8) / 5) * 3.5 : 0;
      h = cone - ravines * 0.45 + dome - crater + nDetail * 6.0 + (nBroad - 0.5) * 6 + (nFine - 0.5) * 1.8;
      break;
    }
    case 'kerinci': {
      // Broad sweeping rainforest base rising to a massive misty peak & wide crater
      const cone = Math.exp(-Math.pow(normR * 1.45, 1.8)) * m.peakHeight;
      const shoulder = Math.exp(-Math.pow(normR * 0.9, 2.2)) * 11;
      const crater = r < m.craterRadius ? (1 - r / m.craterRadius) * m.craterDepth : 0;
      const rim = Math.exp(-Math.pow((r - m.craterRadius) / 7, 2)) * 4.5;
      h = cone + shoulder + rim - crater + nDetail * 5.2 + (nBroad - 0.5) * 7.5 + (nFine - 0.5) * 1.4;
      break;
    }
    case 'bromo': {
      // Ribbed Batok/Bromo corrugated cone rising from flat Tengger Sea of Sand caldera
      const outerWall = smoothstep(56, 98, r) * 28 + Math.exp(-Math.pow((r - 102) / 14, 2)) * 14;
      const bromoR = Math.hypot(x - 0, z + 10);
      const bromoCone = Math.exp(-Math.pow(bromoR / 24, 1.75)) * 28;
      const corrugation = Math.sin(Math.atan2(z + 10, x) * 16) * 2.1 * smoothstep(7, 22, bromoR) * (1 - smoothstep(22, 34, bromoR));
      const crater = bromoR < m.craterRadius ? (1 - bromoR / m.craterRadius) * m.craterDepth : 0;
      // Secondary ribbed Batok cone to the left
      const batokR = Math.hypot(x + 36, z + 2);
      const batokCone = Math.exp(-Math.pow(batokR / 19, 1.65)) * 22;
      const batokRibs = Math.sin(Math.atan2(z + 2, x + 36) * 18) * 1.8 * smoothstep(3, 18, batokR) * (1 - smoothstep(18, 28, batokR));
      // Flat sandy floor inside caldera
      const sandFloor = 5.5 + (nBroad - 0.5) * 1.8;
      h = sandFloor + outerWall + bromoCone + corrugation - crater + batokCone + batokRibs + (nFine - 0.5) * 0.9;
      break;
    }
    case 'prau': {
      // Rolling emerald savanna ridge hills ("Bukit Teletubbies") above sea of clouds
      const ridge = Math.exp(-Math.pow(z / 44, 2)) * 20;
      const hills = Math.sin(x * 0.045) * Math.cos(z * 0.04) * 6.5 + Math.sin((x + z) * 0.028) * 5.2;
      const summitPeak = Math.exp(-Math.pow((x - 4) / 28, 2) - Math.pow((z + 16) / 22, 2)) * 16;
      const falloff = Math.max(0, 1 - Math.pow(normR, 2.2)) * 8;
      h = ridge + hills + summitPeak + falloff + nBroad * 7.5 + nDetail * 2.4 + (nFine - 0.5) * 1.0;
      break;
    }
    case 'gede': {
      // Twin-peak lush mossy mountain with Suryakencana flat edelweiss meadow basin
      const mainPeak = Math.exp(-Math.pow(Math.hypot(x + 8, z + 20) / 36, 1.6)) * m.peakHeight;
      const twinPeak = Math.exp(-Math.pow(Math.hypot(x - 32, z - 12) / 30, 1.7)) * (m.peakHeight * 0.72);
      // Suryakencana flat meadow
      const meadowD = Math.hypot(x - 10, z - 14);
      const meadowBlend = smoothstep(22, 6, meadowD);
      const crater = Math.hypot(x + 8, z + 20) < m.craterRadius ? (1 - Math.hypot(x + 8, z + 20) / m.craterRadius) * m.craterDepth : 0;
      h = mainPeak + twinPeak - crater + nDetail * 4.5 + (nBroad - 0.5) * 8.5 + (nFine - 0.5) * 1.2;
      h = h * (1 - meadowBlend * 0.55) + 18.5 * (meadowBlend * 0.55);
      // Small alpine pond near meadow
      if (m.lake) {
        const ld = Math.hypot(x - m.lake.x, z - m.lake.z);
        if (ld < m.lake.radius * 1.4) {
          h = Math.min(h, m.lake.elevation - 1.4 + smoothstep(0, m.lake.radius * 1.4, ld) * 2.2);
        }
      }
      break;
    }
    case 'slamet': {
      // Colossal symmetrical solitary volcano with heavy base jungle and barren boulder cap
      const cone = Math.pow(Math.max(0, 1 - normR * 1.06), 1.42) * m.peakHeight;
      const boulderRidges = Math.sin(angle * 7 + nBroad * 1.4) * 3.2 * smoothstep(0.12, 0.6, normR);
      const crater = r < m.craterRadius ? (1 - r / m.craterRadius) * m.craterDepth : 0;
      h = cone + boulderRidges - crater + nDetail * 5.8 + (nBroad - 0.5) * 5.5 + (nFine - 0.5) * 1.6;
      break;
    }
  }

  // Softly flatten small pads around basecamp, pos1, pos2, camp, summit so props sit flush
  for (const wp of m.waypoints) {
    const wd = Math.hypot(x - wp.x, z - wp.z);
    if (wd < 5.5) {
      const center = wp.id === 'summit' ? h : h;
      const flat = smoothstep(5.5, 1.5, wd);
      h = h * (1 - flat * 0.15) + center * (flat * 0.15);
    }
  }

  // Gentle trail carving for walkability
  const td = distanceToTrail(m, x, z);
  if (td < 2.8) {
    const blend = smoothstep(2.8, 0.6, td);
    h += (nFine - 0.5) * -0.35 * blend;
  }

  // Outer perimeter natural taper (never drops into ugly box void)
  if (normR > 0.92) {
    const edgeFade = smoothstep(0.92, 1.25, normR);
    h = h * (1 - edgeFade * 0.35);
  }

  return Math.max(-2, h);
}

/**
 * Estimates real-world mountain altitude (mdpl) from local 3D world Y height.
 */
export function worldYToAltitudeMeters(m: MountainConfig, y: number): number {
  const summitWp = m.waypoints.find((w) => w.id === 'summit') ?? m.waypoints[m.waypoints.length - 1];
  const baseWp = m.waypoints[0];
  const yBase = getTerrainHeight(m, baseWp.x, baseWp.z);
  const ySummit = getTerrainHeight(m, summitWp.x, summitWp.z);
  const t = Math.max(0, Math.min(1.05, (y - yBase) / Math.max(1, ySummit - yBase)));
  const minAlt = Math.max(850, m.elevationMeters - 1050);
  return Math.round(minAlt + t * (m.elevationMeters - minAlt));
}

function buildWaypoints(
  trail: Vec2[],
  names: { pos1: string; pos2: string; camp: string; summit: string },
  totalKm: number
): MountainConfig['waypoints'] {
  const sample = (idx: number): Vec2 => trail[Math.max(0, Math.min(trail.length - 1, idx))];
  const pBase = sample(0);
  const p1 = sample(Math.floor((trail.length - 1) * 0.26));
  const p2 = sample(Math.floor((trail.length - 1) * 0.52));
  const pCamp = sample(Math.floor((trail.length - 1) * 0.74));
  const pSum = sample(trail.length - 1);
  return [
    { id: 'basecamp', label: 'Basecamp', x: pBase.x, z: pBase.z, distanceKm: 0, description: 'Titik awal pendakian & registrasi jalur.' },
    { id: 'pos1', label: names.pos1, x: p1.x, z: p1.z, distanceKm: +(totalKm * 0.26).toFixed(1), description: 'Pos istirahat pertama di batas hutan bawah.' },
    { id: 'pos2', label: names.pos2, x: p2.x, z: p2.z, distanceKm: +(totalKm * 0.52).toFixed(1), description: 'Pos pantau jalur tengah dengan pemandangan terbuka.' },
    { id: 'camp', label: names.camp, x: pCamp.x, z: pCamp.z, distanceKm: +(totalKm * 0.74).toFixed(1), description: 'Area aman mendirikan tenda dan menyalakan api unggun.' },
    { id: 'summit', label: names.summit, x: pSum.x, z: pSum.z, distanceKm: totalKm, description: 'Titik puncak tertinggi gunung.' },
  ];
}

const SIBAYAK_TRAIL: Vec2[] = [
  { x: 0, z: 74 },
  { x: -10, z: 62 },
  { x: -18, z: 48 },
  { x: -12, z: 34 },
  { x: -4, z: 22 },
  { x: 10, z: 14 },
  { x: 18, z: 4 },
  { x: 14, z: -8 },
  { x: 4, z: -18 },
];

const SINABUNG_TRAIL: Vec2[] = [
  { x: -8, z: 76 },
  { x: 4, z: 62 },
  { x: 18, z: 48 },
  { x: 24, z: 32 },
  { x: 14, z: 20 },
  { x: 2, z: 12 },
  { x: -8, z: 4 },
  { x: -2, z: -4 },
];

const SEMERU_TRAIL: Vec2[] = [
  { x: 26, z: 76 },
  { x: 22, z: 58 },
  { x: 16, z: 40 },
  { x: 4, z: 28 },
  { x: -10, z: 18 },
  { x: -16, z: 4 },
  { x: -10, z: -8 },
  { x: 0, z: -18 },
];

const RINJANI_TRAIL: Vec2[] = [
  { x: -26, z: 74 },
  { x: -34, z: 56 },
  { x: -42, z: 36 },
  { x: -44, z: 12 },
  { x: -40, z: -14 },
  { x: -26, z: -34 },
  { x: -6, z: -44 },
  { x: 10, z: -44 },
];

const MERAPI_TRAIL: Vec2[] = [
  { x: -4, z: 74 },
  { x: -16, z: 58 },
  { x: -20, z: 42 },
  { x: -12, z: 28 },
  { x: 2, z: 18 },
  { x: 12, z: 6 },
  { x: 10, z: -4 },
  { x: 4, z: -10 },
];

const KERINCI_TRAIL: Vec2[] = [
  { x: 0, z: 78 },
  { x: 14, z: 64 },
  { x: 22, z: 46 },
  { x: 16, z: 30 },
  { x: 6, z: 18 },
  { x: -8, z: 10 },
  { x: -10, z: 2 },
  { x: 0, z: -6 },
];

const BROMO_TRAIL: Vec2[] = [
  { x: 18, z: 78 },
  { x: 12, z: 58 },
  { x: 6, z: 40 },
  { x: -4, z: 26 },
  { x: -10, z: 12 },
  { x: -4, z: 2 },
  { x: 6, z: -4 },
  { x: 12, z: -10 },
];

const PRAU_TRAIL: Vec2[] = [
  { x: -42, z: 58 },
  { x: -34, z: 40 },
  { x: -24, z: 24 },
  { x: -14, z: 10 },
  { x: -6, z: -2 },
  { x: 0, z: -10 },
  { x: 4, z: -16 },
];

const GEDE_TRAIL: Vec2[] = [
  { x: 28, z: 74 },
  { x: 22, z: 54 },
  { x: 16, z: 36 },
  { x: 12, z: 18 },
  { x: 4, z: 4 },
  { x: -6, z: -8 },
  { x: -10, z: -18 },
];

const SLAMET_TRAIL: Vec2[] = [
  { x: 0, z: 78 },
  { x: -14, z: 62 },
  { x: -22, z: 44 },
  { x: -14, z: 28 },
  { x: -4, z: 16 },
  { x: 8, z: 8 },
  { x: 10, z: -2 },
  { x: 0, z: -10 },
];

export const MOUNTAINS: MountainConfig[] = [
  {
    id: 'sibayak',
    name: 'Gunung Sibayak',
    location: 'Sumatera Utara',
    island: 'Sumatera',
    elevationMeters: 2094,
    difficulty: 'Pemula',
    estimatedHours: '2 - 3 Jam',
    description:
      'Level pertama yang ideal bagi pendaki: jalur hutan pinus berbatu menuju kawah belerang aktif dengan kepulan fumarol dan panorama Berastagi.',
    biomes: ['hutan_pinus', 'kawah_belerang', 'hutan_tropis'],
    biomeLabels: ['Hutan Pinus', 'Kawah Belerang', 'Fumarol Aktif'],
    collageCol: 0,
    collageRow: 4,
    seed: 101,
    worldRadius: 112,
    peakHeight: 40,
    baseTempC: 19,
    smokeIntensity: 0.9,
    hasLavaGlow: false,
    hasSulfur: true,
    hasSeaOfClouds: true,
    cloudHeight: 16,
    treeDensity: 'sedang',
    treeStyle: 'pinus',
    rockColor: '#6f6c58',
    grassColor: '#4c6d38',
    screeColor: '#b7ae66',
    dirtColor: '#7a6348',
    skyTint: '#8ab8d8',
    accentColor: '#eab308',
    craterRadius: 14,
    craterDepth: 9,
    ridgeCount: 5,
    lake: { x: -3, z: -7, radius: 7.5, elevation: 25, color: '#6b9d8c' },
    trailPoints: SIBAYAK_TRAIL,
    waypoints: buildWaypoints(SIBAYAK_TRAIL, {
      pos1: 'Pos 1 Hutan Pinus',
      pos2: 'Pos 2 Jalur Berbatu',
      camp: 'Camp Kawah',
      summit: 'Puncak Takal Kuda',
    }, 3.2),
    recommendedLevel: 1,
  },
  {
    id: 'semeru',
    name: 'Gunung Semeru',
    location: 'Jawa Timur',
    island: 'Jawa',
    elevationMeters: 3676,
    difficulty: 'Ekstrem',
    estimatedHours: '2 - 3 Hari',
    description:
      'Gunung tertinggi di Pulau Jawa dengan danau alpine menawan, padang savana luas, lautan awan, dan tanjakan pasir berkerikil menuju Puncak Mahameru.',
    biomes: ['hutan_pinus', 'kaldera_danau', 'savana', 'vulkanik'],
    biomeLabels: ['Danau Alpine', 'Savana Cemara', 'Puncak Mahameru'],
    collageCol: 0,
    collageRow: 0,
    seed: 202,
    worldRadius: 118,
    peakHeight: 54,
    baseTempC: 15,
    smokeIntensity: 1.0,
    hasLavaGlow: true,
    hasSulfur: false,
    hasSeaOfClouds: true,
    cloudHeight: 20,
    treeDensity: 'sedang',
    treeStyle: 'campuran',
    rockColor: '#4f4e52',
    grassColor: '#5c7238',
    screeColor: '#6d665c',
    dirtColor: '#7c654d',
    skyTint: '#7caad8',
    accentColor: '#eab308',
    craterRadius: 9,
    craterDepth: 7,
    ridgeCount: 12,
    lake: { x: 24, z: 42, radius: 13.5, elevation: 15.5, color: '#2b7a94' },
    trailPoints: SEMERU_TRAIL,
    waypoints: buildWaypoints(SEMERU_TRAIL, {
      pos1: 'Pos 1 Watu Rejeng',
      pos2: 'Pos 2 Danau Ranu',
      camp: 'Camp Kalimati',
      summit: 'Puncak Mahameru',
    }, 8.5),
    recommendedLevel: 4,
  },
  {
    id: 'rinjani',
    name: 'Gunung Rinjani',
    location: 'Lombok, NTB',
    island: 'Lombok',
    elevationMeters: 3726,
    difficulty: 'Ekstrem',
    estimatedHours: '3 - 4 Hari',
    description:
      'Kaldera raksasa yang mengelilingi Danau Segara Anak biru jernih dengan kerucut vulkanik Gunung Barujari di tengahnya.',
    biomes: ['savana', 'kaldera_danau', 'vulkanik'],
    biomeLabels: ['Kaldera Raksasa', 'Segara Anak', 'Punggung Tebing'],
    collageCol: 1,
    collageRow: 0,
    seed: 303,
    worldRadius: 120,
    peakHeight: 52,
    baseTempC: 16,
    smokeIntensity: 0.65,
    hasLavaGlow: false,
    hasSulfur: true,
    hasSeaOfClouds: true,
    cloudHeight: 19,
    treeDensity: 'jarang',
    treeStyle: 'tropis',
    rockColor: '#6a655c',
    grassColor: '#667a3b',
    screeColor: '#8d806a',
    dirtColor: '#846b50',
    skyTint: '#6fa4d8',
    accentColor: '#38bdf8',
    craterRadius: 28,
    craterDepth: 16,
    ridgeCount: 8,
    lake: { x: 0, z: 0, radius: 29, elevation: 13.5, color: '#1b6d96' },
    trailPoints: RINJANI_TRAIL,
    waypoints: buildWaypoints(RINJANI_TRAIL, {
      pos1: 'Pos 1 Savana',
      pos2: 'Pos 2 Plawangan',
      camp: 'Camp Kaldera',
      summit: 'Puncak Anjani',
    }, 9.2),
    recommendedLevel: 5,
  },
  {
    id: 'merapi',
    name: 'Gunung Merapi',
    location: 'Yogyakarta',
    island: 'Jawa',
    elevationMeters: 2930,
    difficulty: 'Sulit',
    estimatedHours: '5 - 7 Jam',
    description:
      'Gunung berapi paling aktif di Indonesia dengan kubah lava berasap, jurang batu vulkanik curam, dan jalur pendakian dramatis.',
    biomes: ['vulkanik', 'hutan_pinus'],
    biomeLabels: ['Kubah Lava', 'Jalur Vulkanik', 'Batu Andesit'],
    collageCol: 0,
    collageRow: 1,
    seed: 404,
    worldRadius: 112,
    peakHeight: 49,
    baseTempC: 18,
    smokeIntensity: 1.0,
    hasLavaGlow: true,
    hasSulfur: false,
    hasSeaOfClouds: true,
    cloudHeight: 18,
    treeDensity: 'jarang',
    treeStyle: 'pinus',
    rockColor: '#48474b',
    grassColor: '#4c6137',
    screeColor: '#5c5855',
    dirtColor: '#695b4e',
    skyTint: '#8da8c4',
    accentColor: '#f97316',
    craterRadius: 10,
    craterDepth: 5,
    ridgeCount: 7,
    trailPoints: MERAPI_TRAIL,
    waypoints: buildWaypoints(MERAPI_TRAIL, {
      pos1: 'Pos 1 New Selo',
      pos2: 'Pos 2 Watu Gajah',
      camp: 'Camp Pasar Bubrah',
      summit: 'Puncak Garuda',
    }, 4.8),
    recommendedLevel: 3,
  },
  {
    id: 'kerinci',
    name: 'Gunung Kerinci',
    location: 'Jambi',
    island: 'Sumatera',
    elevationMeters: 3805,
    difficulty: 'Ekstrem',
    estimatedHours: '2 Hari',
    description:
      'Atap Sumatera sekaligus gunung berapi tertinggi di Indonesia, menembus hutan hujan tropis lebat menuju kawah luas berkabut.',
    biomes: ['hutan_tropis', 'hutan_lumut', 'vulkanik'],
    biomeLabels: ['Hutan Hujan', 'Atap Sumatera', 'Kawah Berkabut'],
    collageCol: 1,
    collageRow: 1,
    seed: 505,
    worldRadius: 118,
    peakHeight: 55,
    baseTempC: 14,
    smokeIntensity: 0.75,
    hasLavaGlow: false,
    hasSulfur: true,
    hasSeaOfClouds: true,
    cloudHeight: 22,
    treeDensity: 'padat',
    treeStyle: 'tropis',
    rockColor: '#4c524f',
    grassColor: '#2d5c32',
    screeColor: '#6d695e',
    dirtColor: '#5e4b38',
    skyTint: '#79a4c9',
    accentColor: '#22c55e',
    craterRadius: 13,
    craterDepth: 9,
    ridgeCount: 8,
    trailPoints: KERINCI_TRAIL,
    waypoints: buildWaypoints(KERINCI_TRAIL, {
      pos1: 'Pos 1 Bangku Panjang',
      pos2: 'Pos 2 Batu Lumut',
      camp: 'Camp Shelter III',
      summit: 'Puncak Indrapura',
    }, 7.6),
    recommendedLevel: 5,
  },
  {
    id: 'bromo',
    name: 'Gunung Bromo',
    location: 'Jawa Timur',
    island: 'Jawa',
    elevationMeters: 2329,
    difficulty: 'Pemula',
    estimatedHours: '1 - 2 Jam',
    description:
      'Ikon Jawa Timur di tengah Lautan Pasir Tengger yang luas, diapit Gunung Batok bergaris simetris dan kawah berasap dramatis.',
    biomes: ['lautan_pasir', 'vulkanik'],
    biomeLabels: ['Lautan Pasir', 'Kawah Bromo', 'Sunrise Tengger'],
    collageCol: 0,
    collageRow: 2,
    seed: 606,
    worldRadius: 116,
    peakHeight: 38,
    baseTempC: 16,
    smokeIntensity: 0.9,
    hasLavaGlow: true,
    hasSulfur: true,
    hasSeaOfClouds: true,
    cloudHeight: 13,
    treeDensity: 'jarang',
    treeStyle: 'pinus',
    rockColor: '#595149',
    grassColor: '#606d3d',
    screeColor: '#807058',
    dirtColor: '#6e5c48',
    skyTint: '#9fb0c8',
    accentColor: '#f59e0b',
    craterRadius: 10,
    craterDepth: 11,
    ridgeCount: 16,
    trailPoints: BROMO_TRAIL,
    waypoints: buildWaypoints(BROMO_TRAIL, {
      pos1: 'Pos 1 Lautan Pasir',
      pos2: 'Pos 2 Pura Luhur',
      camp: 'Camp Kaldera Pasir',
      summit: 'Bibir Kawah Bromo',
    }, 3.6),
    recommendedLevel: 1,
  },
  {
    id: 'prau',
    name: 'Gunung Prau',
    location: 'Jawa Tengah',
    island: 'Jawa',
    elevationMeters: 2565,
    difficulty: 'Pemula',
    estimatedHours: '3 - 4 Jam',
    description:
      'Padang rumput savana bergelombang di dataran tinggi Dieng dengan lautan awan emas yang terkenal untuk berburu matahari terbit.',
    biomes: ['savana', 'hutan_pinus'],
    biomeLabels: ['Savana Emas', 'Lautan Awan', 'Sunrise Dieng'],
    collageCol: 1,
    collageRow: 2,
    seed: 707,
    worldRadius: 112,
    peakHeight: 38,
    baseTempC: 15,
    smokeIntensity: 0,
    hasLavaGlow: false,
    hasSulfur: false,
    hasSeaOfClouds: true,
    cloudHeight: 15,
    treeDensity: 'sedang',
    treeStyle: 'pinus',
    rockColor: '#5a5f50',
    grassColor: '#5b8233',
    screeColor: '#879355',
    dirtColor: '#725c42',
    skyTint: '#92bce0',
    accentColor: '#facc15',
    craterRadius: 0,
    craterDepth: 0,
    ridgeCount: 4,
    trailPoints: PRAU_TRAIL,
    waypoints: buildWaypoints(PRAU_TRAIL, {
      pos1: 'Pos 1 Patak Banteng',
      pos2: 'Pos 2 Cacingan',
      camp: 'Camp Sunrise Prau',
      summit: 'Puncak Prau',
    }, 3.5),
    recommendedLevel: 1,
  },
  {
    id: 'gede',
    name: 'Gunung Gede',
    location: 'Jawa Barat',
    island: 'Jawa',
    elevationMeters: 2958,
    difficulty: 'Menengah',
    estimatedHours: '5 - 7 Jam',
    description:
      'Hutan hujan pegunungan Jawa Barat yang rimbun menuju padang edelweiss Alun-Alun Suryakencana dan kawah kembar.',
    biomes: ['hutan_tropis', 'hutan_lumut', 'savana'],
    biomeLabels: ['Hutan Lumut', 'Padang Edelweiss', 'Kawah Ratu'],
    collageCol: 0,
    collageRow: 3,
    seed: 808,
    worldRadius: 115,
    peakHeight: 46,
    baseTempC: 17,
    smokeIntensity: 0.45,
    hasLavaGlow: false,
    hasSulfur: false,
    hasSeaOfClouds: true,
    cloudHeight: 17,
    treeDensity: 'padat',
    treeStyle: 'tropis',
    rockColor: '#50564f',
    grassColor: '#366838',
    screeColor: '#787e5e',
    dirtColor: '#614d3a',
    skyTint: '#7daac9',
    accentColor: '#4ade80',
    craterRadius: 11,
    craterDepth: 7,
    ridgeCount: 6,
    lake: { x: 14, z: 10, radius: 6.5, elevation: 18.2, color: '#3b8299' },
    trailPoints: GEDE_TRAIL,
    waypoints: buildWaypoints(GEDE_TRAIL, {
      pos1: 'Pos 1 Telaga Biru',
      pos2: 'Pos 2 Kandang Badak',
      camp: 'Camp Suryakencana',
      summit: 'Puncak Gede',
    }, 5.8),
    recommendedLevel: 2,
  },
  {
    id: 'slamet',
    name: 'Gunung Slamet',
    location: 'Jawa Tengah',
    island: 'Jawa',
    elevationMeters: 3428,
    difficulty: 'Sulit',
    estimatedHours: '7 - 9 Jam',
    description:
      'Gunung berapi tunggal tertinggi di Jawa Tengah dengan hutan pinus padat yang berubah menjadi lautan batu vulkanik menjelang puncak.',
    biomes: ['hutan_pinus', 'vulkanik'],
    biomeLabels: ['Hutan Pinus', 'Batu Vulkanik', 'Kawah Slamet'],
    collageCol: 1,
    collageRow: 3,
    seed: 909,
    worldRadius: 116,
    peakHeight: 51,
    baseTempC: 15,
    smokeIntensity: 0.65,
    hasLavaGlow: false,
    hasSulfur: false,
    hasSeaOfClouds: true,
    cloudHeight: 20,
    treeDensity: 'padat',
    treeStyle: 'pinus',
    rockColor: '#4c4948',
    grassColor: '#3f6336',
    screeColor: '#685f57',
    dirtColor: '#645242',
    skyTint: '#80a8cc',
    accentColor: '#eab308',
    craterRadius: 12,
    craterDepth: 8,
    ridgeCount: 7,
    trailPoints: SLAMET_TRAIL,
    waypoints: buildWaypoints(SLAMET_TRAIL, {
      pos1: 'Pos 1 Pondok Gembirung',
      pos2: 'Pos 2 Samarantu',
      camp: 'Camp Plawangan',
      summit: 'Puncak Surono',
    }, 6.9),
    recommendedLevel: 3,
  },
  {
    id: 'sinabung',
    name: 'Gunung Sinabung',
    location: 'Sumatera Utara',
    island: 'Sumatera',
    elevationMeters: 2460,
    difficulty: 'Sulit',
    estimatedHours: '5 - 6 Jam',
    description:
      'Gunung berapi stratovolcano ikonik Dataran Tinggi Karo dengan lereng curam abu vulkanik, hutan lebat di kaki gunung, dan kolom asap puncak.',
    biomes: ['hutan_tropis', 'vulkanik'],
    biomeLabels: ['Hutan Karo', 'Abu Vulkanik', 'Kolom Asap'],
    collageCol: 1,
    collageRow: 4,
    seed: 1010,
    worldRadius: 114,
    peakHeight: 48,
    baseTempC: 18,
    smokeIntensity: 1.0,
    hasLavaGlow: true,
    hasSulfur: true,
    hasSeaOfClouds: true,
    cloudHeight: 19,
    treeDensity: 'sedang',
    treeStyle: 'campuran',
    rockColor: '#524e4c',
    grassColor: '#3d6833',
    screeColor: '#756a62',
    dirtColor: '#665344',
    skyTint: '#8cb0cc',
    accentColor: '#f97316',
    craterRadius: 9,
    craterDepth: 6,
    ridgeCount: 9,
    trailPoints: SINABUNG_TRAIL,
    waypoints: buildWaypoints(SINABUNG_TRAIL, {
      pos1: 'Pos 1 Hutan Karo',
      pos2: 'Pos 2 Lereng Batu',
      camp: 'Camp Punggung Timur',
      summit: 'Puncak Sinabung',
    }, 5.1),
    recommendedLevel: 3,
  },
];

export function getMountainById(id: MountainId): MountainConfig {
  return MOUNTAINS.find((m) => m.id === id) ?? MOUNTAINS[0];
}
