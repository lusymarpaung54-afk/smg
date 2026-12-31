import type {
  CharacterProfile,
  InventoryItem,
  MissionDef,
  MountainConfig,
  PlayerProgress,
  SurvivalStats,
  TimePhase,
  WeatherType,
} from './types';

export const WEATHER_LABELS: Record<WeatherType, string> = {
  cerah: 'Cerah',
  mendung: 'Mendung',
  hujan: 'Hujan',
  kabut: 'Kabut',
  angin: 'Angin Kencang',
  badai: 'Badai',
};

export const TIME_PHASE_LABELS: Record<TimePhase, string> = {
  sunrise: 'Sunrise',
  pagi: 'Pagi',
  siang: 'Siang',
  sore: 'Sore',
  sunset: 'Sunset',
  malam: 'Malam',
};

export function getTimePhase(timeOfDay: number): TimePhase {
  const h = ((timeOfDay % 24) + 24) % 24;
  if (h >= 5 && h < 6.75) return 'sunrise';
  if (h >= 6.75 && h < 10.5) return 'pagi';
  if (h >= 10.5 && h < 14.5) return 'siang';
  if (h >= 14.5 && h < 17) return 'sore';
  if (h >= 17 && h < 18.75) return 'sunset';
  return 'malam';
}

export function formatClock(timeOfDay: number): string {
  const wrapped = ((timeOfDay % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.floor((wrapped - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeAmbientTempC(
  mountain: MountainConfig,
  altitudeMeters: number,
  timeOfDay: number,
  weather: WeatherType,
  nearFire: boolean,
  inTent: boolean
): number {
  const altDiffKm = Math.max(0, altitudeMeters - Math.max(850, mountain.elevationMeters - 1050)) / 1000;
  const lapse = altDiffKm * 6.5;
  const phase = ((timeOfDay % 24) + 24) % 24;
  const diurnal = -Math.cos(((phase - 2.5) / 24) * Math.PI * 2) * 4.5;
  const weatherMod: Record<WeatherType, number> = {
    cerah: 1.5,
    mendung: -1.0,
    kabut: -2.0,
    hujan: -4.0,
    angin: -3.5,
    badai: -6.5,
  };
  let temp = mountain.baseTempC - lapse + diurnal + weatherMod[weather];
  if (nearFire) temp += 8.5;
  if (inTent) temp += 5.0;
  return Math.round(temp * 10) / 10;
}

export function computeOxygenPct(altitudeMeters: number): number {
  if (altitudeMeters <= 2000) return 100;
  const excess = altitudeMeters - 2000;
  return Math.max(58, Math.round(100 - excess * 0.018));
}

export function createInitialStats(mountain: MountainConfig): SurvivalStats {
  const baseAlt = Math.max(850, mountain.elevationMeters - 1050);
  return {
    health: 100,
    maxHealth: 100,
    stamina: 100,
    maxStamina: 100,
    hunger: 92,
    thirst: 90,
    fatigue: 8,
    temperatureC: computeAmbientTempC(mountain, baseAlt, 6.5, 'cerah', false, false),
    oxygen: computeOxygenPct(baseAlt),
    altitudeMeters: baseAlt,
  };
}

export interface SurvivalTickInput {
  stats: SurvivalStats;
  mountain: MountainConfig;
  character: CharacterProfile;
  dt: number;
  speed: number;
  isRunning: boolean;
  isClimbing: boolean;
  isResting: boolean;
  isSleeping: boolean;
  nearFire: boolean;
  inTent: boolean;
  weather: WeatherType;
  timeOfDay: number;
  altitudeMeters: number;
}

export function stepSurvival(input: SurvivalTickInput): { stats: SurvivalStats; defeatReason: string | null } {
  const { stats, mountain, character, dt, speed, isRunning, isClimbing, isResting, isSleeping, nearFire, inTent, weather, timeOfDay, altitudeMeters } = input;
  const next: SurvivalStats = { ...stats };
  next.altitudeMeters = Math.round(altitudeMeters);
  next.oxygen = computeOxygenPct(altitudeMeters);
  next.temperatureC = computeAmbientTempC(mountain, altitudeMeters, timeOfDay, weather, nearFire, inTent);

  const altitudeFactor = 1 + (100 - next.oxygen) / 110;
  const staminaEff = 1 - character.staminaBonus * 0.01;
  const moving = speed > 0.35;

  // Stamina drain & recovery
  if (isSleeping) {
    next.stamina = Math.min(next.maxStamina, next.stamina + 26 * dt);
    next.fatigue = Math.max(0, next.fatigue - 18 * dt);
    next.health = Math.min(next.maxHealth, next.health + 4.5 * dt);
  } else if (isResting) {
    next.stamina = Math.min(next.maxStamina, next.stamina + 14 * dt);
    next.fatigue = Math.max(0, next.fatigue - 6 * dt);
    if (nearFire || inTent) {
      next.health = Math.min(next.maxHealth, next.health + 1.8 * dt);
    }
  } else if (moving && isRunning) {
    next.stamina = Math.max(0, next.stamina - 9.5 * altitudeFactor * staminaEff * dt);
    next.fatigue = Math.min(100, next.fatigue + 1.4 * dt);
  } else if (moving && isClimbing) {
    next.stamina = Math.max(0, next.stamina - 4.8 * altitudeFactor * staminaEff * dt);
    next.fatigue = Math.min(100, next.fatigue + 0.9 * dt);
  } else if (moving) {
    next.stamina = Math.max(0, next.stamina - 1.1 * altitudeFactor * staminaEff * dt);
    next.fatigue = Math.min(100, next.fatigue + 0.25 * dt);
  } else {
    next.stamina = Math.min(next.maxStamina, next.stamina + (nearFire ? 11 : 7.5) * dt);
    next.fatigue = Math.max(0, next.fatigue - 0.6 * dt);
  }

  // Hunger & thirst
  const activityMult = isSleeping ? 0.35 : isRunning ? 1.8 : moving ? 1.15 : 0.6;
  next.hunger = Math.max(0, next.hunger - 0.22 * activityMult * dt);
  const heatDrinkMult = weather === 'cerah' ? 1.15 : 0.9;
  next.thirst = Math.max(0, next.thirst - 0.3 * activityMult * heatDrinkMult * dt);

  // Health penalties from cold, hunger, thirst, storm, altitude
  let hpDrain = 0;
  if (next.hunger <= 0) hpDrain += 2.2;
  if (next.thirst <= 0) hpDrain += 3.0;
  const coldThreshold = 6 - character.coldResist * 0.25;
  if (next.temperatureC < coldThreshold && !nearFire && !inTent) {
    hpDrain += (coldThreshold - next.temperatureC) * 0.24;
  }
  if (weather === 'badai' && !inTent) {
    hpDrain += 1.4;
  }

  if (hpDrain > 0) {
    next.health = Math.max(0, next.health - hpDrain * dt);
  } else if (next.hunger > 45 && next.thirst > 45 && next.fatigue < 70) {
    next.health = Math.min(next.maxHealth, next.health + 0.35 * dt);
  }

  let defeatReason: string | null = null;
  if (next.health <= 0) {
    if (next.temperatureC < coldThreshold && !nearFire && !inTent) {
      defeatReason = 'Kamu mengalami hipotermia karena suhu ekstrem tanpa api unggun atau tenda.';
    } else if (next.thirst <= 0) {
      defeatReason = 'Kamu kehabisan air dan mengalami dehidrasi berat di jalur pendakian.';
    } else if (next.hunger <= 0) {
      defeatReason = 'Energi tubuh habis karena kelaparan di tengah pendakian.';
    } else {
      defeatReason = 'Kondisi tubuh menurun akibat cuaca buruk dan kelelahan.';
    }
  }

  return { stats: next, defeatReason };
}

export function applyInventoryItem(
  stats: SurvivalStats,
  items: InventoryItem[],
  itemId: string
): { stats: SurvivalStats; items: InventoryItem[]; message: string; used: boolean; special?: 'tent' | 'fire' | 'flashlight' | 'pole' } {
  const idx = items.findIndex((it) => it.id === itemId);
  if (idx === -1) return { stats, items, message: 'Barang tidak ditemukan.', used: false };
  const item = items[idx];

  if (item.id === 'pole') {
    return { stats, items, message: 'Trekking pole aktif — mengurangi konsumsi stamina di tanjakan.', used: false, special: 'pole' };
  }
  if (item.id === 'flashlight') {
    return { stats, items, message: 'Senter diubah statusnya.', used: false, special: 'flashlight' };
  }
  if (item.id === 'tent') {
    return { stats, items, message: 'Mendirikan tenda...', used: false, special: 'tent' };
  }
  if (item.id === 'stove') {
    return { stats, items, message: 'Menyalakan api unggun / kompor lapangan...', used: false, special: 'fire' };
  }
  if (item.quantity <= 0) {
    return { stats, items, message: `${item.name} sudah habis.`, used: false };
  }

  const nextStats = { ...stats };
  let message = `Menggunakan ${item.name}.`;

  if (item.id === 'water') {
    nextStats.thirst = Math.min(100, nextStats.thirst + 45);
    nextStats.stamina = Math.min(nextStats.maxStamina, nextStats.stamina + 20);
    message = 'Air diminum (+45 Hidrasi, +20 Stamina).';
  } else if (item.id === 'noodle') {
    nextStats.hunger = Math.min(100, nextStats.hunger + 48);
    nextStats.stamina = Math.min(nextStats.maxStamina, nextStats.stamina + 25);
    nextStats.fatigue = Math.max(0, nextStats.fatigue - 18);
    message = 'Makanan hangat disantap (+48 Energi, +25 Stamina).';
  } else if (item.id === 'snack') {
    nextStats.hunger = Math.min(100, nextStats.hunger + 22);
    nextStats.stamina = Math.min(nextStats.maxStamina, nextStats.stamina + 30);
    message = 'Camilan energi dimakan (+22 Lapar, +30 Stamina).';
  } else if (item.id === 'medkit') {
    nextStats.health = Math.min(nextStats.maxHealth, nextStats.health + 50);
    nextStats.fatigue = Math.max(0, nextStats.fatigue - 20);
    message = 'Kotak P3K digunakan (+50 Kesehatan).';
  } else if (item.id === 'coffee') {
    nextStats.stamina = Math.min(nextStats.maxStamina, nextStats.stamina + 38);
    nextStats.thirst = Math.min(100, nextStats.thirst + 20);
    nextStats.fatigue = Math.max(0, nextStats.fatigue - 28);
    message = 'Kopi panas dinikmati (+38 Stamina, badan lebih hangat).';
  } else {
    return { stats, items, message: `${item.name} tidak dapat dipakai langsung.`, used: false };
  }

  const nextItems = items.map((it, i) => (i === idx ? { ...it, quantity: Math.max(0, it.quantity - 1) } : it));
  return { stats: nextStats, items: nextItems, message, used: true };
}

export function createMissionsForMountain(mountain: MountainConfig): MissionDef[] {
  const pos1 = mountain.waypoints.find((w) => w.id === 'pos1');
  const pos2 = mountain.waypoints.find((w) => w.id === 'pos2');
  const camp = mountain.waypoints.find((w) => w.id === 'camp');
  const summit = mountain.waypoints.find((w) => w.id === 'summit');
  return [
    {
      id: 'start',
      title: 'Mulai Pendakian',
      description: `Tinggalkan basecamp dan mulai perjalanan di ${mountain.name}.`,
      xpReward: 50,
      completed: true,
    },
    {
      id: 'pos1',
      title: `Capai ${pos1?.label ?? 'Pos 1'}`,
      description: 'Ikuti jalur pendakian bertanda papan kayu menuju Pos 1.',
      targetWaypoint: 'pos1',
      xpReward: 100,
      completed: false,
    },
    {
      id: 'pos2',
      title: `Capai ${pos2?.label ?? 'Pos 2'}`,
      description: 'Lanjutkan pendakian melewati hutan menuju Pos 2.',
      targetWaypoint: 'pos2',
      xpReward: 140,
      completed: false,
    },
    {
      id: 'tent',
      title: 'Dirikan Tenda',
      description: `Pasang tenda di sekitar ${camp?.label ?? 'area camping'} (tekan 5 atau E).`,
      targetWaypoint: 'camp',
      xpReward: 150,
      completed: false,
    },
    {
      id: 'night',
      title: 'Bertahan di Malam Hari',
      description: 'Beristirahat di dekat api unggun atau tidur di tenda melewati malam.',
      targetWaypoint: 'camp',
      xpReward: 180,
      completed: false,
    },
    {
      id: 'summit',
      title: `Capai ${summit?.label ?? 'Puncak'}`,
      description: `Taklukkan puncak ${mountain.name} (${mountain.elevationMeters.toLocaleString('id-ID')} mdpl).`,
      targetWaypoint: 'summit',
      xpReward: 320,
      completed: false,
    },
    {
      id: 'photo',
      title: 'Ambil Foto Puncak',
      description: 'Abadikan panorama di puncak gunung (tekan P atau tombol E).',
      targetWaypoint: 'summit',
      xpReward: 160,
      completed: false,
    },
  ];
}

export function xpNeededForLevel(level: number): number {
  return 250 + (level - 1) * 180;
}

export function addXp(progress: PlayerProgress, amount: number): { progress: PlayerProgress; leveledUp: boolean } {
  let xp = progress.xp + amount;
  let level = progress.level;
  let leveledUp = false;
  while (xp >= xpNeededForLevel(level)) {
    xp -= xpNeededForLevel(level);
    level += 1;
    leveledUp = true;
  }
  return {
    progress: { ...progress, xp, level },
    leveledUp,
  };
}

export function pickNextWeather(current: WeatherType, seed: number): WeatherType {
  const pool: WeatherType[] = ['cerah', 'cerah', 'mendung', 'kabut', 'hujan', 'angin', 'badai'];
  const idx = Math.floor(Math.abs(Math.sin(seed * 91.7 + 13.3) * 10000)) % pool.length;
  const candidate = pool[idx];
  if (candidate === current) return pool[(idx + 1) % pool.length];
  return candidate;
}

export function bearingDegrees(fromX: number, fromZ: number, toX: number, toZ: number): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  // 0 deg = North (-Z), 90 deg = East (+X)
  const rad = Math.atan2(dx, -dz);
  return ((rad * 180) / Math.PI + 360) % 360;
}

export const STORAGE_KEY = 'ima3d_progress_v1';
export const SETTINGS_KEY = 'ima3d_settings_v1';

export function defaultProgress(): PlayerProgress {
  return {
    xp: 120,
    level: 1,
    summitedMountains: [],
    unlockedAchievements: [],
    totalDistanceKm: 0,
    nightsSurvived: 0,
    photosTaken: 0,
    bestTimesSec: {},
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...defaultProgress(),
      ...parsed,
      summitedMountains: Array.isArray(parsed.summitedMountains) ? parsed.summitedMountains : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      bestTimesSec: parsed.bestTimesSec ?? {},
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(p: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage quota errors
  }
}
