import { useCallback, useEffect, useRef, useState } from 'react';
import { MountainGameEngine } from './game/engine';
import { getMountainById, MOUNTAINS } from './game/mountains';
import { CHARACTERS, createInitialInventory, DEFAULT_SETTINGS } from './game/data';
import { createInitialStats, createMissionsForMountain, loadProgress } from './game/survival';
import { MainMenu } from './components/MainMenu';
import { MountainSelectModal } from './components/MountainSelectModal';
import { GameHUD } from './components/GameHUD';
import {
  AchievementsModal,
  CharacterModal,
  EndingModal,
  InventoryModal,
  MissionsModal,
  PauseModal,
  SettingsModal,
  WorldMapModal,
} from './components/Modals';
import type {
  GameScreenState,
  GameSettings,
  HudSnapshot,
  InventoryItem,
  ModalType,
  MountainId,
} from './game/types';

function makeInitialHud(mountainId: MountainId): HudSnapshot {
  const m = getMountainById(mountainId);
  return {
    mountainId,
    stats: createInitialStats(m),
    weather: 'cerah',
    timeOfDay: 7.35,
    timePhase: 'pagi',
    cameraMode: 'third',
    camp: {
      tentPlaced: false,
      tentPos: null,
      campfireLit: false,
      campfirePos: null,
      isResting: false,
      isSleeping: false,
      flashlightOn: false,
    },
    player: { x: 0, y: 0, z: 74, yaw: 0, speed: 0, actionState: 'idle' },
    activeMission: createMissionsForMountain(m)[1] ?? null,
    missions: createMissionsForMountain(m),
    nextWaypoint: m.waypoints[1],
    nextWaypointDistanceM: 800,
    nextWaypointBearingDeg: 0,
    interactHint: null,
    elapsedSec: 0,
    distanceHikedKm: 0,
    photoFlash: false,
    toastMessage: null,
    endingReason: null,
    endingMessage: null,
    inSafeCampZone: false,
    nearWater: false,
    progress: loadProgress(),
    nightTimerSec: 0,
    survivedNightHere: false,
    summitPhotoTakenHere: false,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MountainGameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreenState>('title');
  const [modal, setModal] = useState<ModalType>('none');
  const [selectedMountainId, setSelectedMountainId] = useState<MountainId>('sibayak');
  const [selectedCharId, setSelectedCharId] = useState<string>(CHARACTERS[0].id);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [inventory, setInventory] = useState<InventoryItem[]>(() => createInitialInventory());
  const [hud, setHud] = useState<HudSnapshot>(() => makeInitialHud('sibayak'));
  const [exitBanner, setExitBanner] = useState(false);

  const screenRef = useRef(screen);
  const modalRef = useRef(modal);
  screenRef.current = screen;
  modalRef.current = modal;

  // Keep body data-state in sync for accessibility & automated state inspection
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Mount Three.js engine once inside an isolated sibling ref container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new MountainGameEngine(el, {
      onHudUpdate: (snap) => {
        setHud(snap);
        if (snap.endingReason && screenRef.current === 'playing') {
          setScreen('gameover');
        }
      },
      onInventoryUpdate: (items) => {
        setInventory(items);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to launch directly into gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const mParam = params.get('mountain') as MountainId | null;
      if (mParam && MOUNTAINS.some((m) => m.id === mParam)) {
        setSelectedMountainId(mParam);
        engine.loadMountainWorld(mParam, true);
      }
      engine.setActive(true);
      engine.setPaused(false);
      setScreen('playing');
      document.body.dataset.state = 'playing';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const startGame = useCallback(
    (mountainId?: MountainId) => {
      const targetId = mountainId ?? selectedMountainId;
      if (mountainId && mountainId !== selectedMountainId) {
        setSelectedMountainId(mountainId);
      }
      const engine = engineRef.current;
      if (engine) {
        if (mountainId) engine.loadMountainWorld(targetId, true);
        engine.setActive(true);
        engine.setPaused(false);
      }
      (document.activeElement as HTMLElement | null)?.blur();
      setModal('none');
      setScreen('playing');
      document.body.dataset.state = 'playing';
    },
    [selectedMountainId]
  );

  // Global keyboard shortcuts (Enter/Space on title, Esc Pause, I/Tab Inventory, M Map, L Missions)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const st = screenRef.current;
      const md = modalRef.current;

      if (st === 'title' && md === 'none' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (e.code === 'Escape') {
        if (md !== 'none') {
          setModal('none');
          if (st === 'playing') engineRef.current?.setPaused(false);
          return;
        }
        if (st === 'playing') {
          setScreen('paused');
          engineRef.current?.setPaused(true);
        } else if (st === 'paused') {
          setScreen('playing');
          engineRef.current?.setPaused(false);
        }
        return;
      }

      if (st === 'playing') {
        if (e.code === 'KeyI' || e.code === 'Tab') {
          e.preventDefault();
          const next: ModalType = md === 'inventory' ? 'none' : 'inventory';
          setModal(next);
          engineRef.current?.setPaused(next !== 'none');
        } else if (e.code === 'KeyM') {
          e.preventDefault();
          const next: ModalType = md === 'map' ? 'none' : 'map';
          setModal(next);
          engineRef.current?.setPaused(next !== 'none');
        } else if (e.code === 'KeyL') {
          e.preventDefault();
          const next: ModalType = md === 'missions' ? 'none' : 'missions';
          setModal(next);
          engineRef.current?.setPaused(next !== 'none');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startGame]);

  const handleOpenInGameModal = (m: ModalType) => {
    setModal(m);
    if (screen === 'playing') {
      engineRef.current?.setPaused(m !== 'none');
    }
  };

  const handleCloseModal = () => {
    setModal('none');
    if (screen === 'playing') {
      engineRef.current?.setPaused(false);
    }
  };

  const handleSelectMountain = (id: MountainId) => {
    setSelectedMountainId(id);
  };

  const handleStartMountain = (id: MountainId) => {
    setSelectedMountainId(id);
    engineRef.current?.loadMountainWorld(id, true);
    engineRef.current?.setActive(true);
    engineRef.current?.setPaused(false);
    setModal('none');
    setScreen('playing');
    document.body.dataset.state = 'playing';
  };

  const handleSelectCharacter = (charId: string) => {
    setSelectedCharId(charId);
    engineRef.current?.setCharacter(charId);
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const activeMountain = getMountainById(selectedMountainId);
  const activeChar = CHARACTERS.find((c) => c.id === selectedCharId) ?? CHARACTERS[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b110d]">
      {/* Dedicated isolated WebGL canvas container (mounted once, never re-created on HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Title Screen Main Menu */}
      {screen === 'title' && (
        <MainMenu
          selectedMountain={activeMountain}
          progress={hud.progress}
          onPlay={() => startGame()}
          onOpenMountains={() => setModal('mountains')}
          onOpenInventory={() => setModal('inventory')}
          onOpenCharacter={() => setModal('character')}
          onOpenSettings={() => setModal('settings')}
          onOpenAchievements={() => setModal('achievements')}
          onResetNotice={() => {
            setExitBanner(true);
            window.setTimeout(() => setExitBanner(false), 3200);
          }}
        />
      )}

      {exitBanner && screen === 'title' && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 bg-[#0e1612]/95 border border-[#facc15] px-5 py-2 text-xs font-semibold text-white">
          Progresmu tersimpan otomatis di browser. Tutup tab jika ingin keluar dari permainan.
        </div>
      )}

      {/* Active Gameplay HUD */}
      {screen !== 'title' && (
        <GameHUD
          hud={hud}
          mountain={activeMountain}
          character={activeChar}
          inventory={inventory}
          settings={settings}
          onUseItem={(id) => engineRef.current?.useItem(id)}
          onOpenModal={handleOpenInGameModal}
          onToggleCamera={() => engineRef.current?.toggleCamera()}
          onTogglePause={() => {
            const nextPaused = screen !== 'paused';
            setScreen(nextPaused ? 'paused' : 'playing');
            engineRef.current?.setPaused(nextPaused);
          }}
          onInteract={() => engineRef.current?.triggerInteract()}
          onJump={() => engineRef.current?.triggerJump()}
          onVirtualMove={(x, y, sprint) => engineRef.current?.setVirtualInput(x, y, sprint)}
        />
      )}

      {/* Modals */}
      {modal === 'mountains' && (
        <MountainSelectModal
          selectedId={selectedMountainId}
          progress={hud.progress}
          onSelect={handleSelectMountain}
          onStartMountain={handleStartMountain}
          onClose={handleCloseModal}
        />
      )}

      {modal === 'character' && (
        <CharacterModal
          selectedId={selectedCharId}
          onSelect={handleSelectCharacter}
          onClose={handleCloseModal}
        />
      )}

      {modal === 'inventory' && (
        <InventoryModal
          items={inventory}
          stats={hud.stats}
          inGame={screen === 'playing' || screen === 'paused'}
          onUseItem={(id) => engineRef.current?.useItem(id)}
          onClose={handleCloseModal}
        />
      )}

      {modal === 'map' && (
        <WorldMapModal
          mountain={activeMountain}
          hud={hud}
          onTeleport={(wpId) => engineRef.current?.teleportToWaypoint(wpId)}
          onClose={handleCloseModal}
        />
      )}

      {modal === 'missions' && (
        <MissionsModal
          hud={hud}
          mountain={activeMountain}
          onClose={handleCloseModal}
        />
      )}

      {modal === 'achievements' && (
        <AchievementsModal
          progress={hud.progress}
          onClose={handleCloseModal}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          settings={settings}
          timeOfDay={hud.timeOfDay}
          onChange={handleUpdateSettings}
          onSetTime={(h) => engineRef.current?.setTimeOfDay(h)}
          onClose={handleCloseModal}
        />
      )}

      {/* Pause Menu */}
      {screen === 'paused' && modal === 'none' && (
        <PauseModal
          mountain={activeMountain}
          hud={hud}
          onResume={() => {
            setScreen('playing');
            engineRef.current?.setPaused(false);
          }}
          onRestart={() => {
            engineRef.current?.resetRun();
            engineRef.current?.setPaused(false);
            setScreen('playing');
          }}
          onOpenMountains={() => setModal('mountains')}
          onOpenSettings={() => setModal('settings')}
          onBackToMenu={() => {
            engineRef.current?.setActive(false);
            engineRef.current?.setPaused(false);
            setScreen('title');
            setModal('none');
          }}
        />
      )}

      {/* Victory / Defeat Modal */}
      {screen === 'gameover' && hud.endingReason && (
        <EndingModal
          reason={hud.endingReason}
          message={hud.endingMessage ?? ''}
          mountain={activeMountain}
          hud={hud}
          onPlayAgain={() => {
            engineRef.current?.resetRun();
            engineRef.current?.setPaused(false);
            setScreen('playing');
          }}
          onSelectAnother={() => {
            setModal('mountains');
            setScreen('playing');
            engineRef.current?.setPaused(true);
          }}
          onBackToMenu={() => {
            engineRef.current?.setActive(false);
            engineRef.current?.setPaused(false);
            setScreen('title');
          }}
        />
      )}
    </div>
  );
}
