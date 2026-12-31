import { useState } from 'react';
import { X, Mountain, MapPin, Clock, TrendingUp, CheckCircle2, Play } from 'lucide-react';
import { MOUNTAINS } from '../game/mountains';
import { COLLAGE_IMAGE_URL } from '../game/data';
import type { MountainConfig, MountainId, PlayerProgress } from '../game/types';
import { MountainPreview3D } from './MountainPreview3D';

interface MountainSelectModalProps {
  selectedId: MountainId;
  progress: PlayerProgress;
  onSelect: (id: MountainId) => void;
  onStartMountain: (id: MountainId) => void;
  onClose: () => void;
}

const DIFF_COLORS: Record<MountainConfig['difficulty'], string> = {
  Pemula: 'text-emerald-400',
  Menengah: 'text-sky-400',
  Sulit: 'text-amber-400',
  Ekstrem: 'text-red-400',
};

export function MountainSelectModal({
  selectedId,
  progress,
  onSelect,
  onStartMountain,
  onClose,
}: MountainSelectModalProps) {
  const [filterIsland, setFilterIsland] = useState<'Semua' | 'Jawa' | 'Sumatera' | 'Lombok'>('Semua');
  const active = MOUNTAINS.find((m) => m.id === selectedId) ?? MOUNTAINS[0];
  const filtered = filterIsland === 'Semua' ? MOUNTAINS : MOUNTAINS.filter((m) => m.island === filterIsland);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Pilih Gunung Indonesia"
    >
      <div className="flex h-full max-h-[860px] w-full max-w-[1280px] flex-col overflow-hidden border border-white/15 bg-[#0e1511] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5 bg-[#121c16]">
          <div className="flex items-center gap-3">
            <Mountain className="h-6 w-6 text-[#facc15]" />
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide uppercase text-white leading-none">
                Pilih Gunung Indonesia
              </h2>
              <p className="text-xs text-[#b7c2b9] mt-0.5">
                10 terrain 3D unik dengan jalur pendakian, pos, cuaca, dan ekosistem tersendiri
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(['Semua', 'Sumatera', 'Jawa', 'Lombok'] as const).map((isl) => (
              <button
                key={isl}
                type="button"
                onClick={() => setFilterIsland(isl)}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filterIsland === isl
                    ? 'bg-[#e5a817] text-[#111510]'
                    : 'bg-[#1a261f] text-[#d1d9d2] hover:bg-[#24342b]'
                }`}
              >
                {isl}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup menu pilih gunung"
              className="ml-2 p-2 text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body: 10 Cards Grid + Right 3D Preview Panel */}
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
          {/* Left Grid of 10 Mountains */}
          <div className="custom-scroll flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filtered.map((m) => {
                const isActive = m.id === active.id;
                const cleared = progress.summitedMountains.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`group flex flex-col overflow-hidden border transition-colors ${
                      isActive
                        ? 'border-[#facc15] bg-[#16231b]'
                        : 'border-white/12 bg-[#121a15] hover:border-white/30'
                    }`}
                  >
                    {/* Cropped Panorama from the attached 10-mountain collage */}
                    <button
                      type="button"
                      onClick={() => onSelect(m.id)}
                      className="relative h-28 w-full overflow-hidden bg-[#18241d] cursor-pointer text-left"
                      aria-label={`Lihat preview ${m.name}`}
                    >
                      <img
                        src={COLLAGE_IMAGE_URL}
                        alt={`Panorama ${m.name}`}
                        referrerPolicy="no-referrer"
                        style={{
                          position: 'absolute',
                          width: '200%',
                          height: '500%',
                          maxWidth: 'none',
                          left: `-${m.collageCol * 100}%`,
                          top: `-${m.collageRow * 100}%`,
                        }}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0d1410] to-transparent" />
                      {cleared && (
                        <div className="absolute right-2 top-2 flex items-center gap-1 bg-emerald-950/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Selesai
                        </div>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col justify-between p-3.5 gap-2.5">
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-xl font-bold text-white leading-tight truncate">
                            {m.name}
                          </h3>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#facc15] shrink-0">
                            {m.elevationMeters.toLocaleString('id-ID')} mdpl
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#b5c0b7]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {m.location}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${DIFF_COLORS[m.difficulty]}`}>{m.difficulty}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" /> {m.estimatedHours}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
                        <span className="text-[11px] text-[#9aa89d] truncate">
                          {m.biomeLabels.join(' · ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartMountain(m.id)}
                          className={`menu-skew-subtle px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#e5a817] text-[#111510] hover:bg-[#facc15]'
                              : 'bg-[#1f3026] text-white hover:bg-[#2c4637]'
                          }`}
                        >
                          PILIH GUNUNG
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Live 3D Mountain Preview Column */}
          <aside className="flex w-full lg:w-[390px] shrink-0 flex-col gap-3.5 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0b110d] p-4 sm:p-5 overflow-y-auto custom-scroll">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#facc15]">
                Preview Lingkungan 3D
              </div>
              <h3 className="font-display text-3xl font-bold text-white leading-tight mt-0.5">
                {active.name}
              </h3>
              <p className="text-xs text-[#b5c0b7] mt-0.5">
                {active.location} · Pulau {active.island}
              </p>
            </div>

            <MountainPreview3D mountain={active} />

            <p className="text-xs leading-relaxed text-[#d4dcd5]">{active.description}</p>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#131d17] p-2.5">
                <div className="text-[#8e9b90]">Ketinggian</div>
                <div className="font-mono text-sm font-semibold tabular-nums text-white mt-0.5">
                  {active.elevationMeters.toLocaleString('id-ID')} mdpl
                </div>
              </div>
              <div className="bg-[#131d17] p-2.5">
                <div className="text-[#8e9b90]">Kesulitan</div>
                <div className={`text-sm font-semibold mt-0.5 ${DIFF_COLORS[active.difficulty]}`}>
                  {active.difficulty}
                </div>
              </div>
              <div className="bg-[#131d17] p-2.5">
                <div className="text-[#8e9b90]">Estimasi Waktu</div>
                <div className="text-sm font-semibold text-white mt-0.5">{active.estimatedHours}</div>
              </div>
              <div className="bg-[#131d17] p-2.5">
                <div className="text-[#8e9b90] flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" /> Level Saran
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-white mt-0.5">
                  Lv. {active.recommendedLevel}
                </div>
              </div>
            </div>

            <div className="text-xs text-[#a8b5ab] border-t border-white/10 pt-2.5">
              <div className="font-semibold text-white mb-1">Rute Pos Pendakian:</div>
              <div className="space-y-1">
                {active.waypoints.map((wp) => (
                  <div key={wp.id} className="flex items-center justify-between tabular-nums">
                    <span className="truncate">{wp.label}</span>
                    <span className="font-mono text-[#facc15] shrink-0">{wp.distanceKm.toFixed(1)} km</span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onStartMountain(active.id)}
              className="menu-skew mt-auto flex items-center justify-center gap-2.5 bg-[#e5a817] py-3 px-5 font-display text-lg font-bold uppercase tracking-wider text-[#111510] hover:bg-[#facc15] transition-colors cursor-pointer"
            >
              <Play className="h-5 w-5" />
              Mulai Pendakian {active.name}
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
