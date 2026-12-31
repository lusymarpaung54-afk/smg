import { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Camera,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  Droplets,
  Flashlight,
  Footprints,
  Heart,
  Map as MapIcon,
  Mountain,
  Pause,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  Tent,
  Thermometer,
  Utensils,
  Wind,
  Zap,
  Cross,
  Flame,
  Flag,
  ListChecks,
} from 'lucide-react';
import { formatClock, WEATHER_LABELS, xpNeededForLevel } from '../game/survival';
import type {
  CharacterProfile,
  GameSettings,
  HudSnapshot,
  InventoryItem,
  MountainConfig,
  WeatherType,
} from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  mountain: MountainConfig;
  character: CharacterProfile;
  inventory: InventoryItem[];
  settings: GameSettings;
  onUseItem: (id: string) => void;
  onOpenModal: (m: 'inventory' | 'map' | 'missions' | 'settings' | 'mountains') => void;
  onToggleCamera: () => void;
  onTogglePause: () => void;
  onInteract: () => void;
  onJump: () => void;
  onVirtualMove: (x: number, y: number, sprint: boolean) => void;
}

function WeatherIcon({ weather, phase }: { weather: WeatherType; phase: HudSnapshot['timePhase'] }) {
  if (weather === 'badai') return <CloudLightning className="h-5 w-5 text-amber-300" />;
  if (weather === 'hujan') return <CloudRain className="h-5 w-5 text-sky-300" />;
  if (weather === 'kabut') return <CloudFog className="h-5 w-5 text-slate-300" />;
  if (weather === 'angin') return <Wind className="h-5 w-5 text-teal-300" />;
  if (weather === 'mendung') return <Cloud className="h-5 w-5 text-slate-300" />;
  if (phase === 'malam') return <Moon className="h-5 w-5 text-indigo-200" />;
  if (phase === 'sunrise') return <Sunrise className="h-5 w-5 text-amber-300" />;
  if (phase === 'sunset') return <Sunset className="h-5 w-5 text-orange-300" />;
  return <Sun className="h-5 w-5 text-[#facc15]" />;
}

function HotbarIcon({ id }: { id: string }) {
  switch (id) {
    case 'pole':
      return <Footprints className="h-5 w-5 text-amber-200" />;
    case 'medkit':
      return <Cross className="h-5 w-5 text-red-400" />;
    case 'water':
      return <Droplets className="h-5 w-5 text-sky-400" />;
    case 'noodle':
      return <Utensils className="h-5 w-5 text-amber-400" />;
    case 'tent':
      return <Tent className="h-5 w-5 text-orange-400" />;
    case 'flashlight':
      return <Flashlight className="h-5 w-5 text-yellow-200" />;
    default:
      return <Flame className="h-5 w-5 text-orange-400" />;
  }
}

export function GameHUD({
  hud,
  mountain,
  character,
  inventory,
  settings,
  onUseItem,
  onOpenModal,
  onToggleCamera,
  onTogglePause,
  onInteract,
  onJump,
  onVirtualMove,
}: GameHUDProps) {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [sprintHeld, setSprintHeld] = useState(false);
  const joyRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyActiveRef = useRef(false);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  const showMobile =
    settings.showMobileControls === 'always' ||
    (settings.showMobileControls === 'auto' && isTouchDevice);

  const xpMax = xpNeededForLevel(hud.progress.level);
  const xpPct = Math.min(100, (hud.progress.xp / xpMax) * 100);

  // Convert waypoint bearing relative to camera facing for horizontal compass ribbon
  const playerHeadingDeg = ((-hud.player.yaw * 180) / Math.PI + 360) % 360;
  let relBearing = hud.nextWaypointBearingDeg - playerHeadingDeg;
  while (relBearing > 180) relBearing -= 360;
  while (relBearing < -180) relBearing += 360;
  const pinPct = Math.max(8, Math.min(92, 50 + (relBearing / 90) * 42));

  // Minimap coordinate mapping
  const mapR = mountain.worldRadius;
  const toMini = (wx: number, wz: number) => ({
    x: 50 + (wx / mapR) * 42,
    y: 50 + (wz / mapR) * 42,
  });
  const pMini = toMini(hud.player.x, hud.player.z);
  const trailPath = mountain.trailPoints
    .map((pt, i) => {
      const p = toMini(pt.x, pt.z);
      return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');

  const hotbarItems = inventory.filter((i) => typeof i.hotkey === 'number').sort((a, b) => (a.hotkey ?? 9) - (b.hotkey ?? 9));

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onVirtualMove(dx / maxR, -dy / maxR, sprintHeld);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Camera photo flash overlay */}
      {hud.photoFlash && <div className="fixed inset-0 z-40 bg-white/85 pointer-events-none" />}

      {/* Low temperature or critical health vignette */}
      {(hud.stats.health < 35 || hud.stats.temperatureC < 5) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow:
              hud.stats.health < 35
                ? 'inset 0 0 110px rgba(220,38,38,0.5)'
                : 'inset 0 0 100px rgba(56,189,248,0.35)',
          }}
        />
      )}

      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Avatar, Level, Survival Bars & Active Mission */}
        <div className="flex flex-col gap-2.5 max-w-[260px]">
          <div className="flex items-start gap-2.5 bg-[#0c1410]/82 p-2.5 border border-white/12">
            {/* Character badge avatar */}
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#facc15] bg-gradient-to-br ${character.avatarBg} font-display text-xl font-bold text-white`}
              title={`${character.name} · ${character.role}`}
            >
              {character.name.slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-base font-bold text-white leading-none">
                  Lv. {hud.progress.level}
                </span>
                <span className="font-mono text-[10px] text-[#facc15] tabular-nums">
                  {hud.progress.xp}/{xpMax} XP
                </span>
              </div>
              <div className="h-1.5 w-full bg-black/60 overflow-hidden">
                <div className="h-full bg-[#4ade80]" style={{ width: `${xpPct}%` }} />
              </div>

              {/* Health bar */}
              <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums">
                <Heart className="h-3 w-3 text-red-400 shrink-0" />
                <div className="relative h-2.5 flex-1 bg-black/60 overflow-hidden">
                  <div className="h-full bg-red-600" style={{ width: `${hud.stats.health}%` }} />
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white text-shadow-hud">
                    {Math.round(hud.stats.health)} / {hud.stats.maxHealth}
                  </span>
                </div>
              </div>

              {/* Thirst bar */}
              <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums">
                <Droplets className="h-3 w-3 text-sky-400 shrink-0" />
                <div className="relative h-2.5 flex-1 bg-black/60 overflow-hidden">
                  <div className="h-full bg-sky-500" style={{ width: `${hud.stats.thirst}%` }} />
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white text-shadow-hud">
                    {Math.round(hud.stats.thirst)} / 100
                  </span>
                </div>
              </div>

              {/* Stamina bar */}
              <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums">
                <Zap className="h-3 w-3 text-[#facc15] shrink-0" />
                <div className="relative h-2.5 flex-1 bg-black/60 overflow-hidden">
                  <div className="h-full bg-[#eab308]" style={{ width: `${hud.stats.stamina}%` }} />
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white text-shadow-hud">
                    {Math.round(hud.stats.stamina)} / 100
                  </span>
                </div>
              </div>

              {/* Compact secondary readouts: Hunger, Oxygen, Altitude */}
              <div className="flex items-center justify-between gap-1.5 pt-0.5 text-[10px] text-[#cfd8d0] tabular-nums whitespace-nowrap">
                <span className="inline-flex items-center gap-0.5">
                  <Utensils className="h-2.5 w-2.5 text-amber-400 shrink-0" />
                  {Math.round(hud.stats.hunger)}%
                </span>
                <span>O₂ {hud.stats.oxygen}%</span>
                <span className="font-mono text-[#facc15]">{hud.stats.altitudeMeters}m</span>
              </div>
            </div>
          </div>

          {/* Active Mission Box */}
          {hud.activeMission && (
            <button
              type="button"
              onClick={() => onOpenModal('missions')}
              className="pointer-events-auto flex flex-col gap-0.5 bg-[#0c1410]/80 px-3 py-2 text-left border border-white/10 hover:border-[#facc15]/60 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#facc15]">
                <Flag className="h-3.5 w-3.5" />
                Misi Utama
              </div>
              <div className="text-xs font-semibold text-white leading-snug">
                {hud.activeMission.title}
              </div>
              {hud.nextWaypoint && (
                <div className="font-mono text-[11px] text-[#cbd5ce] tabular-nums">
                  {(hud.nextWaypointDistanceM / 1000).toFixed(2)} km · {hud.nextWaypoint.label}
                </div>
              )}
            </button>
          )}
        </div>

        {/* Top-Center: Horizontal Compass Ribbon */}
        <div className="hidden md:flex flex-col items-center gap-1 pt-1">
          <div className="relative h-7 w-72 sm:w-96 overflow-hidden bg-[#0c1410]/78 border border-white/12">
            <div className="flex h-full items-center justify-between px-4 font-display text-sm font-bold tracking-widest text-white/80">
              <span>W</span>
              <span>NW</span>
              <span className="text-white">N</span>
              <span>NE</span>
              <span>E</span>
            </div>
            {/* Live golden diamond waypoint indicator */}
            <div
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rotate-45 bg-[#facc15] border border-black"
              style={{ left: `${pinPct}%` }}
            />
          </div>
          {hud.nextWaypoint && (
            <div className="font-mono text-xs font-bold text-white tabular-nums text-shadow-hud flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-[#facc15]" />
              <span>{(hud.nextWaypointDistanceM / 1000).toFixed(2)} km</span>
            </div>
          )}
        </div>

        {/* Top-Right: Minimap + Weather/Time/Temp + Pause */}
        <div className="flex flex-col items-end gap-2">
          <div className="w-44 sm:w-48 overflow-hidden bg-[#0c1410]/86 border border-white/12">
            <div className="flex items-center justify-between gap-2 bg-[#142019] px-2.5 py-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Mountain className="h-3.5 w-3.5 text-[#facc15] shrink-0" />
                <span className="font-display text-sm font-bold text-white truncate">
                  {mountain.name}
                </span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                aria-label="Jeda Permainan"
                className="pointer-events-auto shrink-0 rounded-sm bg-white/10 p-1 text-white/90 hover:bg-white/20 hover:text-[#facc15] cursor-pointer"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            </div>
            {/* Live SVG Topographic Minimap */}
            <button
              type="button"
              onClick={() => onOpenModal('map')}
              className="pointer-events-auto relative block h-24 w-full bg-[#1a291f] cursor-pointer"
              aria-label="Buka Peta Dunia"
            >
              <svg viewBox="0 0 100 100" className="h-full w-full">
                {/* Contour rings */}
                <circle cx="50" cy="50" r="42" fill="none" stroke="#36533e" strokeWidth="1" />
                <circle cx="50" cy="50" r="28" fill="none" stroke="#45694e" strokeWidth="1" />
                <circle cx="50" cy="50" r="14" fill="#2c4432" stroke="#5c8262" strokeWidth="1" />
                {/* Crater lake */}
                {mountain.lake && (
                  <circle
                    cx={toMini(mountain.lake.x, mountain.lake.z).x}
                    cy={toMini(mountain.lake.x, mountain.lake.z).y}
                    r={(mountain.lake.radius / mapR) * 42}
                    fill={mountain.lake.color}
                    opacity="0.85"
                  />
                )}
                {/* Trail polyline */}
                <path d={trailPath} fill="none" stroke="#e5a817" strokeWidth="1.8" strokeDasharray="3 2" />
                {/* Waypoints */}
                {mountain.waypoints.map((wp) => {
                  const pt = toMini(wp.x, wp.z);
                  return (
                    <circle
                      key={wp.id}
                      cx={pt.x}
                      cy={pt.y}
                      r={wp.id === 'summit' ? 3.2 : 2.1}
                      fill={wp.id === 'summit' ? '#ef4444' : wp.id === 'camp' ? '#fb923c' : '#facc15'}
                    />
                  );
                })}
                {/* Player directional chevron */}
                <g transform={`translate(${pMini.x}, ${pMini.y}) rotate(${playerHeadingDeg})`}>
                  <polygon points="0,-5 4,4 0,2 -4,4" fill="#facc15" stroke="#000" strokeWidth="0.7" />
                </g>
              </svg>
            </button>
          </div>

          {/* Clock, Weather & Temp Strip */}
          <div className="flex items-center gap-2.5 bg-[#0c1410]/85 px-3 py-1.5 border border-white/12 text-xs">
            <WeatherIcon weather={hud.weather} phase={hud.timePhase} />
            <div className="leading-tight">
              <div className="font-mono text-sm font-bold text-white tabular-nums">
                {formatClock(hud.timeOfDay)}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#cfd8d0]">
                <span>{WEATHER_LABELS[hud.weather]}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 tabular-nums font-semibold">
                  <Thermometer className="h-3 w-3 text-[#facc15]" />
                  {Math.round(hud.stats.temperatureC)}°C
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT EDGE QUICK ACTION BUTTONS */}
      <div className="pointer-events-auto fixed right-3 sm:right-4 top-1/2 -translate-y-1/2 hidden sm:flex flex-col gap-2.5">
        {[
          { icon: Backpack, label: 'Inventaris', key: 'I', action: () => onOpenModal('inventory') },
          { icon: MapIcon, label: 'Peta', key: 'M', action: () => onOpenModal('map') },
          { icon: Camera, label: hud.cameraMode === 'first' ? 'Orang 1' : 'Kamera', key: 'C', action: onToggleCamera },
          { icon: ListChecks, label: 'Misi', key: 'L', action: () => onOpenModal('missions') },
        ].map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                btn.action();
              }}
              className="relative flex h-14 w-14 flex-col items-center justify-center rounded-full bg-[#131d17]/88 border border-white/20 text-white hover:border-[#facc15] hover:bg-[#1e2e24] transition-colors cursor-pointer"
              aria-label={`${btn.label} (${btn.key})`}
            >
              <Icon className="h-4 w-4" />
              <span className="text-[8.5px] font-semibold mt-0.5 leading-none whitespace-nowrap">{btn.label === 'Inventaris' ? 'Tas' : btn.label}</span>
              <span className="absolute -bottom-0.5 -right-0.5 bg-[#0a0f0c] border border-white/25 px-1 text-[9px] font-mono text-[#facc15]">
                {btn.key}
              </span>
            </button>
          );
        })}
      </div>

      {/* CENTER CONTEXTUAL TOAST & INTERACT PROMPT */}
      <div className="pointer-events-none flex flex-col items-center gap-2 mb-2">
        {hud.toastMessage && (
          <div className="bg-[#0c1410]/92 border border-[#facc15]/50 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white">
            {hud.toastMessage}
          </div>
        )}
        {hud.interactHint && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto flex items-center gap-2 bg-[#142019]/94 border border-[#facc15] px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-[#1e3126] cursor-pointer"
          >
            <span className="flex h-6 w-6 items-center justify-center bg-[#facc15] font-mono text-xs font-extrabold text-black">
              {hud.interactHint.key}
            </span>
            <span>{hud.interactHint.label}</span>
          </button>
        )}
      </div>

      {/* BOTTOM ROW: Responsive stacking on narrow mobile screens so nothing clips */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
        {/* Mobile Controls Row (Joystick left, Action Buttons right) on narrow viewports */}
        <div className="flex items-end justify-between sm:contents">
          {/* Mobile Virtual Joystick */}
          <div className={`sm:w-32 ${showMobile ? 'pointer-events-auto' : 'opacity-0 pointer-events-none hidden sm:block'}`}>
            <div
              ref={joyRef}
              onPointerDown={(e) => {
                joyActiveRef.current = true;
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyActiveRef.current) updateJoystick(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                joyActiveRef.current = false;
                setJoyKnob({ x: 0, y: 0 });
                onVirtualMove(0, 0, sprintHeld);
              }}
              className="relative h-22 w-22 sm:h-28 sm:w-28 rounded-full border-2 border-white/30 bg-[#0d1510]/65 touch-none"
              aria-label="Joystick Gerak"
            >
              <div
                className="absolute left-1/2 top-1/2 h-10 w-10 sm:h-11 sm:w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/50 bg-[#e5a817]/80"
                style={{ transform: `translate(calc(-50% + ${joyKnob.x}px), calc(-50% + ${joyKnob.y}px))` }}
              />
            </div>
          </div>

          {/* Bottom-Right: Circular Action Buttons (Shift / Space / E) */}
          <div className="pointer-events-auto ml-auto flex items-end gap-2 sm:order-3 sm:ml-0">
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={() => {
                setSprintHeld(true);
                onVirtualMove(0, 0, true);
              }}
              onPointerUp={() => {
                setSprintHeld(false);
                onVirtualMove(0, 0, false);
              }}
              onClick={(e) => e.currentTarget.blur()}
              className={`flex h-11 w-11 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full border text-white cursor-pointer ${
                sprintHeld ? 'border-[#facc15] bg-[#e5a817]/40' : 'border-white/30 bg-[#0d1510]/80'
              }`}
              aria-label="Berlari (Shift)"
            >
              <Zap className="h-4 w-4" />
              <span className="text-[9px] font-bold">Shift</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onJump();
              }}
              className="flex h-11 w-11 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full border border-white/30 bg-[#0d1510]/80 text-white hover:border-[#facc15] cursor-pointer"
              aria-label="Lompat (Space)"
            >
              <Mountain className="h-4 w-4" />
              <span className="text-[9px] font-bold">Space</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onInteract();
              }}
              className="flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 border-[#facc15] bg-[#1b291f]/90 text-white hover:bg-[#e5a817] hover:text-black cursor-pointer"
              aria-label="Interaksi (E)"
            >
              <Tent className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              <span className="text-[10px] font-extrabold">E</span>
            </button>
          </div>
        </div>

        {/* Bottom-Center: Hotbar Slots 1-6 */}
        <div className="pointer-events-auto mx-auto flex flex-col items-center gap-1.5 sm:order-2">
          <div className="flex items-center gap-1 sm:gap-1.5 bg-[#0a110d]/86 p-1 sm:p-1.5 border border-white/15">
            {hotbarItems.map((item) => {
              const activeLight = item.id === 'flashlight' && hud.camp.flashlightOn;
              const empty = item.quantity <= 0 && item.category !== 'alat' && item.id !== 'tent';
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onUseItem(item.id);
                  }}
                  title={`${item.name} — ${item.effectLabel}`}
                  className={`relative flex h-10 w-10 sm:h-13 sm:w-13 flex-col items-center justify-center border transition-colors cursor-pointer ${
                    activeLight
                      ? 'border-[#facc15] bg-[#2a3319]'
                      : empty
                      ? 'border-white/10 bg-black/50 opacity-45'
                      : 'border-white/20 bg-[#18231c] hover:border-[#facc15]'
                  }`}
                >
                  <span className="absolute left-1 top-0.5 font-mono text-[8px] sm:text-[9px] text-white/65">
                    {item.hotkey}
                  </span>
                  <HotbarIcon id={item.id} />
                  {item.category !== 'alat' && item.id !== 'tent' && (
                    <span className="absolute bottom-0.5 right-1 font-mono text-[9px] sm:text-[10px] font-bold text-[#facc15] tabular-nums">
                      {item.quantity}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="hidden lg:block text-[11px] text-white/75 text-shadow-hud">
            WASD Gerak · Shift Lari · Space Lompat · E Interaksi · C Kamera · F Senter · P Foto · I Inventaris · M Peta
          </div>
        </div>
      </div>
    </div>
  );
}
