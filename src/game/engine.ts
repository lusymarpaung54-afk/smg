import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  distanceToTrail,
  fbm2D,
  getMountainById,
  getTerrainHeight,
  sampleTrailPoint,
  worldYToAltitudeMeters,
} from './mountains';
import {
  addXp,
  applyInventoryItem,
  bearingDegrees,
  createInitialStats,
  createMissionsForMountain,
  getTimePhase,
  loadProgress,
  pickNextWeather,
  saveProgress,
  stepSurvival,
  WEATHER_LABELS,
} from './survival';
import { ACHIEVEMENTS, CHARACTERS, createInitialInventory, DEFAULT_SETTINGS } from './data';
import {
  createGodRayTexture,
  createRockBumpTexture,
  createSoftSmokeTexture,
  createTerrainPbrTextures,
} from './textures';
import {
  buildCampfireModel,
  buildHikerRig,
  buildPosShelter,
  buildSummitMonument,
  buildTentModel,
  buildTrailSignpost,
  type HikerRig,
} from './models';
import { MountainAudio } from './audio';
import type {
  CampState,
  CharacterProfile,
  GameSettings,
  HudSnapshot,
  InteractableHint,
  InventoryItem,
  MissionDef,
  MountainConfig,
  MountainId,
  PlayerProgress,
  SurvivalStats,
  WaypointDef,
  WeatherType,
} from './types';

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.22 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uTint;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb * uTint;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      float dist = length(vUv - 0.5);
      col *= 1.0 - smoothstep(0.35, 0.85, dist) * uVignette;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onInventoryUpdate: (items: InventoryItem[]) => void;
}

export class MountainGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradingPass: ShaderPass | null = null;
  private maxAniso = 4;

  private audio = new MountainAudio();

  // Persistent lighting & sky rigs
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Mesh;
  private starPoints: THREE.Points;
  private godRaysGroup: THREE.Group;

  // Dynamic world root (replaced cleanly on mountain change)
  private worldGroup = new THREE.Group();
  private playerRig: HikerRig | null = null;
  private dynamicFlags: THREE.Mesh[] = [];
  private smokeSprites: { sprite: THREE.Sprite; base: THREE.Vector3; phase: number; speed: number; scale: number }[] = [];
  private cloudSprites: { mesh: THREE.Mesh; baseX: number; baseZ: number; speed: number; phase: number }[] = [];
  private waterMesh: THREE.Mesh | null = null;
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private tentObject: THREE.Group | null = null;
  private campfireObj: { group: THREE.Group; flameOuter: THREE.Mesh; flameInner: THREE.Mesh; light: THREE.PointLight } | null = null;

  // Shared disposable procedural textures
  private terrainMaps: ReturnType<typeof createTerrainPbrTextures>;
  private rockBump: THREE.CanvasTexture;
  private smokeTex: THREE.CanvasTexture;
  private godRayTex: THREE.CanvasTexture;

  // Game State
  private mountain: MountainConfig = getMountainById('sibayak');
  private character: CharacterProfile = CHARACTERS[0];
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private progress: PlayerProgress = loadProgress();
  private inventory: InventoryItem[] = createInitialInventory();
  private stats: SurvivalStats = createInitialStats(this.mountain);
  private missions: MissionDef[] = createMissionsForMountain(this.mountain);
  private camp: CampState = {
    tentPlaced: false,
    tentPos: null,
    campfireLit: false,
    campfirePos: null,
    isResting: false,
    isSleeping: false,
    flashlightOn: false,
  };

  private weather: WeatherType = 'cerah';
  private weatherTimer = 55;
  private timeOfDay = 7.35; // Bright crisp golden morning sky!
  private elapsedSec = 0;
  private totalAnimTime = 0;
  private distanceHikedKm = 0;
  private nightTimerSec = 0;
  private survivedNightHere = false;
  private summitPhotoTakenHere = false;
  private photoFlashTimer = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private endingReason: 'victory' | 'defeat' | null = null;
  private endingMessage: string | null = null;
  private lightningFlash = 0;

  // Physics / Player Transform
  private playerX = 0;
  private playerY = 0;
  private playerZ = 74;
  private playerVy = 0;
  private playerYaw = 0; // 0 faces -Z (toward summit!)
  private camYaw = 0;
  private camPitch = 0.24;
  private currentCamPos = new THREE.Vector3();
  private currentCamLook = new THREE.Vector3();
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private walkCycle = 0;
  private lastStepSign = 1;
  private actionState: HudSnapshot['player']['actionState'] = 'idle';
  private currentSpeed = 0;

  // Control Inputs
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private active = false;
  private paused = false;

  // Loop timers
  private frameId = 0;
  private lastFrameMs = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8cb5d8');
    this.scene.fog = new THREE.FogExp2('#9ec0dc', 0.0042);

    // Zero-dependency PBR studio environment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(66, w / h, 0.15, 700);

    // Warm/cool 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight('#a8d0f0', '#5a4e3c', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffdfb0', 2.45);
    this.sunLight.position.set(60, 48, -80);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const sd = 78;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.45);
    this.rimLight.position.set(-60, 30, 60);
    this.scene.add(this.rimLight);

    // Dynamic Sky Dome Shader
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#1d4b82') },
        uMidColor: { value: new THREE.Color('#6da6d6') },
        uHorizonColor: { value: new THREE.Color('#f7d09c') },
        uSunDir: { value: new THREE.Vector3(0.45, 0.25, -0.85).normalize() },
        uSunColor: { value: new THREE.Color('#fff2c4') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.26, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.82, h));
          float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 14.0) * 0.48;
          col += uSunColor * pow(sunAmt, 220.0) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(460, 28, 18), this.skyMat);
    this.scene.add(skyDome);

    // Sun disc + Volumetric god-ray light shafts
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(14, 24),
      new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false, depthWrite: false })
    );
    this.scene.add(this.sunDisc);

    this.godRayTex = createGodRayTexture();
    this.godRaysGroup = new THREE.Group();
    const rayMat = new THREE.MeshBasicMaterial({
      map: this.godRayTex,
      color: '#ffebd0',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    for (let i = 0; i < 3; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(55 + i * 16, 220), rayMat);
      ray.rotation.z = 0.28 + (i - 1) * 0.14;
      ray.position.set(18 + (i - 1) * 28, 42, -90);
      this.godRaysGroup.add(ray);
    }
    this.scene.add(this.godRaysGroup);

    // Night starfield
    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const rad = 420;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
      starPos[i * 3 + 1] = Math.cos(phi) * rad;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#e8f0ff', size: 1.5, transparent: true, opacity: 0, fog: false, depthWrite: false })
    );
    this.scene.add(this.starPoints);

    // Shared procedural PBR textures
    this.terrainMaps = createTerrainPbrTextures(this.maxAniso);
    this.rockBump = createRockBumpTexture(this.maxAniso);
    this.smokeTex = createSoftSmokeTexture();

    this.scene.add(this.worldGroup);

    // Post-processing pipeline (Emissive Bloom + Color Grading) on GPU only
    if (!this.isSoftwareGl) {
      this.setupPostProcessing(w, h);
    }

    // Build initial Gunung Sibayak level
    this.loadMountainWorld(this.mountain.id, false);
    this.updateLightingForTimeAndWeather(0);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Render first frame and start loop
    this.lastFrameMs = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private setupPostProcessing(w: number, h: number): void {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.28, 0.45, 0.88);
    this.composer.addPass(this.bloomPass);
    this.gradingPass = new ShaderPass(ColorGradingShader);
    this.composer.addPass(this.gradingPass);
    this.composer.addPass(new OutputPass());
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.isDraggingLook = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualSprint = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.onWindowBlur();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) && this.active) {
      e.preventDefault();
    }
    this.keys.add(code);
    if (!this.active || this.paused) return;

    this.audio.unlock();

    if (code === 'Space') {
      this.jumpBufferTimer = 0.14;
    } else if (code === 'KeyC') {
      this.toggleCamera();
    } else if (code === 'KeyF') {
      this.toggleFlashlight();
    } else if (code === 'KeyE') {
      this.triggerInteract();
    } else if (code === 'KeyP') {
      this.takePhoto();
    } else if (code.startsWith('Digit')) {
      const n = Number(code.replace('Digit', ''));
      const slot = this.inventory.find((i) => i.hotkey === n);
      if (slot) this.useItem(slot.id);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.playerVy > 0) {
      this.playerVy *= 0.45;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.active || this.paused) return;
    this.audio.unlock();
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.active || this.paused || !this.isDraggingLook) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = 0.0045 * this.settings.mouseSensitivity;
    this.camYaw -= dx * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, -0.35, 0.92);
  };

  private onPointerUp = (): void => {
    this.isDraggingLook = false;
  };

  public handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w / 2, h / 2);
    }
  }

  private clearWorldGroup(): void {
    this.worldGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && m.userData?.keepGeo !== true) {
        m.geometry.dispose();
      }
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (mat.userData?.keepMat !== true) {
            mat.dispose();
          }
        }
      }
    });
    this.worldGroup.clear();
    this.dynamicFlags = [];
    this.smokeSprites = [];
    this.cloudSprites = [];
    this.waterMesh = null;
    this.rainLines = null;
    this.rainPositions = null;
    this.tentObject = null;
    this.campfireObj = null;
    this.playerRig = null;
  }

  public loadMountainWorld(id: MountainId, startToast = true): void {
    this.mountain = getMountainById(id);
    this.clearWorldGroup();

    const m = this.mountain;
    const castShadow = !this.isSoftwareGl;

    // 1. Procedural Terrain Mesh with Biome Vertex Coloring & PBR Material
    const segs = 128;
    const size = m.worldRadius * 2.55;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(m.grassColor);
    const cRock = new THREE.Color(m.rockColor);
    const cScree = new THREE.Color(m.screeColor);
    const cDirt = new THREE.Color(m.dirtColor);
    const cSulfur = new THREE.Color('#c8be58');
    const cMeadow = new THREE.Color('#6f8e3b');
    const cAsh = new THREE.Color('#44403e');

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = getTerrainHeight(m, vx, vz);
      pos.setY(i, vy);
    }
    terrainGeo.computeVertexNormals();
    const norm = terrainGeo.attributes.normal as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = pos.getY(i);
      const ny = norm.getY(i);
      const slope = 1 - Math.max(0, ny);
      const hRatio = THREE.MathUtils.clamp(vy / Math.max(1, m.peakHeight), 0, 1);
      const patch = fbm2D(vx * 0.04, vz * 0.04, m.seed + 55, 2);

      // Base grass -> rocky scree transition by altitude
      _color.copy(cGrass).lerp(cMeadow, patch * 0.4);
      if (m.id === 'bromo' && Math.hypot(vx, vz) < 58 && vy < 10.5) {
        _color.copy(cScree).lerp(cDirt, patch * 0.5);
      } else {
        const rockMix = THREE.MathUtils.smoothstep(hRatio, 0.42, 0.78);
        _color.lerp(cScree, rockMix * 0.75);
        const topMix = THREE.MathUtils.smoothstep(hRatio, 0.72, 0.96);
        _color.lerp(m.id === 'sinabung' || m.id === 'merapi' ? cAsh : cRock, topMix * 0.85);
      }

      // Steep cliff faces show dark rock strata
      const cliffMix = THREE.MathUtils.smoothstep(slope, 0.16, 0.45);
      _color.lerp(cRock, cliffMix * 0.88);

      // Sulfur crust around crater for volcanic sulfur mountains
      if (m.hasSulfur && m.craterRadius > 0) {
        const cd = Math.hypot(vx, vz + (m.id === 'sibayak' ? 6 : 0));
        if (cd < m.craterRadius * 1.45) {
          const sm = THREE.MathUtils.smoothstep(m.craterRadius * 1.45, m.craterRadius * 0.5, cd) * (0.45 + patch * 0.55);
          _color.lerp(cSulfur, sm * 0.75);
        }
      }

      // Subtle glowing crater lava seam accent on Merapi/Semeru/Sinabung
      if (m.hasLavaGlow && m.craterRadius > 0) {
        const cd = Math.hypot(vx, vz + (m.id === 'merapi' ? 10 : m.id === 'semeru' ? 18 : 0));
        if (cd < m.craterRadius * 0.48 && patch > 0.55) {
          _color.lerp(new THREE.Color('#d95b1e'), 0.45);
        }
      }

      // Carved visible hiking trail dirt path
      const td = distanceToTrail(m, vx, vz);
      if (td < 2.9) {
        const tm = THREE.MathUtils.smoothstep(2.9, 0.9, td);
        _color.lerp(cDirt, tm * 0.85);
      }

      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.terrainMaps.map,
      bumpMap: this.terrainMaps.bumpMap,
      bumpScale: 0.45,
      roughnessMap: this.terrainMaps.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.worldGroup.add(terrainMesh);

    // Distant horizon skirt mountain ring (natural outdoor perimeter, never floating void!)
    const rimGeo = new THREE.RingGeometry(m.worldRadius * 1.15, m.worldRadius * 3.1, 48, 3);
    rimGeo.rotateX(-Math.PI / 2);
    const rPos = rimGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const rz = rPos.getZ(i);
      const rd = Math.hypot(rx, rz);
      const wave = fbm2D(rx * 0.008, rz * 0.008, m.seed + 700, 3);
      rPos.setY(i, Math.max(-6, (wave - 0.35) * 44 * (rd / (m.worldRadius * 1.8))));
    }
    rimGeo.computeVertexNormals();
    const rimMesh = new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({ color: m.rockColor, roughness: 0.96, metalness: 0.0 })
    );
    rimMesh.position.y = -4;
    this.worldGroup.add(rimMesh);

    // 2. Planar Reflections / Crater & Alpine Lake Water
    if (m.lake) {
      const lk = m.lake;
      const waterGeo = new THREE.CircleGeometry(lk.radius * 1.15, 42);
      if (!this.isSoftwareGl) {
        const reflector = new Reflector(waterGeo, {
          clipBias: 0.003,
          textureWidth: 512,
          textureHeight: 512,
          color: lk.color,
        });
        reflector.rotation.x = -Math.PI / 2;
        reflector.position.set(lk.x, lk.elevation, lk.z);
        this.worldGroup.add(reflector);
        // Subtle animated Fresnel sheen overlay
        const sheen = new THREE.Mesh(
          waterGeo.clone(),
          new THREE.MeshPhysicalMaterial({
            color: lk.color,
            transparent: true,
            opacity: 0.42,
            roughness: 0.08,
            metalness: 0.15,
            clearcoat: 1.0,
          })
        );
        sheen.rotation.x = -Math.PI / 2;
        sheen.position.set(lk.x, lk.elevation + 0.04, lk.z);
        this.waterMesh = sheen;
        this.worldGroup.add(sheen);
      } else {
        // Software-GL single-pass reflective water material
        const waterMat = new THREE.MeshPhysicalMaterial({
          color: lk.color,
          roughness: 0.12,
          metalness: 0.38,
          clearcoat: 0.95,
          transparent: true,
          opacity: 0.88,
        });
        const wMesh = new THREE.Mesh(waterGeo, waterMat);
        wMesh.rotation.x = -Math.PI / 2;
        wMesh.position.set(lk.x, lk.elevation, lk.z);
        this.waterMesh = wMesh;
        this.worldGroup.add(wMesh);
      }
    }

    // 3. Instanced Vegetation (Pine / Tropical trees) & Rocks & Grass Tufts
    this.populateInstancedFloraAndRocks(m, castShadow);

    // 4. Waypoints: Basecamp, Pos 1, Pos 2, Camping Area, Summit Monument
    this.populateWaypointsAndProps(m, castShadow);

    // 5. Sea of Clouds floating in valleys
    if (m.hasSeaOfClouds) {
      this.populateCloudSea(m);
    }

    // 6. Volcanic Crater Smoke / Fumaroles
    if (m.smokeIntensity > 0) {
      this.populateCraterSmoke(m);
    }

    // 7. Dynamic Rain Streaks
    this.buildRainSystem();

    // 8. Spawn Articulated 3D Hiker Character
    this.playerRig = buildHikerRig(this.character, castShadow);
    this.worldGroup.add(this.playerRig.root);

    // Reset player to Basecamp trailhead facing clearly toward Pos 1 & the Peak landmark!
    const startWp = m.waypoints[0];
    const nextTrailPt = sampleTrailPoint(m, 0.12);
    this.playerX = startWp.x;
    this.playerZ = startWp.z;
    this.playerY = getTerrainHeight(m, this.playerX, this.playerZ);
    this.playerVy = 0;
    this.isGrounded = true;
    const dx = nextTrailPt.x - this.playerX;
    const dz = nextTrailPt.z - this.playerZ;
    this.playerYaw = Math.atan2(-dx, -dz);
    this.camYaw = this.playerYaw;
    this.camPitch = 0.05;
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Reset run state
    this.stats = createInitialStats(m);
    this.missions = createMissionsForMountain(m);
    this.inventory = createInitialInventory();
    this.camp = {
      tentPlaced: false,
      tentPos: null,
      campfireLit: false,
      campfirePos: null,
      isResting: false,
      isSleeping: false,
      flashlightOn: false,
    };
    this.weather = this.settings.weatherOverride === 'auto' ? 'cerah' : this.settings.weatherOverride;
    this.elapsedSec = 0;
    this.distanceHikedKm = 0;
    this.nightTimerSec = 0;
    this.survivedNightHere = false;
    this.summitPhotoTakenHere = false;
    this.endingReason = null;
    this.endingMessage = null;
    this.timeOfDay = 7.35;

    this.snapCameraImmediate();
    if (startToast) {
      this.showToast(`Memasuki ${m.name} (${m.elevationMeters.toLocaleString('id-ID')} mdpl)`);
    }
    this.callbacks.onInventoryUpdate([...this.inventory]);
    this.emitHud();
  }

  private populateInstancedFloraAndRocks(m: MountainConfig, castShadow: boolean): void {
    const densityMult = m.treeDensity === 'padat' ? 1.25 : m.treeDensity === 'sedang' ? 0.95 : 0.45;
    const treeCount = Math.floor(170 * densityMult);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 3.6, 6);
    trunkGeo.translate(0, 1.7, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#473422', roughness: 0.94 });

    const isTropis = m.treeStyle === 'tropis';
    const crown1Geo = isTropis ? new THREE.DodecahedronGeometry(2.4, 1) : new THREE.ConeGeometry(2.65, 3.6, 7);
    crown1Geo.translate(0, isTropis ? 4.4 : 3.4, 0);
    const crown2Geo = isTropis ? new THREE.DodecahedronGeometry(1.75, 1) : new THREE.ConeGeometry(2.05, 3.4, 7);
    crown2Geo.translate(0, isTropis ? 5.6 : 5.3, 0);
    const crown3Geo = isTropis ? new THREE.DodecahedronGeometry(1.2, 0) : new THREE.ConeGeometry(1.3, 2.8, 7);
    crown3Geo.translate(0, isTropis ? 6.4 : 7.0, 0);

    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.0,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crown1Geo, foliageMat, treeCount);
    const crowns2 = new THREE.InstancedMesh(crown2Geo, foliageMat, treeCount);
    const crowns3 = new THREE.InstancedMesh(crown3Geo, foliageMat, treeCount);
    trunks.castShadow = castShadow;
    crowns.castShadow = castShadow;
    crowns.receiveShadow = true;
    crowns2.receiveShadow = true;
    crowns3.receiveShadow = true;

    let placed = 0;
    let tries = 0;
    const seedRand = (idx: number) => {
      const s = Math.sin(idx * 127.1 + m.seed * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    while (placed < treeCount && tries < treeCount * 9) {
      tries++;
      const angle = seedRand(tries * 3.1) * Math.PI * 2;
      const rad = 16 + seedRand(tries * 5.7) * (m.worldRadius * 0.82);
      const tx = Math.cos(angle) * rad;
      const tz = Math.sin(angle) * rad;
      if (distanceToTrail(m, tx, tz) < 4.5) continue;
      if (m.lake && Math.hypot(tx - m.lake.x, tz - m.lake.z) < m.lake.radius + 3.2) continue;
      const ty = getTerrainHeight(m, tx, tz);
      const hRatio = ty / Math.max(1, m.peakHeight);
      if (hRatio > 0.62) continue;
      if (m.id === 'bromo' && rad < 52) continue;

      const scale = 0.82 + seedRand(tries * 7.3) * 0.62;
      _dummy.position.set(tx, ty - 0.15, tz);
      _dummy.rotation.set(0, seedRand(tries * 2.3) * Math.PI * 2, 0);
      _dummy.scale.set(scale, scale * (0.9 + seedRand(tries * 11.1) * 0.3), scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(placed, _dummy.matrix);
      crowns.setMatrixAt(placed, _dummy.matrix);
      crowns2.setMatrixAt(placed, _dummy.matrix);
      crowns3.setMatrixAt(placed, _dummy.matrix);

      // Safe botanical green variation per instance (prevents linear-space lightness underflow to black/gray!)
      const cDark = new THREE.Color(m.treeStyle === 'pinus' ? '#1c4428' : '#235224');
      const cLight = new THREE.Color(m.treeStyle === 'pinus' ? '#366f3a' : '#437c34');
      const mix = seedRand(tries + 9);
      _color.copy(cDark).lerp(cLight, mix);
      crowns.setColorAt(placed, _color);
      _color.lerp(cLight, 0.22);
      crowns2.setColorAt(placed, _color);
      _color.lerp(cLight, 0.25);
      crowns3.setColorAt(placed, _color);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    crowns2.count = placed;
    crowns3.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    crowns2.instanceMatrix.needsUpdate = true;
    crowns3.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
    if (crowns3.instanceColor) crowns3.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    crowns2.computeBoundingSphere();
    crowns3.computeBoundingSphere();
    this.worldGroup.add(trunks, crowns, crowns2, crowns3);

    // Instanced volcanic boulders along trail & upper rocky ridges
    const rockCount = 135;
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: this.rockBump,
      bumpScale: 0.3,
      roughness: 0.92,
      metalness: 0.04,
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = castShadow;
    rocks.receiveShadow = true;

    let rPlaced = 0;
    for (let i = 0; i < rockCount * 3 && rPlaced < rockCount; i++) {
      const a = seedRand(i * 19.3 + 5) * Math.PI * 2;
      const rad = 8 + seedRand(i * 13.7 + 2) * (m.worldRadius * 0.88);
      const rx = Math.cos(a) * rad;
      const rz = Math.sin(a) * rad;
      if (distanceToTrail(m, rx, rz) < 3.0) continue;
      if (m.lake && Math.hypot(rx - m.lake.x, rz - m.lake.z) < m.lake.radius + 1.5) continue;
      const ry = getTerrainHeight(m, rx, rz);
      const sx = 0.65 + seedRand(i * 23.1) * 1.9;
      const sy = 0.45 + seedRand(i * 29.7) * 1.2;
      _dummy.position.set(rx, ry + sy * 0.2, rz);
      _dummy.rotation.set(seedRand(i) * 1.2, seedRand(i + 3) * Math.PI * 2, seedRand(i + 7) * 1.2);
      _dummy.scale.set(sx, sy, sx * (0.8 + seedRand(i + 1) * 0.5));
      _dummy.updateMatrix();
      rocks.setMatrixAt(rPlaced, _dummy.matrix);
      const rockDark = new THREE.Color(m.rockColor).multiplyScalar(0.75);
      const rockLight = new THREE.Color(m.rockColor).lerp(new THREE.Color('#9ea39f'), 0.32);
      _color.copy(rockDark).lerp(rockLight, seedRand(i * 4.1));
      rocks.setColorAt(rPlaced, _color);
      rPlaced++;
    }
    rocks.count = rPlaced;
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.worldGroup.add(rocks);

    // Instanced trail guide cairn stones / markers (skip near shelters so nothing spawns inside decks)
    const markerCount = 24;
    const markerGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.48, 6);
    markerGeo.translate(0, 0.24, 0);
    const markerMat = new THREE.MeshStandardMaterial({ color: '#eab308', emissive: '#854d0e', emissiveIntensity: 0.22, roughness: 0.65 });
    const markers = new THREE.InstancedMesh(markerGeo, markerMat, markerCount);
    let mPlaced = 0;
    for (let i = 0; i < markerCount; i++) {
      const t = (i + 1) / (markerCount + 1);
      const pt = sampleTrailPoint(m, t);
      const side = i % 2 === 0 ? 2.1 : -2.1;
      const next = sampleTrailPoint(m, Math.min(1, t + 0.02));
      const ang = Math.atan2(next.x - pt.x, next.z - pt.z);
      const mx = pt.x + Math.cos(ang) * side;
      const mz = pt.z - Math.sin(ang) * side;
      if (m.waypoints.some((w) => Math.hypot(mx - w.x, mz - w.z) < 7.5)) continue;
      const my = getTerrainHeight(m, mx, mz);
      _dummy.position.set(mx, my - 0.04, mz);
      _dummy.rotation.set(0, ang, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      markers.setMatrixAt(mPlaced++, _dummy.matrix);
    }
    markers.count = mPlaced;
    markers.instanceMatrix.needsUpdate = true;
    markers.computeBoundingSphere();
    this.worldGroup.add(markers);

    // Instanced alpine grass tufts (low natural olive clumps, never sharp pyramids)
    const tuftCount = 190;
    const tuftGeo = new THREE.CylinderGeometry(0.16, 0.42, 0.34, 6);
    tuftGeo.translate(0, 0.14, 0);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 });
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    let tPlaced = 0;
    for (let i = 0; i < tuftCount * 2 && tPlaced < tuftCount; i++) {
      const a = seedRand(i * 31.7 + 9) * Math.PI * 2;
      const rad = 10 + seedRand(i * 17.3 + 4) * (m.worldRadius * 0.78);
      const gx = Math.cos(a) * rad;
      const gz = Math.sin(a) * rad;
      if (distanceToTrail(m, gx, gz) < 2.2) continue;
      if (m.lake && Math.hypot(gx - m.lake.x, gz - m.lake.z) < m.lake.radius + 1.5) continue;
      const gy = getTerrainHeight(m, gx, gz);
      if (gy / Math.max(1, m.peakHeight) > 0.65) continue;
      const sc = 0.7 + seedRand(i * 41.2) * 0.75;
      _dummy.position.set(gx, gy - 0.06, gz);
      _dummy.rotation.set(0, seedRand(i * 5) * Math.PI * 2, (seedRand(i * 7) - 0.5) * 0.16);
      _dummy.scale.set(sc * 1.15, sc * 0.75, sc * 1.15);
      _dummy.updateMatrix();
      tufts.setMatrixAt(tPlaced, _dummy.matrix);
      _color.set(m.grassColor).lerp(new THREE.Color('#5f7d36'), seedRand(i + 2) * 0.55);
      tufts.setColorAt(tPlaced, _color);
      tPlaced++;
    }
    tufts.count = tPlaced;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    tufts.computeBoundingSphere();
    this.worldGroup.add(tufts);
  }

  private populateWaypointsAndProps(m: MountainConfig, castShadow: boolean): void {
    const summit = m.waypoints.find((w) => w.id === 'summit')!;
    const pos1 = m.waypoints.find((w) => w.id === 'pos1')!;
    const pos2 = m.waypoints.find((w) => w.id === 'pos2')!;
    const camp = m.waypoints.find((w) => w.id === 'camp')!;
    const base = m.waypoints[0];

    // Basecamp welcome signpost right ahead on the right edge of the trail
    const baseSign = buildTrailSignpost(
      m.name,
      `PUNCAK ${summit.distanceKm.toFixed(1)} KM`,
      this.maxAniso,
      castShadow
    );
    const bAhead = sampleTrailPoint(m, 0.08);
    const bx = bAhead.x + 2.8;
    const bz = bAhead.z;
    baseSign.position.set(bx, getTerrainHeight(m, bx, bz), bz);
    baseSign.rotation.y = Math.atan2(base.x - bx, base.z - bz) + 0.2;
    this.worldGroup.add(baseSign);

    // Basecamp shelter positioned cleanly off the trail to the left so player sightline stays wide open
    const baseShelter = buildPosShelter(castShadow);
    const bsx = base.x - 8.2;
    const bsz = base.z - 4.2;
    baseShelter.group.position.set(bsx, getTerrainHeight(m, bsx, bsz), bsz);
    baseShelter.group.rotation.y = 0.78;
    this.worldGroup.add(baseShelter.group);
    this.dynamicFlags.push(baseShelter.flagMesh);

    // Welcoming orange tent near basecamp ridge for immediate Main Menu visual storytelling
    const baseTent = buildTentModel(castShadow);
    const btx = base.x + 4.8;
    const btz = base.z - 6.0;
    baseTent.position.set(btx, getTerrainHeight(m, btx, btz), btz);
    baseTent.rotation.y = -0.8;
    this.worldGroup.add(baseTent);

    // Pos 1 shelter + sign
    const p1Shelter = buildPosShelter(castShadow);
    p1Shelter.group.position.set(pos1.x - 2.6, getTerrainHeight(m, pos1.x - 2.6, pos1.z), pos1.z);
    this.worldGroup.add(p1Shelter.group);
    this.dynamicFlags.push(p1Shelter.flagMesh);
    const p1Sign = buildTrailSignpost(
      'POS 1',
      `${pos1.distanceKm.toFixed(1)} KM · ${m.name}`,
      this.maxAniso,
      castShadow
    );
    p1Sign.position.set(pos1.x + 2.2, getTerrainHeight(m, pos1.x + 2.2, pos1.z), pos1.z);
    this.worldGroup.add(p1Sign);

    // Pos 2 shelter + sign
    const p2Shelter = buildPosShelter(castShadow);
    p2Shelter.group.position.set(pos2.x + 2.8, getTerrainHeight(m, pos2.x + 2.8, pos2.z), pos2.z);
    p2Shelter.group.rotation.y = -0.6;
    this.worldGroup.add(p2Shelter.group);
    this.dynamicFlags.push(p2Shelter.flagMesh);
    const p2Sign = buildTrailSignpost(
      'POS 2',
      `PUNCAK ${(summit.distanceKm - pos2.distanceKm).toFixed(1)} KM`,
      this.maxAniso,
      castShadow
    );
    p2Sign.position.set(pos2.x - 2.2, getTerrainHeight(m, pos2.x - 2.2, pos2.z), pos2.z);
    this.worldGroup.add(p2Sign);

    // Safe camping area sign & pre-marked flat ring stones
    const campSign = buildTrailSignpost('AREA CAMPING', 'TEKAN E UNTUK TENDA', this.maxAniso, castShadow);
    campSign.position.set(camp.x - 2.8, getTerrainHeight(m, camp.x - 2.8, camp.z), camp.z);
    this.worldGroup.add(campSign);

    // Decorative pre-existing orange tent at camp overlook so vista feels alive!
    const scoutTent = buildTentModel(castShadow);
    scoutTent.position.set(camp.x + 3.4, getTerrainHeight(m, camp.x + 3.4, camp.z - 1.5), camp.z - 1.5);
    scoutTent.rotation.y = -0.9;
    this.worldGroup.add(scoutTent);

    // Summit monument with Indonesian Merah Putih flag
    const monument = buildSummitMonument(summit.label, m.elevationMeters, this.maxAniso, castShadow);
    monument.group.position.set(summit.x, getTerrainHeight(m, summit.x, summit.z), summit.z);
    this.worldGroup.add(monument.group);
    this.dynamicFlags.push(monument.flagMesh);
  }

  private populateCloudSea(m: MountainConfig): void {
    const cloudMat = new THREE.MeshBasicMaterial({
      map: this.smokeTex,
      color: '#f2f5fa',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const geo = new THREE.PlaneGeometry(58, 58);
    geo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + 0.15;
      const dist = 68 + (i % 4) * 28;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      const mesh = new THREE.Mesh(geo, cloudMat);
      mesh.position.set(cx, m.cloudHeight + (i % 3) * 2.8, cz);
      mesh.scale.setScalar(0.9 + (i % 3) * 0.45);
      this.worldGroup.add(mesh);
      this.cloudSprites.push({ mesh, baseX: cx, baseZ: cz, speed: 0.8 + (i % 3) * 0.35, phase: i * 1.1 });
    }
  }

  private populateCraterSmoke(m: MountainConfig): void {
    const count = Math.max(4, Math.round(14 * m.smokeIntensity));
    const craterCenterZ = m.id === 'semeru' ? -18 : m.id === 'merapi' ? -10 : m.id === 'bromo' ? -10 : m.id === 'sibayak' ? -6 : 0;
    const baseH = getTerrainHeight(m, 0, craterCenterZ) + 2;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: m.hasSulfur ? '#eef0d8' : '#e5e7eb',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const base = new THREE.Vector3(
        (Math.random() - 0.5) * Math.max(4, m.craterRadius * 0.65),
        baseH,
        craterCenterZ + (Math.random() - 0.5) * Math.max(4, m.craterRadius * 0.65)
      );
      sprite.position.copy(base);
      const scale = 9 + Math.random() * 14;
      sprite.scale.set(scale, scale, 1);
      this.worldGroup.add(sprite);
      this.smokeSprites.push({
        sprite,
        base,
        phase: Math.random(),
        speed: 0.08 + Math.random() * 0.07,
        scale,
      });
    }
  }

  private buildRainSystem(): void {
    const drops = 320;
    const arr = new Float32Array(drops * 6);
    for (let i = 0; i < drops; i++) {
      const rx = (Math.random() - 0.5) * 60;
      const ry = Math.random() * 32;
      const rz = (Math.random() - 0.5) * 60;
      arr[i * 6] = rx;
      arr[i * 6 + 1] = ry;
      arr[i * 6 + 2] = rz;
      arr[i * 6 + 3] = rx - 0.25;
      arr[i * 6 + 4] = ry - 1.5;
      arr[i * 6 + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({ color: '#cbe0f5', transparent: true, opacity: 0.55 });
    const lines = new THREE.LineSegments(geo, mat);
    lines.visible = false;
    lines.frustumCulled = false;
    this.rainLines = lines;
    this.rainPositions = arr;
    this.worldGroup.add(lines);
  }

  private snapCameraImmediate(): void {
    this.updateCameraRig(10);
  }

  private updateLightingForTimeAndWeather(dt: number): void {
    const h = ((this.timeOfDay % 24) + 24) % 24;
    const sunAngle = ((h - 6) / 12) * Math.PI; // 0 = sunrise (east), PI/2 = noon, PI = sunset (west)
    const sunElev = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 140;
    const sunY = Math.max(-35, sunElev * 135);
    const sunZ = -95;

    this.sunLight.position.set(this.playerX + sunX * 0.45, this.playerY + Math.max(12, sunY * 0.55), this.playerZ + sunZ * 0.5);
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    const dayAmt = THREE.MathUtils.smoothstep(sunElev, -0.14, 0.34);
    const goldenAmt = Math.max(0, 1 - Math.abs(sunElev - 0.22) / 0.32) * (sunElev > -0.1 ? 1 : 0);

    const weatherDim =
      this.weather === 'badai' ? 0.38 : this.weather === 'hujan' ? 0.58 : this.weather === 'kabut' ? 0.72 : this.weather === 'mendung' ? 0.78 : 1.0;

    // Sky palette transitions (vibrant Indonesian mountain sky!)
    const nightTop = new THREE.Color('#091124');
    const dayTop = new THREE.Color('#1a5599');
    const nightMid = new THREE.Color('#142038');
    const dayMid = new THREE.Color(this.mountain.skyTint).lerp(new THREE.Color('#4d94db'), 0.45);
    const nightHor = new THREE.Color('#1b2a46');
    const dayHor = new THREE.Color('#d7e6f5');
    const goldenHor = new THREE.Color('#f7bc78');

    const topCol = nightTop.clone().lerp(dayTop, dayAmt);
    const midCol = nightMid.clone().lerp(dayMid, dayAmt);
    const horCol = nightHor.clone().lerp(dayHor, dayAmt).lerp(goldenHor, goldenAmt * 0.65);

    if (this.weather === 'mendung' || this.weather === 'hujan' || this.weather === 'badai') {
      const stormCol = new THREE.Color(this.weather === 'badai' ? '#2c3540' : '#64707d');
      topCol.lerp(stormCol, this.weather === 'badai' ? 0.72 : 0.45);
      midCol.lerp(stormCol, this.weather === 'badai' ? 0.72 : 0.45);
      horCol.lerp(stormCol, this.weather === 'badai' ? 0.7 : 0.42);
    }

    this.skyMat.uniforms.uTopColor.value.copy(topCol);
    this.skyMat.uniforms.uMidColor.value.copy(midCol);
    this.skyMat.uniforms.uHorizonColor.value.copy(horCol);
    this.skyMat.uniforms.uSunDir.value.set(sunX, Math.max(-10, sunY), sunZ).normalize();
    this.skyMat.uniforms.uSunColor.value.set('#fff1c2').lerp(new THREE.Color('#ff8c42'), goldenAmt * 0.55);

    (this.scene.background as THREE.Color).copy(horCol);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(horCol);
    const targetFog =
      this.weather === 'kabut'
        ? 0.017
        : this.weather === 'badai'
        ? 0.013
        : this.weather === 'hujan'
        ? 0.009
        : this.weather === 'mendung'
        ? 0.0065
        : 0.0038;
    fog.density = THREE.MathUtils.damp(fog.density, targetFog, 1.5, Math.max(0.01, dt));

    // Sun & moon intensity
    const flashBoost = this.lightningFlash > 0 ? this.lightningFlash * 3.2 : 0;
    this.sunLight.intensity = (0.35 + dayAmt * 2.15) * weatherDim + flashBoost;
    this.sunLight.color.set('#b8ccf0').lerp(new THREE.Color('#ffebc2'), dayAmt).lerp(new THREE.Color('#ff9d54'), goldenAmt * 0.6);
    this.hemiLight.intensity = (0.32 + dayAmt * 0.7) * weatherDim + flashBoost * 0.4;
    this.hemiLight.color.copy(midCol);

    // Sun disc & volumetric light shafts
    this.sunDisc.position.set(sunX * 2.6, Math.max(-40, sunY * 2.6), sunZ * 2.6);
    this.sunDisc.lookAt(this.camera.position);
    this.sunDisc.visible = sunElev > -0.05 && weatherDim > 0.5;
    this.godRaysGroup.visible = sunElev > 0.0 && sunElev < 0.65 && weatherDim > 0.6;
    this.godRaysGroup.position.set(this.playerX, this.playerY, this.playerZ);

    // Stars at night
    (this.starPoints.material as THREE.PointsMaterial).opacity = THREE.MathUtils.clamp((1 - dayAmt) * 0.85, 0, 0.85);

    // Dynamic color grading shader pass on GPU
    if (this.gradingPass) {
      const tint = this.gradingPass.uniforms.uTint.value as THREE.Vector3;
      if (dayAmt < 0.25) tint.set(0.86, 0.92, 1.08);
      else if (goldenAmt > 0.35) tint.set(1.07, 1.01, 0.92);
      else if (this.weather === 'badai' || this.weather === 'hujan') tint.set(0.92, 0.97, 1.04);
      else tint.set(1.01, 1.02, 1.0);
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
    } else if (this.weather === 'badai' && Math.random() < dt * 0.14) {
      this.lightningFlash = 1.0;
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.totalAnimTime += dt;

    if (this.active && !this.paused && !this.endingReason) {
      this.updateSimulation(dt);
    } else if (!this.active) {
      // Dramatic golden-hour live 3D vista framing basecamp tent, Indonesian flag, trees & peak!
      const drift = Math.sin(this.totalAnimTime * 0.14) * 5.5;
      this.camera.position.set(this.playerX + 1.5 + drift, this.playerY + 4.6, this.playerZ + 11.5);
      this.camera.lookAt(0, this.mountain.peakHeight * 0.56, -10);
    }

    this.updateAmbientAnimations(dt);
    this.updateLightingForTimeAndWeather(dt);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.12) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateSimulation(dt: number): void {
    this.elapsedSec += dt;
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }
    if (this.photoFlashTimer > 0) {
      this.photoFlashTimer -= dt;
    }

    // Dynamic time-of-day cycle (1 game hour ≈ 48 real seconds at 1x)
    const timeRate = (1 / 48) * this.settings.timeSpeed * (this.camp.isSleeping ? 14 : 1);
    this.timeOfDay = (this.timeOfDay + dt * timeRate) % 24;

    // Weather cycling
    if (this.settings.weatherOverride !== 'auto') {
      this.weather = this.settings.weatherOverride;
    } else {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 45 + Math.random() * 40;
        const nextW = pickNextWeather(this.weather, this.elapsedSec + this.mountain.seed);
        if (nextW !== this.weather) {
          this.weather = nextW;
          this.showToast(`Cuaca berubah: ${WEATHER_LABELS[nextW]}`);
        }
      }
    }

    // Input direction relative to camera yaw
    let inputForward = this.virtualMoveY;
    let inputRight = this.virtualMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

    const inputLen = Math.hypot(inputForward, inputRight);
    if (inputLen > 1) {
      inputForward /= inputLen;
      inputRight /= inputLen;
    }

    const moving = inputLen > 0.08 && !this.camp.isSleeping;
    if (moving) {
      this.camp.isResting = false;
    }

    const wantsRun = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint) && this.stats.stamina > 6;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const moveDirX = -sinY * inputForward + cosY * inputRight;
    const moveDirZ = -cosY * inputForward - sinY * inputRight;

    const slopeAhead = moving
      ? getTerrainHeight(this.mountain, this.playerX + moveDirX * 1.1, this.playerZ + moveDirZ * 1.1) - this.playerY
      : 0;
    const isClimbing = slopeAhead > 0.48;
    const isUphill = slopeAhead > 0.14;
    const slopeSlowdown = slopeAhead > 0.2 ? Math.max(0.58, 1 - slopeAhead * 0.26) : 1.0;

    const targetSpeed = moving
      ? (wantsRun ? 9.4 : 5.4) * slopeSlowdown * (this.weather === 'badai' ? 0.85 : 1.0)
      : 0;
    this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, targetSpeed, 10, dt);

    if (moving) {
      const stepX = moveDirX * this.currentSpeed * dt;
      const stepZ = moveDirZ * this.currentSpeed * dt;
      const nextX = this.playerX + stepX;
      const nextZ = this.playerZ + stepZ;

      // Natural mountain boundary clamp (keeps player inside sculpted caldera/peaks)
      const dist = Math.hypot(nextX, nextZ);
      const maxR = this.mountain.worldRadius * 0.94;
      if (dist < maxR) {
        // Keep out of deep lake center
        const lakeBlock =
          this.mountain.lake &&
          Math.hypot(nextX - this.mountain.lake.x, nextZ - this.mountain.lake.z) < this.mountain.lake.radius * 0.82;
        if (!lakeBlock) {
          this.playerX = nextX;
          this.playerZ = nextZ;
          this.distanceHikedKm += Math.hypot(stepX, stepZ) * 0.012;
        }
      }

      const desiredYaw = Math.atan2(-moveDirX, -moveDirZ);
      let diff = desiredYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 10);
    }

    // Ground height & jump physics with coyote time + jump buffer
    const groundY = getTerrainHeight(this.mountain, this.playerX, this.playerZ);
    if (this.isGrounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0 && !this.camp.isSleeping) {
        this.playerVy = 7.4;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.audio.playJump();
      }
    }

    if (!this.isGrounded || this.playerY > groundY + 0.06) {
      this.playerVy -= 19.5 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
        this.isGrounded = true;
      }
    } else {
      this.playerY = groundY;
      this.playerVy = 0;
      this.isGrounded = true;
    }

    // Determine animation state
    if (this.camp.isResting || this.camp.isSleeping) this.actionState = 'rest';
    else if (!this.isGrounded) this.actionState = 'jump';
    else if (this.currentSpeed < 0.35) this.actionState = 'idle';
    else if (isClimbing) this.actionState = 'climb';
    else if (wantsRun && this.currentSpeed > 6.5) this.actionState = 'run';
    else if (isUphill) this.actionState = 'hike';
    else this.actionState = 'walk';

    // Animate hiker rig
    this.animateHiker(dt, wantsRun);

    // Check near fire / tent / night survival
    const nearFire =
      this.camp.campfireLit &&
      this.camp.campfirePos !== null &&
      Math.hypot(this.playerX - this.camp.campfirePos.x, this.playerZ - this.camp.campfirePos.z) < 7.5;
    const inTent =
      this.camp.tentPlaced &&
      this.camp.tentPos !== null &&
      Math.hypot(this.playerX - this.camp.tentPos.x, this.playerZ - this.camp.tentPos.z) < 4.5;

    const altitudeM = worldYToAltitudeMeters(this.mountain, this.playerY);
    const surv = stepSurvival({
      stats: this.stats,
      mountain: this.mountain,
      character: this.character,
      dt,
      speed: this.currentSpeed,
      isRunning: wantsRun && moving,
      isClimbing,
      isResting: this.camp.isResting,
      isSleeping: this.camp.isSleeping,
      nearFire,
      inTent,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      altitudeMeters: altitudeM,
    });
    this.stats = surv.stats;
    if (surv.defeatReason) {
      this.endingReason = 'defeat';
      this.endingMessage = surv.defeatReason;
      this.callbacks.onHudUpdate(this.buildSnapshot());
      return;
    }

    // Track night survival mission
    const phase = getTimePhase(this.timeOfDay);
    if (phase === 'malam' && (nearFire || inTent || this.camp.isSleeping)) {
      this.nightTimerSec += dt;
      if (!this.survivedNightHere && this.nightTimerSec >= 10) {
        this.survivedNightHere = true;
        this.completeMission('night');
        this.progress.nightsSurvived += 1;
        this.unlockAchievement('storm_survivor');
        saveProgress(this.progress);
      }
    }

    // Auto-complete waypoint arrival missions
    for (const wp of this.mountain.waypoints) {
      const d = Math.hypot(this.playerX - wp.x, this.playerZ - wp.z);
      if (d < 7.5) {
        if (wp.id === 'pos1') this.completeMission('pos1');
        if (wp.id === 'pos2') this.completeMission('pos2');
        if (wp.id === 'summit') {
          this.completeMission('summit');
          if (!this.progress.summitedMountains.includes(this.mountain.id)) {
            this.progress.summitedMountains.push(this.mountain.id);
            this.audio.playSummitFanfare();
            this.showToast(`Selamat! Kamu menaklukkan ${this.mountain.name}!`);
          }
          const prevBest = this.progress.bestTimesSec[this.mountain.id];
          if (!prevBest || this.elapsedSec < prevBest) {
            this.progress.bestTimesSec[this.mountain.id] = Math.round(this.elapsedSec);
          }
          this.unlockAchievement('first_summit');
          if (this.mountain.id === 'sibayak') this.unlockAchievement('sibayak_clear');
          if (this.progress.summitedMountains.length >= 3) this.unlockAchievement('three_summits');
          if (this.progress.summitedMountains.length >= 5) this.unlockAchievement('five_summits');
          if (this.progress.summitedMountains.length >= 10) this.unlockAchievement('all_ten');
          saveProgress(this.progress);
        }
      }
    }

    // Ambience soundscape
    const altRatio = THREE.MathUtils.clamp(this.playerY / Math.max(1, this.mountain.peakHeight), 0, 1);
    this.audio.updateAmbience(dt, altRatio, this.weather, phase === 'malam', nearFire, this.totalAnimTime);

    // Smooth Camera Follow
    this.updateCameraRig(dt);
  }

  private animateHiker(dt: number, wantsRun: boolean): void {
    const rig = this.playerRig;
    if (!rig) return;

    rig.root.position.set(this.playerX, this.playerY, this.playerZ);
    rig.root.rotation.y = this.playerYaw;
    rig.root.visible = this.settings.cameraMode === 'third';

    if (this.currentSpeed > 0.35 && this.isGrounded) {
      this.walkCycle += dt * (wantsRun ? 11.5 : 7.6);
      const s = Math.sin(this.walkCycle);
      if (Math.sign(s) !== this.lastStepSign && Math.abs(s) > 0.5) {
        this.lastStepSign = Math.sign(s);
        this.audio.playFootstep(wantsRun);
      }
      const amp = wantsRun ? 0.68 : this.actionState === 'climb' ? 0.62 : 0.44;
      rig.leftLeg.rotation.x = s * amp;
      rig.rightLeg.rotation.x = -s * amp;
      rig.leftArm.rotation.x = -s * amp * 0.72;
      rig.rightArm.rotation.x = s * amp * 0.48 - 0.18;
      rig.bodyPivot.position.y = Math.abs(Math.cos(this.walkCycle)) * (wantsRun ? 0.09 : 0.05);
      rig.bodyPivot.rotation.x = this.actionState === 'climb' ? 0.28 : this.actionState === 'hike' ? 0.14 : wantsRun ? 0.12 : 0.03;
    } else if (this.actionState === 'rest') {
      rig.leftLeg.rotation.x = 1.1;
      rig.rightLeg.rotation.x = 1.1;
      rig.leftArm.rotation.x = 0.2;
      rig.rightArm.rotation.x = 0.2;
      rig.bodyPivot.position.y = -0.35;
      rig.bodyPivot.rotation.x = 0.15;
    } else if (this.actionState === 'jump') {
      rig.leftLeg.rotation.x = 0.4;
      rig.rightLeg.rotation.x = -0.35;
      rig.leftArm.rotation.x = -0.6;
      rig.rightArm.rotation.x = -0.6;
      rig.bodyPivot.position.y = 0.05;
    } else {
      // Idle breathing motion
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.1, 10, dt);
      rig.bodyPivot.position.y = Math.sin(this.totalAnimTime * 2.1) * 0.015;
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 8, dt);
    }

    // Flashlight toggle visuals
    const on = this.camp.flashlightOn;
    rig.flashlightLight.intensity = on ? 16 : 0;
    (rig.flashlightLens.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 3.5 : 0;
    (rig.beamCone.material as THREE.MeshBasicMaterial).opacity = on ? 0.11 : 0;
  }

  private updateCameraRig(dt: number): void {
    const k = Math.min(1, 1 - Math.exp(-10 * dt));
    if (this.settings.cameraMode === 'first') {
      const eyeX = this.playerX;
      const eyeY = this.playerY + 1.66;
      const eyeZ = this.playerZ;
      const lookX = eyeX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * 10;
      const lookY = eyeY - Math.sin(this.camPitch) * 10;
      const lookZ = eyeZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * 10;
      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      return;
    }

    const dist = 6.2;
    const targetX = this.playerX;
    const targetY = this.playerY + 2.05;
    const targetZ = this.playerZ;

    let desiredX = targetX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    let desiredY = targetY + Math.sin(this.camPitch) * dist + 0.55;
    let desiredZ = targetZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;

    // Terrain pull-in so camera never clips inside hillside
    const camGround = getTerrainHeight(this.mountain, desiredX, desiredZ) + 0.85;
    if (desiredY < camGround) desiredY = camGround;

    _vec3.set(desiredX, desiredY, desiredZ);
    _vec3b.set(targetX, targetY, targetZ);

    if (dt >= 9) {
      this.currentCamPos.copy(_vec3);
      this.currentCamLook.copy(_vec3b);
    } else {
      this.currentCamPos.lerp(_vec3, k);
      this.currentCamLook.lerp(_vec3b, k);
    }
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);
  }

  private updateAmbientAnimations(dt: number): void {
    const t = this.totalAnimTime;
    const windFactor = this.weather === 'badai' ? 2.4 : this.weather === 'angin' ? 1.8 : 1.0;

    // Flutter Indonesian Merah Putih flags
    for (const flag of this.dynamicFlags) {
      const attr = flag.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const px = attr.getX(i);
        const wave = Math.sin(px * 3.8 - t * 5.2 * windFactor) * 0.1 * (px / 1.4) * windFactor;
        attr.setZ(i, wave);
      }
      attr.needsUpdate = true;
    }

    // Drift crater smoke plumes
    for (const s of this.smokeSprites) {
      s.phase = (s.phase + dt * s.speed) % 1;
      const p = s.phase;
      s.sprite.position.set(
        s.base.x + p * 12 * windFactor + Math.sin(t * 0.6 + p * 6) * 1.4,
        s.base.y + p * 28,
        s.base.z + Math.cos(t * 0.4 + p * 5) * 2.2
      );
      const sc = s.scale * (0.65 + p * 1.5);
      s.sprite.scale.set(sc, sc, 1);
      (s.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.42;
    }

    // Drift sea of clouds gently
    for (const c of this.cloudSprites) {
      c.mesh.position.x = c.baseX + Math.sin(t * 0.05 * c.speed + c.phase) * 9;
      c.mesh.position.z = c.baseZ + Math.cos(t * 0.04 * c.speed + c.phase) * 7;
    }

    // Campfire flicker
    if (this.campfireObj && this.camp.campfireLit) {
      const flick = 0.92 + Math.sin(t * 17) * 0.08 + Math.cos(t * 27) * 0.05;
      this.campfireObj.flameOuter.scale.set(flick, 0.9 + Math.sin(t * 14) * 0.18, flick);
      this.campfireObj.flameInner.scale.set(flick, 0.85 + Math.cos(t * 19) * 0.2, flick);
      this.campfireObj.light.intensity = 8.5 + Math.sin(t * 15) * 2.2;
    }

    // Lake water subtle ripple shimmer
    if (this.waterMesh) {
      this.waterMesh.position.y = (this.mountain.lake?.elevation ?? 12) + 0.04 + Math.sin(t * 1.8) * 0.02;
    }

    // Rain streak simulation centered around player
    if (this.rainLines && this.rainPositions) {
      const raining = this.weather === 'hujan' || this.weather === 'badai';
      this.rainLines.visible = raining;
      if (raining) {
        this.rainLines.position.set(this.playerX, this.playerY, this.playerZ);
        const arr = this.rainPositions;
        const speed = this.weather === 'badai' ? 38 : 26;
        for (let i = 0; i < arr.length; i += 6) {
          arr[i + 1] -= speed * dt;
          arr[i + 4] -= speed * dt;
          if (arr[i + 1] < -4) {
            const ry = 24 + Math.random() * 12;
            arr[i + 1] = ry;
            arr[i + 4] = ry - 1.5;
          }
        }
        (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  }

  private getInteractableHint(): InteractableHint | null {
    const campWp = this.mountain.waypoints.find((w) => w.id === 'camp')!;
    const summitWp = this.mountain.waypoints.find((w) => w.id === 'summit')!;
    const dCamp = Math.hypot(this.playerX - campWp.x, this.playerZ - campWp.z);
    const dSummit = Math.hypot(this.playerX - summitWp.x, this.playerZ - summitWp.z);
    const dLake = this.mountain.lake
      ? Math.hypot(this.playerX - this.mountain.lake.x, this.playerZ - this.mountain.lake.z)
      : 999;

    if (dSummit < 9.5) {
      return {
        id: 'summit_photo',
        label: this.summitPhotoTakenHere ? 'Selesaikan Pendakian' : 'Ambil Foto Puncak',
        key: 'E',
        type: 'photo',
        waypointId: 'summit',
      };
    }
    if (this.camp.tentPlaced && this.camp.tentPos) {
      const dtent = Math.hypot(this.playerX - this.camp.tentPos.x, this.playerZ - this.camp.tentPos.z);
      if (dtent < 4.5) {
        return {
          id: 'sleep_tent',
          label: 'Tidur / Istirahat di Tenda',
          key: 'E',
          type: 'tent',
        };
      }
    }
    if (this.mountain.lake && dLake < this.mountain.lake.radius + 4.5) {
      return {
        id: 'refill_water',
        label: 'Isi Ulang Air Danau',
        key: 'E',
        type: 'water',
      };
    }
    if (dCamp < 10.5 && !this.camp.tentPlaced) {
      return {
        id: 'setup_camp',
        label: 'Dirikan Tenda & Api Unggun',
        key: 'E',
        type: 'camp',
        waypointId: 'camp',
      };
    }
    return null;
  }

  public triggerInteract(): void {
    if (!this.active || this.paused) return;
    const hint = this.getInteractableHint();
    if (!hint) {
      // Allow emergency resting anywhere
      this.camp.isResting = !this.camp.isResting;
      this.showToast(this.camp.isResting ? 'Beristirahat untuk memulihkan stamina.' : 'Melanjutkan pendakian.');
      this.emitHud();
      return;
    }

    if (hint.type === 'photo') {
      if (!this.summitPhotoTakenHere) {
        this.takePhoto();
      } else {
        this.endingReason = 'victory';
        this.endingMessage = `Pendakian ${this.mountain.name} (${this.mountain.elevationMeters.toLocaleString('id-ID')} mdpl) berhasil diselesaikan!`;
        this.audio.playSummitFanfare();
        this.emitHud();
      }
    } else if (hint.type === 'camp') {
      this.placeTentAndFire();
    } else if (hint.type === 'tent') {
      this.sleepUntilMorning();
    } else if (hint.type === 'water') {
      const water = this.inventory.find((i) => i.id === 'water');
      if (water) {
        water.quantity = Math.min(5, water.quantity + 1);
      }
      this.stats.thirst = 100;
      this.audio.playMissionComplete();
      this.showToast('Botol air diisi ulang dari danau pegunungan (+1 Air, Hidrasi Penuh).');
      this.callbacks.onInventoryUpdate([...this.inventory]);
      this.emitHud();
    }
  }

  public placeTentAndFire(): void {
    const campX = this.playerX + Math.sin(this.playerYaw) * -2.8;
    const campZ = this.playerZ + Math.cos(this.playerYaw) * -2.8;
    const campY = getTerrainHeight(this.mountain, campX, campZ);

    if (!this.tentObject) {
      this.tentObject = buildTentModel(!this.isSoftwareGl);
      this.worldGroup.add(this.tentObject);
    }
    this.tentObject.position.set(campX, campY, campZ);
    this.tentObject.rotation.y = this.playerYaw;
    this.camp.tentPlaced = true;
    this.camp.tentPos = { x: campX, z: campZ };

    const fireX = campX + 2.2;
    const fireZ = campZ + 0.8;
    const fireY = getTerrainHeight(this.mountain, fireX, fireZ);
    if (!this.campfireObj) {
      this.campfireObj = buildCampfireModel();
      this.worldGroup.add(this.campfireObj.group);
    }
    this.campfireObj.group.position.set(fireX, fireY, fireZ);
    this.camp.campfireLit = true;
    this.camp.campfirePos = { x: fireX, z: fireZ };

    this.completeMission('tent');
    this.unlockAchievement('first_camp');
    this.audio.playMissionComplete();
    this.showToast('Tenda didirikan dan api unggun dinyalakan!');
    this.emitHud();
  }

  public sleepUntilMorning(): void {
    this.camp.isSleeping = true;
    this.stats.stamina = 100;
    this.stats.fatigue = 0;
    this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 35);
    this.timeOfDay = 5.4; // Beautiful golden sunrise!
    this.survivedNightHere = true;
    this.completeMission('night');
    this.progress.nightsSurvived += 1;
    this.unlockAchievement('storm_survivor');
    saveProgress(this.progress);
    window.setTimeout(() => {
      this.camp.isSleeping = false;
    }, 600);
    this.audio.playMissionComplete();
    this.showToast('Kamu tidur nyenyak hingga fajar menyingsing (Sunrise 05:24).');
    this.emitHud();
  }

  public takePhoto(): void {
    this.photoFlashTimer = 0.25;
    this.audio.playPhotoShutter();
    this.progress.photosTaken += 1;
    const summit = this.mountain.waypoints.find((w) => w.id === 'summit')!;
    const dSummit = Math.hypot(this.playerX - summit.x, this.playerZ - summit.z);
    if (dSummit < 14) {
      this.summitPhotoTakenHere = true;
      this.completeMission('photo');
      this.unlockAchievement('photographer');
      this.showToast(`Foto Puncak ${this.mountain.name} berhasil disimpan! Tekan E untuk selesai.`);
    } else {
      this.showToast('Foto panorama gunung berhasil diambil!');
    }
    saveProgress(this.progress);
    this.emitHud();
  }

  public useItem(itemId: string): void {
    const res = applyInventoryItem(this.stats, this.inventory, itemId);
    if (res.special === 'tent') {
      this.placeTentAndFire();
      return;
    }
    if (res.special === 'fire') {
      this.placeTentAndFire();
      return;
    }
    if (res.special === 'flashlight') {
      this.toggleFlashlight();
      return;
    }
    this.stats = res.stats;
    this.inventory = res.items;
    this.audio.playUiClick();
    this.showToast(res.message);
    this.callbacks.onInventoryUpdate([...this.inventory]);
    this.emitHud();
  }

  public toggleCamera(): void {
    this.settings.cameraMode = this.settings.cameraMode === 'third' ? 'first' : 'third';
    this.audio.playUiClick();
    this.showToast(this.settings.cameraMode === 'first' ? 'Kamera: First Person' : 'Kamera: Third Person');
    this.emitHud();
  }

  public toggleFlashlight(): void {
    this.camp.flashlightOn = !this.camp.flashlightOn;
    this.audio.playUiClick();
    this.showToast(this.camp.flashlightOn ? 'Senter dinyalakan' : 'Senter dimatikan');
    this.emitHud();
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (active) {
      this.keys.clear();
      this.lastFrameMs = performance.now();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.keys.clear();
  }

  public setCharacter(charId: string): void {
    const next = CHARACTERS.find((c) => c.id === charId);
    if (!next) return;
    this.character = next;
    // Rebuild hiker rig cleanly in place
    if (this.playerRig) {
      this.worldGroup.remove(this.playerRig.root);
    }
    this.playerRig = buildHikerRig(this.character, !this.isSoftwareGl);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.worldGroup.add(this.playerRig.root);
    this.emitHud();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.setVolume(next.audioVolume, next.muted);
    if (next.weatherOverride !== 'auto') {
      this.weather = next.weatherOverride;
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = next.graphicsQuality === 'tinggi' || next.graphicsQuality === 'ultra';
    }
    this.emitHud();
  }

  public setTimeOfDay(hour: number): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.emitHud();
  }

  public setVirtualInput(x: number, y: number, sprint: boolean): void {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
    this.virtualSprint = sprint;
  }

  public triggerJump(): void {
    this.jumpBufferTimer = 0.14;
  }

  public teleportToWaypoint(wpId: WaypointDef['id']): void {
    const wp = this.mountain.waypoints.find((w) => w.id === wpId);
    if (!wp) return;
    this.playerX = wp.x;
    this.playerZ = wp.z;
    this.playerY = getTerrainHeight(this.mountain, wp.x, wp.z);
    this.playerVy = 0;
    this.isGrounded = true;
    this.snapCameraImmediate();
    this.showToast(`Berpindah ke ${wp.label}`);
    this.emitHud();
  }

  public resetRun(): void {
    this.loadMountainWorld(this.mountain.id, true);
  }

  private completeMission(id: string): void {
    const m = this.missions.find((x) => x.id === id);
    if (!m || m.completed) return;
    m.completed = true;
    const res = addXp(this.progress, m.xpReward);
    this.progress = res.progress;
    this.audio.playMissionComplete();
    this.showToast(
      res.leveledUp
        ? `Misi selesai: ${m.title}! Level Up ke Lv. ${this.progress.level}!`
        : `Misi selesai: ${m.title} (+${m.xpReward} XP)`
    );
    saveProgress(this.progress);
  }

  private unlockAchievement(id: string): void {
    if (this.progress.unlockedAchievements.includes(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    this.progress.unlockedAchievements.push(id);
    const res = addXp(this.progress, def.xpReward);
    this.progress = res.progress;
    saveProgress(this.progress);
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.2;
  }

  private buildSnapshot(): HudSnapshot {
    const activeMission = this.missions.find((m) => !m.completed) ?? null;
    const nextWp =
      (activeMission?.targetWaypoint
        ? this.mountain.waypoints.find((w) => w.id === activeMission.targetWaypoint)
        : null) ?? this.mountain.waypoints.find((w) => w.id === 'summit') ?? null;

    const distM = nextWp ? Math.round(Math.hypot(this.playerX - nextWp.x, this.playerZ - nextWp.z) * 14) : 0;
    const bearDeg = nextWp ? bearingDegrees(this.playerX, this.playerZ, nextWp.x, nextWp.z) : 0;
    const campWp = this.mountain.waypoints.find((w) => w.id === 'camp')!;
    const inSafeCamp = Math.hypot(this.playerX - campWp.x, this.playerZ - campWp.z) < 12;
    const nearWater = this.mountain.lake
      ? Math.hypot(this.playerX - this.mountain.lake.x, this.playerZ - this.mountain.lake.z) < this.mountain.lake.radius + 5
      : false;

    return {
      mountainId: this.mountain.id,
      stats: { ...this.stats },
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      timePhase: getTimePhase(this.timeOfDay),
      cameraMode: this.settings.cameraMode,
      camp: { ...this.camp },
      player: {
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        yaw: this.playerYaw,
        speed: this.currentSpeed,
        actionState: this.actionState,
      },
      activeMission,
      missions: this.missions.map((m) => ({ ...m })),
      nextWaypoint: nextWp,
      nextWaypointDistanceM: distM,
      nextWaypointBearingDeg: bearDeg,
      interactHint: this.getInteractableHint(),
      elapsedSec: this.elapsedSec,
      distanceHikedKm: this.distanceHikedKm,
      photoFlash: this.photoFlashTimer > 0,
      toastMessage: this.toastMessage,
      endingReason: this.endingReason,
      endingMessage: this.endingMessage,
      inSafeCampZone: inSafeCamp,
      nearWater,
      progress: { ...this.progress },
      nightTimerSec: this.nightTimerSec,
      survivedNightHere: this.survivedNightHere,
      summitPhotoTakenHere: this.summitPhotoTakenHere,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildSnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearWorldGroup();
    this.terrainMaps.map.dispose();
    this.terrainMaps.bumpMap.dispose();
    this.terrainMaps.roughnessMap.dispose();
    this.rockBump.dispose();
    this.smokeTex.dispose();
    this.godRayTex.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
