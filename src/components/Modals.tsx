import {
  X,
  User,
  Backpack,
  Settings,
  Trophy,
  Map as MapIcon,
  ListChecks,
  CheckCircle2,
  Circle,
  Volume2,
  VolumeX,
  Sun,
  CloudRain,
  RotateCcw,
  Play,
  Home,
  Mountain,
  Flame,
  Tent,
  Camera,
  Compass,
  Award,
  Cloud,
} from 'lucide-react';
import { ACHIEVEMENTS, CHARACTERS } from '../game/data';
import { formatClock, WEATHER_LABELS, xpNeededForLevel } from '../game/survival';
import type {
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  InventoryItem,
  MountainConfig,
  PlayerProgress,
  WaypointDef,
  WeatherType,
} from '../game/types';

function ModalFrame({
  title,
  subtitle,
  icon: Icon,
  onClose,
  children,
  maxWidth = 'max-w-3xl',
}: {
  title: string;
  subtitle?: string;
  icon: typeof User;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`flex max-h-[86vh] w-full ${maxWidth} flex-col overflow-hidden border border-white/15 bg-[#0e1511] shadow-2xl`}>
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#131d17] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Icon className="h-5 w-5 text-[#facc15]" />
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white leading-none">
                {title}
              </h2>
              {subtitle && <p className="text-xs text-[#aebbb0] mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup ${title}`}
            className="p-2 text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="custom-scroll flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function CharacterModal({
  selectedId,
  onSelect,
  onClose,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title="Pilih Karakter"
      subtitle="Setiap pendaki Indonesia memiliki bonus stamina, ketahanan dingin, dan kapasitas bawaan berbeda"
      icon={User}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {CHARACTERS.map((c) => {
          const active = c.id === selectedId;
          return (
            <div
              key={c.id}
              className={`flex flex-col gap-3 border p-4 transition-colors ${
                active ? 'border-[#facc15] bg-[#16241c]' : 'border-white/12 bg-[#121a15]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 bg-gradient-to-br ${c.avatarBg} font-display text-2xl font-bold text-white`}
                  style={{ borderColor: c.jacketColor }}
                >
                  {c.name.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-white leading-tight">{c.name}</h3>
                  <div className="text-xs text-[#facc15] font-semibold">{c.role} · {c.origin}</div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#cfd8d0]">{c.description}</p>
              <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                <div className="bg-black/35 p-2">
                  <div className="text-[#8e9c91]">Stamina</div>
                  <div className="font-mono font-bold text-[#facc15]">+{c.staminaBonus}%</div>
                </div>
                <div className="bg-black/35 p-2">
                  <div className="text-[#8e9c91]">Tahan Dingin</div>
                  <div className="font-mono font-bold text-sky-400">+{c.coldResist}%</div>
                </div>
                <div className="bg-black/35 p-2">
                  <div className="text-[#8e9c91]">Beban</div>
                  <div className="font-mono font-bold text-emerald-400">+{c.carryBonus}%</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelect(c.id);
                  onClose();
                }}
                className={`menu-skew-subtle mt-1 py-2 font-display text-sm font-bold uppercase tracking-wider cursor-pointer ${
                  active ? 'bg-[#e5a817] text-[#111510]' : 'bg-[#1e2f25] text-white hover:bg-[#2a4234]'
                }`}
              >
                {active ? 'Karakter Aktif' : 'Pilih Pendaki'}
              </button>
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
}

export function InventoryModal({
  items,
  stats,
  inGame,
  onUseItem,
  onClose,
}: {
  items: InventoryItem[];
  stats: HudSnapshot['stats'];
  inGame: boolean;
  onUseItem: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      title="Inventaris Pendakian"
      subtitle="Kelola perbekalan air, makanan, tenda, api unggun, P3K, dan senter"
      icon={Backpack}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
        <div className="bg-[#131d17] p-2.5">
          <div className="text-[#8e9c91]">Kesehatan</div>
          <div className="font-mono text-base font-bold text-red-400">{Math.round(stats.health)}%</div>
        </div>
        <div className="bg-[#131d17] p-2.5">
          <div className="text-[#8e9c91]">Stamina</div>
          <div className="font-mono text-base font-bold text-[#facc15]">{Math.round(stats.stamina)}%</div>
        </div>
        <div className="bg-[#131d17] p-2.5">
          <div className="text-[#8e9c91]">Hidrasi</div>
          <div className="font-mono text-base font-bold text-sky-400">{Math.round(stats.thirst)}%</div>
        </div>
        <div className="bg-[#131d17] p-2.5">
          <div className="text-[#8e9c91]">Energi / Lapar</div>
          <div className="font-mono text-base font-bold text-emerald-400">{Math.round(stats.hunger)}%</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between gap-2 border border-white/10 bg-[#121a15] p-3.5"
          >
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-white">{item.name}</h3>
                <span className="font-mono text-xs font-bold text-[#facc15] tabular-nums">
                  {item.hotkey ? `[${item.hotkey}] · ` : ''}x{item.quantity}
                </span>
              </div>
              <p className="text-xs text-[#b7c2b9] mt-0.5 leading-snug">{item.description}</p>
              <div className="text-[11px] font-semibold text-emerald-400 mt-1">{item.effectLabel}</div>
            </div>
            {inGame && (
              <button
                type="button"
                disabled={item.quantity <= 0 && item.category !== 'alat' && item.id !== 'tent' && item.id !== 'stove'}
                onClick={() => onUseItem(item.id)}
                className="menu-skew-subtle self-start bg-[#1e3126] px-4 py-1.5 text-xs font-bold uppercase text-white hover:bg-[#e5a817] hover:text-black disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                {item.id === 'tent' ? 'Dirikan Tenda' : item.id === 'stove' ? 'Nyalakan Api' : item.id === 'flashlight' ? 'Nyalakan / Matikan' : 'Gunakan'}
              </button>
            )}
          </div>
        ))}
      </div>
    </ModalFrame>
  );
}

export function WorldMapModal({
  mountain,
  hud,
  onTeleport,
  onClose,
}: {
  mountain: MountainConfig;
  hud: HudSnapshot;
  onTeleport: (wpId: WaypointDef['id']) => void;
  onClose: () => void;
}) {
  const mapR = mountain.worldRadius;
  const toSvg = (wx: number, wz: number) => ({
    x: 200 + (wx / mapR) * 165,
    y: 200 + (wz / mapR) * 165,
  });
  const path = mountain.trailPoints
    .map((p, i) => {
      const s = toSvg(p.x, p.z);
      return `${i === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
    })
    .join(' ');
  const pPos = toSvg(hud.player.x, hud.player.z);

  return (
    <ModalFrame
      title={`Peta Topografi — ${mountain.name}`}
      subtitle={`${mountain.location} · ${mountain.elevationMeters.toLocaleString('id-ID')} mdpl · Klik pos untuk berpindah cepat`}
      icon={MapIcon}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-5 items-start">
        <div className="border border-white/15 bg-[#121f17] p-2">
          <svg viewBox="0 0 400 400" className="w-full h-auto block">
            {/* Topographic elevation rings */}
            <circle cx="200" cy="200" r="175" fill="#16261c" stroke="#2c4935" strokeWidth="1.5" />
            <circle cx="200" cy="200" r="135" fill="#1c3023" stroke="#375c43" strokeWidth="1.5" />
            <circle cx="200" cy="200" r="95" fill="#233a2a" stroke="#457253" strokeWidth="1.5" />
            <circle cx="200" cy="200" r="55" fill="#2b4532" stroke="#5a8868" strokeWidth="1.5" />
            <text x="200" y="18" textAnchor="middle" fill="#b7c2b9" fontSize="12" fontWeight="bold">UTARA (N)</text>
            <text x="200" y="392" textAnchor="middle" fill="#b7c2b9" fontSize="11">SELATAN (S)</text>

            {/* Crater / Alpine Lake */}
            {mountain.lake && (
              <circle
                cx={toSvg(mountain.lake.x, mountain.lake.z).x}
                cy={toSvg(mountain.lake.x, mountain.lake.z).y}
                r={(mountain.lake.radius / mapR) * 165}
                fill={mountain.lake.color}
                stroke="#93c5fd"
                strokeWidth="1.5"
                opacity="0.88"
              />
            )}

            {/* Main hiking trail */}
            <path d={path} fill="none" stroke="#eab308" strokeWidth="4" strokeDasharray="8 5" strokeLinecap="round" />

            {/* Waypoints */}
            {mountain.waypoints.map((wp) => {
              const s = toSvg(wp.x, wp.z);
              return (
                <g key={wp.id}>
                  <circle
                    cx={s.x}
                    cy={s.y}
                    r={wp.id === 'summit' ? 8 : 6}
                    fill={wp.id === 'summit' ? '#ef4444' : wp.id === 'camp' ? '#f97316' : '#facc15'}
                    stroke="#0d1410"
                    strokeWidth="2"
                  />
                  <text
                    x={s.x + 11}
                    y={s.y + 4}
                    fill="#f8fafc"
                    fontSize="11"
                    fontWeight="bold"
                  >
                    {wp.label}
                  </text>
                </g>
              );
            })}

            {/* Current player marker */}
            <circle cx={pPos.x} cy={pPos.y} r="7" fill="#38bdf8" stroke="#ffffff" strokeWidth="2.5" />
          </svg>
        </div>

        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#facc15]">
            Pos & Perjalanan Cepat
          </div>
          {mountain.waypoints.map((wp) => (
            <button
              key={wp.id}
              type="button"
              onClick={() => {
                onTeleport(wp.id);
                onClose();
              }}
              className="flex w-full flex-col gap-0.5 border border-white/12 bg-[#131d17] p-3 text-left hover:border-[#facc15] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-bold text-white">{wp.label}</span>
                <span className="font-mono text-xs text-[#facc15] tabular-nums">{wp.distanceKm.toFixed(1)} km</span>
              </div>
              <span className="text-[11px] text-[#aebbb0] leading-snug">{wp.description}</span>
            </button>
          ))}
        </div>
      </div>
    </ModalFrame>
  );
}

export function MissionsModal({
  hud,
  mountain,
  onClose,
}: {
  hud: HudSnapshot;
  mountain: MountainConfig;
  onClose: () => void;
}) {
  const doneCount = hud.missions.filter((m) => m.completed).length;
  return (
    <ModalFrame
      title={`Misi Pendakian — ${mountain.name}`}
      subtitle={`Progres: ${doneCount}/${hud.missions.length} Misi Selesai · Level ${hud.progress.level}`}
      icon={ListChecks}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-2.5">
        {hud.missions.map((m) => (
          <div
            key={m.id}
            className={`flex items-start justify-between gap-3 border p-3.5 ${
              m.completed ? 'border-emerald-700/60 bg-emerald-950/25' : 'border-white/12 bg-[#121a15]'
            }`}
          >
            <div className="flex items-start gap-3">
              {m.completed ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-5 w-5 text-[#facc15] shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className={`font-display text-lg font-bold leading-tight ${m.completed ? 'text-emerald-200' : 'text-white'}`}>
                  {m.title}
                </h3>
                <p className="text-xs text-[#b5c0b7] mt-0.5">{m.description}</p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#facc15] tabular-nums shrink-0">
              +{m.xpReward} XP
            </span>
          </div>
        ))}
      </div>
    </ModalFrame>
  );
}

function AchievementIcon({ icon }: { icon: string }) {
  switch (icon) {
    case 'mountain': return <Mountain className="h-5 w-5 text-[#facc15]" />;
    case 'tent': return <Tent className="h-5 w-5 text-orange-400" />;
    case 'camera': return <Camera className="h-5 w-5 text-sky-400" />;
    case 'flame': return <Flame className="h-5 w-5 text-amber-400" />;
    case 'sun': return <Sun className="h-5 w-5 text-yellow-300" />;
    case 'compass': return <Compass className="h-5 w-5 text-emerald-400" />;
    case 'cloud': return <Cloud className="h-5 w-5 text-slate-300" />;
    default: return <Award className="h-5 w-5 text-[#facc15]" />;
  }
}

export function AchievementsModal({
  progress,
  onClose,
}: {
  progress: PlayerProgress;
  onClose: () => void;
}) {
  const xpMax = xpNeededForLevel(progress.level);
  return (
    <ModalFrame
      title="Achievements & Progres"
      subtitle={`Level ${progress.level} · ${progress.xp}/${xpMax} XP · ${progress.summitedMountains.length}/10 Gunung Ditaklukkan`}
      icon={Trophy}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs tabular-nums">
        <div className="bg-[#131d17] p-3">
          <div className="text-[#8e9c91]">Level</div>
          <div className="font-mono text-xl font-bold text-[#facc15]">{progress.level}</div>
        </div>
        <div className="bg-[#131d17] p-3">
          <div className="text-[#8e9c91]">Puncak</div>
          <div className="font-mono text-xl font-bold text-white">{progress.summitedMountains.length}/10</div>
        </div>
        <div className="bg-[#131d17] p-3">
          <div className="text-[#8e9c91]">Malam Bertahan</div>
          <div className="font-mono text-xl font-bold text-sky-400">{progress.nightsSurvived}</div>
        </div>
        <div className="bg-[#131d17] p-3">
          <div className="text-[#8e9c91]">Foto Puncak</div>
          <div className="font-mono text-xl font-bold text-emerald-400">{progress.photosTaken}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ACHIEVEMENTS.map((a) => {
          const unlocked = progress.unlockedAchievements.includes(a.id);
          return (
            <div
              key={a.id}
              className={`flex items-start gap-3 border p-3.5 ${
                unlocked ? 'border-[#facc15]/65 bg-[#1b271c]' : 'border-white/10 bg-[#111914] opacity-65'
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-black/40">
                <AchievementIcon icon={a.icon} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white leading-tight">{a.title}</h3>
                  <span className="font-mono text-[11px] font-bold text-[#facc15]">+{a.xpReward} XP</span>
                </div>
                <p className="text-xs text-[#b5c0b7] mt-0.5">{a.description}</p>
                <div className={`text-[11px] font-semibold mt-1 ${unlocked ? 'text-emerald-400' : 'text-white/45'}`}>
                  {unlocked ? 'Terbuka' : 'Belum Tercapai'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
}

export function SettingsModal({
  settings,
  timeOfDay,
  onChange,
  onSetTime,
  onClose,
}: {
  settings: GameSettings;
  timeOfDay: number;
  onChange: (next: GameSettings) => void;
  onSetTime: (hour: number) => void;
  onClose: () => void;
}) {
  const weathers: (WeatherType | 'auto')[] = ['auto', 'cerah', 'mendung', 'kabut', 'hujan', 'angin', 'badai'];
  const qualities: GraphicsQuality[] = ['rendah', 'sedang', 'tinggi', 'ultra'];

  return (
    <ModalFrame
      title="Pengaturan Game"
      subtitle="Sesuaikan kualitas grafis, kamera, cuaca, waktu, dan kontrol audio"
      icon={Settings}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5 text-sm">
        {/* Graphics Quality */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#facc15] mb-2">
            Kualitas Grafis
          </label>
          <div className="grid grid-cols-4 gap-2">
            {qualities.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChange({ ...settings, graphicsQuality: q })}
                className={`py-2 text-xs font-bold uppercase cursor-pointer ${
                  settings.graphicsQuality === q
                    ? 'bg-[#e5a817] text-[#111510]'
                    : 'bg-[#17231c] text-white hover:bg-[#223329]'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Camera Mode */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#facc15] mb-2">
            Mode Kamera [C]
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...settings, cameraMode: 'third' })}
              className={`py-2 text-xs font-bold uppercase cursor-pointer ${
                settings.cameraMode === 'third' ? 'bg-[#e5a817] text-[#111510]' : 'bg-[#17231c] text-white'
              }`}
            >
              Third Person
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...settings, cameraMode: 'first' })}
              className={`py-2 text-xs font-bold uppercase cursor-pointer ${
                settings.cameraMode === 'first' ? 'bg-[#e5a817] text-[#111510]' : 'bg-[#17231c] text-white'
              }`}
            >
              First Person
            </button>
          </div>
        </div>

        {/* Time of Day */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#facc15]">
              <Sun className="h-3.5 w-3.5" /> Siklus Waktu
            </label>
            <span className="font-mono text-xs text-white tabular-nums">{formatClock(timeOfDay)}</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-2">
            {[
              { label: 'Sunrise', h: 5.6 },
              { label: 'Pagi', h: 8.5 },
              { label: 'Siang', h: 12.2 },
              { label: 'Sore', h: 15.8 },
              { label: 'Sunset', h: 17.6 },
              { label: 'Malam', h: 22.0 },
            ].map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => onSetTime(t.h)}
                className="bg-[#17231c] py-1.5 text-[11px] font-semibold text-white hover:bg-[#e5a817] hover:text-black cursor-pointer"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Weather */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#facc15] mb-2">
            <CloudRain className="h-3.5 w-3.5" /> Cuaca Pegunungan
          </label>
          <div className="flex flex-wrap gap-1.5">
            {weathers.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChange({ ...settings, weatherOverride: w })}
                className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  settings.weatherOverride === w
                    ? 'bg-[#e5a817] text-[#111510]'
                    : 'bg-[#17231c] text-white hover:bg-[#23352a]'
                }`}
              >
                {w === 'auto' ? 'Otomatis' : WEATHER_LABELS[w]}
              </button>
            ))}
          </div>
        </div>

        {/* Audio Volume */}
        <div className="flex items-center gap-3 bg-[#131d17] p-3">
          <button
            type="button"
            onClick={() => onChange({ ...settings, muted: !settings.muted })}
            aria-label={settings.muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="p-2 bg-black/35 text-[#facc15] hover:bg-black/55 cursor-pointer"
          >
            {settings.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <div className="flex-1">
            <div className="flex justify-between text-xs mb-1">
              <span>Volume Suara Alam</span>
              <span className="font-mono tabular-nums">{settings.muted ? 'Mati' : `${Math.round(settings.audioVolume * 100)}%`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.audioVolume}
              onChange={(e) => onChange({ ...settings, audioVolume: Number(e.target.value), muted: false })}
              className="w-full accent-[#eab308]"
            />
          </div>
        </div>

        {/* Mobile Joystick toggle */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#facc15] mb-2">
            Joystick Virtual (Mobile)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {([['auto', 'Otomatis'], ['always', 'Selalu Tampil'], ['never', 'Sembunyikan']] as const).map(([val, lab]) => (
              <button
                key={val}
                type="button"
                onClick={() => onChange({ ...settings, showMobileControls: val })}
                className={`py-2 text-xs font-semibold cursor-pointer ${
                  settings.showMobileControls === val ? 'bg-[#e5a817] text-[#111510]' : 'bg-[#17231c] text-white'
                }`}
              >
                {lab}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

export function PauseModal({
  mountain,
  hud,
  onResume,
  onRestart,
  onOpenMountains,
  onOpenSettings,
  onBackToMenu,
}: {
  mountain: MountainConfig;
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenMountains: () => void;
  onOpenSettings: () => void;
  onBackToMenu: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4" role="dialog" aria-modal="true" aria-label="Menu Jeda">
      <div className="w-full max-w-md border border-white/15 bg-[#0e1511] p-6 shadow-2xl">
        <div className="text-xs font-semibold uppercase tracking-widest text-[#facc15]">Jeda Permainan</div>
        <h2 className="font-display text-3xl font-bold text-white mt-0.5">{mountain.name}</h2>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
          <div className="bg-[#131d17] p-2">
            <div className="text-[#8e9c91]">Ketinggian</div>
            <div className="font-mono font-bold text-white">{hud.stats.altitudeMeters}m</div>
          </div>
          <div className="bg-[#131d17] p-2">
            <div className="text-[#8e9c91]">Waktu</div>
            <div className="font-mono font-bold text-white">{formatClock(hud.timeOfDay)}</div>
          </div>
          <div className="bg-[#131d17] p-2">
            <div className="text-[#8e9c91]">Jarak</div>
            <div className="font-mono font-bold text-[#facc15]">{hud.distanceHikedKm.toFixed(2)} km</div>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="menu-skew flex items-center justify-center gap-2 bg-[#e5a817] py-2.5 font-display text-lg font-bold uppercase text-[#111510] hover:bg-[#facc15] cursor-pointer"
          >
            <Play className="h-4 w-4" /> Lanjutkan Pendakian
          </button>
          <button
            type="button"
            onClick={onOpenMountains}
            className="menu-skew-subtle flex items-center justify-center gap-2 bg-[#1a271f] py-2.5 font-display text-base font-bold uppercase text-white hover:bg-[#24382c] cursor-pointer"
          >
            <Mountain className="h-4 w-4" /> Ganti Gunung
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="menu-skew-subtle flex items-center justify-center gap-2 bg-[#1a271f] py-2.5 font-display text-base font-bold uppercase text-white hover:bg-[#24382c] cursor-pointer"
          >
            <Settings className="h-4 w-4" /> Pengaturan
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="menu-skew-subtle flex items-center justify-center gap-2 bg-[#1a271f] py-2.5 font-display text-base font-bold uppercase text-white hover:bg-[#24382c] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" /> Ulangi Pendakian
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="menu-skew-subtle flex items-center justify-center gap-2 bg-[#131915] py-2.5 font-display text-base font-bold uppercase text-[#cbd5ce] hover:bg-[#1f2922] cursor-pointer"
          >
            <Home className="h-4 w-4" /> Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}

export function EndingModal({
  reason,
  message,
  mountain,
  hud,
  onPlayAgain,
  onSelectAnother,
  onBackToMenu,
}: {
  reason: 'victory' | 'defeat';
  message: string;
  mountain: MountainConfig;
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onSelectAnother: () => void;
  onBackToMenu: () => void;
}) {
  const isWin = reason === 'victory';
  const doneMissions = hud.missions.filter((m) => m.completed).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-4" role="dialog" aria-modal="true" aria-label={isWin ? 'Pendakian Selesai' : 'Pendakian Gagal'}>
      <div className={`w-full max-w-md border p-6 shadow-2xl ${isWin ? 'border-[#facc15] bg-[#101c14]' : 'border-red-500/60 bg-[#1a1111]'}`}>
        <div className={`text-xs font-semibold uppercase tracking-widest ${isWin ? 'text-[#facc15]' : 'text-red-400'}`}>
          {isWin ? 'Puncak Tercapai' : 'Pendakian Terhenti'}
        </div>
        <h2 className="font-display text-4xl font-bold text-white mt-1">{mountain.name}</h2>
        <p className="text-sm text-[#d4dcd5] mt-2 leading-relaxed">{message}</p>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
          <div className="bg-black/40 p-2.5">
            <div className="text-[#9aa89d]">Waktu</div>
            <div className="font-mono text-base font-bold text-white">
              {Math.floor(hud.elapsedSec / 60)}m {Math.floor(hud.elapsedSec % 60)}d
            </div>
          </div>
          <div className="bg-black/40 p-2.5">
            <div className="text-[#9aa89d]">Misi</div>
            <div className="font-mono text-base font-bold text-[#facc15]">
              {doneMissions}/{hud.missions.length}
            </div>
          </div>
          <div className="bg-black/40 p-2.5">
            <div className="text-[#9aa89d]">Level</div>
            <div className="font-mono text-base font-bold text-emerald-400">
              Lv. {hud.progress.level}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={isWin ? onSelectAnother : onPlayAgain}
            className="menu-skew bg-[#e5a817] py-2.5 font-display text-lg font-bold uppercase text-[#111510] hover:bg-[#facc15] cursor-pointer"
          >
            {isWin ? 'Daki Gunung Lainnya' : 'Coba Lagi'}
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="menu-skew-subtle bg-[#1b2820] py-2.5 font-display text-base font-bold uppercase text-white hover:bg-[#273a2f] cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}
