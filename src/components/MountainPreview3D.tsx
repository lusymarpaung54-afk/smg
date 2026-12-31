import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { MountainConfig } from '../game/types';
import { distanceToTrail, getTerrainHeight } from '../game/mountains';

function isSoftwareGlContext(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface MountainPreview3DProps {
  mountain: MountainConfig;
}

export function MountainPreview3D({ mountain }: MountainPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    group?: THREE.Group;
    angle: number;
    dragging: boolean;
    lastX: number;
    isSoft: boolean;
    frameId: number;
    disposed: boolean;
  }>({ angle: 0.7, dragging: false, lastX: 0, isSoft: false, frameId: 0, disposed: false });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const isSoft = isSoftwareGlContext();
    const w = Math.max(240, el.clientWidth || 380);
    const h = Math.max(180, el.clientHeight || 240);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoft, alpha: false });
    renderer.setSize(w, h);
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#13222b');
    scene.fog = new THREE.FogExp2('#182a34', 0.0048);

    const camera = new THREE.PerspectiveCamera(42, w / h, 1, 500);
    const hemi = new THREE.HemisphereLight('#a8d2f4', '#40382e', 1.15);
    const sun = new THREE.DirectionalLight('#ffe4b8', 2.2);
    sun.position.set(90, 95, 60);
    scene.add(hemi, sun);

    const group = new THREE.Group();
    scene.add(group);

    const st = stateRef.current;
    st.renderer = renderer;
    st.scene = scene;
    st.camera = camera;
    st.group = group;
    st.isSoft = isSoft;
    st.disposed = false;

    const renderNow = () => {
      if (st.disposed) return;
      const rad = 148;
      camera.position.set(Math.sin(st.angle) * rad, 78, Math.cos(st.angle) * rad);
      camera.lookAt(0, 14, 0);
      renderer.render(scene, camera);
    };

    const onDown = (e: PointerEvent) => {
      st.dragging = true;
      st.lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!st.dragging) return;
      const dx = e.clientX - st.lastX;
      st.lastX = e.clientX;
      st.angle -= dx * 0.01;
      renderNow();
    };
    const onUp = () => {
      st.dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      if (st.disposed || !el) return;
      const nw = Math.max(200, el.clientWidth);
      const nh = Math.max(150, el.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      renderNow();
    });
    ro.observe(el);

    if (!isSoft) {
      const loop = () => {
        if (st.disposed) return;
        if (!st.dragging) st.angle += 0.0045;
        renderNow();
        st.frameId = requestAnimationFrame(loop);
      };
      st.frameId = requestAnimationFrame(loop);
    }

    return () => {
      st.disposed = true;
      cancelAnimationFrame(st.frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.group || !st.scene || !st.renderer || !st.camera) return;

    // Clear previous terrain preview
    st.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material.dispose();
      }
    });
    st.group.clear();

    const m = mountain;
    const size = m.worldRadius * 1.9;
    const geo = new THREE.PlaneGeometry(size, size, 64, 64);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(m.grassColor);
    const cRock = new THREE.Color(m.rockColor);
    const cScree = new THREE.Color(m.screeColor);
    const cTrail = new THREE.Color('#facc15');
    const cSulfur = new THREE.Color('#d2c557');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(m, x, z);
      pos.setY(i, y);

      const hRatio = THREE.MathUtils.clamp(y / Math.max(1, m.peakHeight), 0, 1);
      tmp.copy(cGrass).lerp(cScree, THREE.MathUtils.smoothstep(hRatio, 0.4, 0.8));
      tmp.lerp(cRock, THREE.MathUtils.smoothstep(hRatio, 0.72, 0.96) * 0.8);
      if (m.hasSulfur && m.craterRadius > 0 && Math.hypot(x, z + (m.id === 'sibayak' ? 6 : 0)) < m.craterRadius * 1.35) {
        tmp.lerp(cSulfur, 0.65);
      }
      if (distanceToTrail(m, x, z) < 2.8) {
        tmp.lerp(cTrail, 0.55);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 })
    );
    st.group.add(mesh);

    // Water plane for lakes
    if (m.lake) {
      const wm = new THREE.Mesh(
        new THREE.CircleGeometry(m.lake.radius * 1.15, 28),
        new THREE.MeshStandardMaterial({ color: m.lake.color, roughness: 0.14, metalness: 0.4 })
      );
      wm.rotation.x = -Math.PI / 2;
      wm.position.set(m.lake.x, m.lake.elevation, m.lake.z);
      st.group.add(wm);
    }

    // Summit marker beacon
    const summit = m.waypoints.find((w) => w.id === 'summit');
    if (summit) {
      const sy = getTerrainHeight(m, summit.x, summit.z);
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 12, 8),
        new THREE.MeshBasicMaterial({ color: '#eab308' })
      );
      pin.position.set(summit.x, sy + 6, summit.z);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(6, 3.6, 0.5),
        new THREE.MeshBasicMaterial({ color: '#dc2626' })
      );
      flag.position.set(summit.x + 3, sy + 10.5, summit.z);
      st.group.add(pin, flag);
    }

    st.scene.background = new THREE.Color(m.skyTint).multiplyScalar(0.38);
    (st.scene.fog as THREE.FogExp2).color.copy(st.scene.background as THREE.Color);

    const rad = 148;
    st.camera.position.set(Math.sin(st.angle) * rad, 78, Math.cos(st.angle) * rad);
    st.camera.lookAt(0, 14, 0);
    st.renderer.render(st.scene, st.camera);
  }, [mountain]);

  return (
    <div
      ref={mountRef}
      className="relative w-full h-56 sm:h-64 rounded-sm overflow-hidden border border-white/15 bg-[#122028] cursor-grab active:cursor-grabbing"
      aria-label={`Preview 3D interaktif ${mountain.name}`}
    >
      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-white/85 text-shadow-hud">
        <span>Preview Terrain 3D · Geser untuk memutar</span>
        <span className="font-mono tabular-nums text-[#facc15]">{mountain.elevationMeters.toLocaleString('id-ID')} mdpl</span>
      </div>
    </div>
  );
}
