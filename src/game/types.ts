export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type ModalType =
  | 'none'
  | 'mountains'
  | 'inventory'
  | 'character'
  | 'settings'
  | 'achievements'
  | 'map'
  | 'missions';

export type CameraMode = 'third' | 'first';

export type WeatherType = 'cerah' | 'mendung' | 'hujan' | 'kabut' | 'angin' | 'badai';

export type TimePhase = 'sunrise' | 'pagi' | 'siang' | 'sore' | 'sunset' | 'malam';

export type Difficulty = 'Pemula' | 'Menengah' | 'Sulit' | 'Ekstrem';

export type GraphicsQuality = 'rendah' | 'sedang' | 'tinggi' | 'ultra';

export type BiomeType =
  | 'hutan_tropis'
  | 'hutan_pinus'
  | 'savana'
  | 'vulkanik'
  | 'kaldera_danau'
  | 'lautan_pasir'
  | 'hutan_lumut'
  | 'kawah_belerang';

export type MountainId =
  | 'semeru'
  | 'rinjani'
  | 'merapi'
  | 'kerinci'
  | 'bromo'
  | 'prau'
  | 'gede'
  | 'slamet'
  | 'sibayak'
  | 'sinabung';

export interface Vec2 {
  x: number;
  z: number;
}

export interface WaypointDef {
  id: 'basecamp' | 'pos1' | 'pos2' | 'camp' | 'summit';
  label: string;
  x: number;
  z: number;
  distanceKm: number;
  description: string;
}

export interface MountainLake {
  x: number;
  z: number;
  radius: number;
  elevation: number;
  color: string;
}

export interface MountainConfig {
  id: MountainId;
  name: string;
  location: string;
  island: string;
  elevationMeters: number;
  difficulty: Difficulty;
  estimatedHours: string;
  description: string;
  biomes: BiomeType[];
  biomeLabels: string[];
  collageCol: 0 | 1;
  collageRow: 0 | 1 | 2 | 3 | 4;
  seed: number;
  worldRadius: number;
  peakHeight: number;
  baseTempC: number;
  smokeIntensity: number;
  hasLavaGlow: boolean;
  hasSulfur: boolean;
  hasSeaOfClouds: boolean;
  cloudHeight: number;
  treeDensity: 'padat' | 'sedang' | 'jarang';
  treeStyle: 'tropis' | 'pinus' | 'campuran';
  rockColor: string;
  grassColor: string;
  screeColor: string;
  dirtColor: string;
  skyTint: string;
  accentColor: string;
  lake?: MountainLake;
  craterRadius: number;
  craterDepth: number;
  ridgeCount: number;
  waypoints: WaypointDef[];
  /** Ordered control points for the main hiking trail */
  trailPoints: Vec2[];
  /** Recommended player level */
  recommendedLevel: number;
}

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  origin: string;
  description: string;
  jacketColor: string;
  pantsColor: string;
  packColor: string;
  hatColor: string;
  skinColor: string;
  staminaBonus: number;
  coldResist: number;
  carryBonus: number;
  avatarBg: string;
}

export type ItemCategory = 'air' | 'makanan' | 'medis' | 'camping' | 'alat';

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  quantity: number;
  description: string;
  effectLabel: string;
  hotkey?: number;
}

export interface SurvivalStats {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  thirst: number;
  fatigue: number;
  temperatureC: number;
  oxygen: number;
  altitudeMeters: number;
}

export interface CampState {
  tentPlaced: boolean;
  tentPos: Vec2 | null;
  campfireLit: boolean;
  campfirePos: Vec2 | null;
  isResting: boolean;
  isSleeping: boolean;
  flashlightOn: boolean;
}

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  targetWaypoint?: WaypointDef['id'];
  xpReward: number;
  completed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  icon: 'mountain' | 'tent' | 'camera' | 'flame' | 'sun' | 'compass' | 'award' | 'cloud';
}

export interface PlayerProgress {
  xp: number;
  level: number;
  summitedMountains: MountainId[];
  unlockedAchievements: string[];
  totalDistanceKm: number;
  nightsSurvived: number;
  photosTaken: number;
  bestTimesSec: Partial<Record<MountainId, number>>;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  cameraMode: CameraMode;
  audioVolume: number;
  muted: boolean;
  showMobileControls: 'auto' | 'always' | 'never';
  mouseSensitivity: number;
  timeSpeed: number;
  weatherOverride: WeatherType | 'auto';
}

export interface PlayerTransformSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  actionState: 'idle' | 'walk' | 'run' | 'hike' | 'climb' | 'jump' | 'rest';
}

export interface InteractableHint {
  id: string;
  label: string;
  key: string;
  type: 'pos' | 'camp' | 'tent' | 'fire' | 'water' | 'summit' | 'photo';
  waypointId?: WaypointDef['id'];
}

export interface HudSnapshot {
  mountainId: MountainId;
  stats: SurvivalStats;
  weather: WeatherType;
  timeOfDay: number; // 0..24
  timePhase: TimePhase;
  cameraMode: CameraMode;
  camp: CampState;
  player: PlayerTransformSnapshot;
  activeMission: MissionDef | null;
  missions: MissionDef[];
  nextWaypoint: WaypointDef | null;
  nextWaypointDistanceM: number;
  nextWaypointBearingDeg: number;
  interactHint: InteractableHint | null;
  elapsedSec: number;
  distanceHikedKm: number;
  photoFlash: boolean;
  toastMessage: string | null;
  endingReason: 'victory' | 'defeat' | null;
  endingMessage: string | null;
  inSafeCampZone: boolean;
  nearWater: boolean;
  progress: PlayerProgress;
  nightTimerSec: number;
  survivedNightHere: boolean;
  summitPhotoTakenHere: boolean;
}
