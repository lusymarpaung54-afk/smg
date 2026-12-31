import { Play, Mountain, Backpack, User, Settings, Trophy, LogOut } from 'lucide-react';
import { COLLAGE_IMAGE_URL } from '../game/data';
import type { MountainConfig, PlayerProgress } from '../game/types';

interface MainMenuProps {
  selectedMountain: MountainConfig;
  progress: PlayerProgress;
  onPlay: () => void;
  onOpenMountains: () => void;
  onOpenInventory: () => void;
  onOpenCharacter: () => void;
  onOpenSettings: () => void;
  onOpenAchievements: () => void;
  onResetNotice: () => void;
}

export function MainMenu({
  selectedMountain,
  progress,
  onPlay,
  onOpenMountains,
  onOpenInventory,
  onOpenCharacter,
  onOpenSettings,
  onOpenAchievements,
  onResetNotice,
}: MainMenuProps) {
  const menuItems = [
    { label: 'PLAY GAME', icon: Play, primary: true, action: onPlay, start: true },
    { label: 'PILIH GUNUNG', icon: Mountain, primary: false, action: onOpenMountains },
    { label: 'INVENTORY', icon: Backpack, primary: false, action: onOpenInventory },
    { label: 'CHARACTER', icon: User, primary: false, action: onOpenCharacter },
    { label: 'SETTING', icon: Settings, primary: false, action: onOpenSettings },
    { label: 'ACHIEVEMENTS', icon: Trophy, primary: false, action: onOpenAchievements },
    { label: 'EXIT', icon: LogOut, primary: false, action: onResetNotice },
  ];

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden pointer-events-none">
      {/* Subtle directional gradient scrim over live 3D mountain world for crisp typography */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(92deg, rgba(6,12,8,0.78) 0%, rgba(8,15,11,0.42) 38%, rgba(8,15,11,0.04) 72%, rgba(6,12,8,0.28) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
        style={{
          background: 'linear-gradient(to top, rgba(5,9,7,0.82) 0%, rgba(5,9,7,0) 100%)',
        }}
      />

      {/* Top Bar: Mountain & Level Badge (right) */}
      <div className="pointer-events-auto relative z-10 flex items-start justify-end px-5 pt-4 sm:px-7 sm:pt-5">
        <button
          type="button"
          onClick={onOpenMountains}
          className="menu-skew-subtle flex items-center gap-3 bg-[#111915]/88 px-5 py-2 text-left transition-colors hover:bg-[#19261f] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#facc15]"
        >
          <Mountain className="h-5 w-5 text-[#f4f5f0] shrink-0" />
          <div className="leading-tight">
            <div className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap">
              {selectedMountain.name}
            </div>
            <div className="text-xs font-semibold text-[#facc15] tabular-nums">
              Level {progress.level} · {progress.summitedMountains.length}/10 Puncak
            </div>
          </div>
        </button>
      </div>

      {/* Main Left Column: Crest Emblem + Skewed Menu Buttons */}
      <div className="relative z-10 flex flex-1 min-h-0 flex-col justify-center px-6 sm:px-12 py-2 max-w-xl">
        {/* Custom SVG Mountain Crest + Metallic Title Lockup */}
        <div className="mb-3 sm:mb-4">
          <div className="flex items-end gap-2 mb-0.5">
            <svg
              viewBox="0 0 280 76"
              className="w-44 sm:w-52 h-auto drop-shadow-[0_6px_14px_rgba(0,0,0,0.8)]"
              aria-hidden="true"
            >
              {/* Jagged mountain peak silhouette */}
              <path
                d="M10 68 L62 18 L86 38 L118 8 L156 42 L182 22 L226 68 Z"
                fill="#111613"
                stroke="#f5f5f0"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Snow/ridge sunlit facets */}
              <path d="M118 8 L102 36 L118 32 L134 38 Z" fill="#f5f5f0" />
              <path d="M62 18 L51 37 L64 34 L73 41 Z" fill="#d8dde0" />
              <path d="M182 22 L171 41 L184 37 L193 43 Z" fill="#d8dde0" />
              {/* Indonesian Merah Putih flag */}
              <line x1="208" y1="54" x2="208" y2="10" stroke="#f4f5f0" strokeWidth="2.5" />
              <rect x="209" y="12" width="32" height="10" fill="#dc2626" />
              <rect x="209" y="22" width="32" height="10" fill="#f8fafc" />
            </svg>
          </div>
          <h1
            className="font-display font-extrabold uppercase tracking-tight leading-[0.88] text-shadow-hero"
            style={{ fontSize: 'clamp(2.1rem, 4vw, 3.6rem)' }}
          >
            <span className="block text-lg sm:text-xl tracking-[0.18em] text-[#f4f5f0] mb-0.5">
              INDONESIA
            </span>
            <span className="block text-[#f2f3ee]">MOUNTAIN</span>
            <span className="block text-[#f2f3ee]">
              ADVENTURE <span className="text-[#facc15]">3D</span>
            </span>
          </h1>
          <p className="mt-1.5 text-sm font-medium italic text-[#e5e9e2] text-shadow-hero">
            Jelajahi Negeri, Taklukkan Puncaknya!
          </p>
        </div>

        {/* Stacked Skewed Menu Buttons */}
        <nav className="pointer-events-auto flex flex-col gap-1.5 w-60 sm:w-68" aria-label="Menu Utama">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                data-start={item.start ? 'true' : undefined}
                onClick={item.action}
                className={`menu-skew flex items-center gap-3 px-5 py-2 sm:py-2.5 text-left font-display text-base sm:text-lg font-bold tracking-wider uppercase transition-transform duration-150 hover:translate-x-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap ${
                  item.primary
                    ? 'bg-[#e5a817] text-[#111510] hover:bg-[#facc15] shadow-[0_6px_18px_rgba(234,179,8,0.35)]'
                    : 'bg-[#141a16]/90 text-[#f4f5f0] hover:bg-[#1f3325]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Row: Selected Mountain Preview Card + Tagline */}
      <div className="pointer-events-auto relative z-10 flex flex-wrap items-end justify-between gap-4 px-6 sm:px-10 pb-4 sm:pb-5">
        <button
          type="button"
          onClick={onOpenMountains}
          className="flex items-center gap-3 bg-[#0e1511]/90 p-2 pr-4 max-w-md text-left hover:bg-[#18241d] transition-colors cursor-pointer"
        >
          <div className="relative h-12 w-20 shrink-0 overflow-hidden bg-[#1a241e]">
            <img
              src={COLLAGE_IMAGE_URL}
              alt={selectedMountain.name}
              referrerPolicy="no-referrer"
              style={{
                position: 'absolute',
                width: '200%',
                height: '500%',
                maxWidth: 'none',
                left: `-${selectedMountain.collageCol * 100}%`,
                top: `-${selectedMountain.collageRow * 100}%`,
              }}
            />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-[#facc15] leading-tight">
              {selectedMountain.name}
            </div>
            <p className="text-xs text-[#dde3dc] line-clamp-2 leading-snug mt-0.5">
              {selectedMountain.description}
            </p>
          </div>
        </button>

        <div className="hidden sm:block text-right">
          <div className="font-display text-lg sm:text-xl italic font-bold tracking-wide text-white text-shadow-hero">
            Mendaki, Menjelajah, Menikmati Indonesia!
          </div>
          <div className="text-[11px] text-white/80 mt-0.5 text-shadow-hud">
            WASD Gerak · Shift Lari · Space Lompat · C Kamera · E Interaksi
          </div>
        </div>
      </div>
    </div>
  );
}
