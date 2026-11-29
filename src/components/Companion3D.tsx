import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CompanionState } from '../shared/schemas';

interface Companion3DProps {
  state: CompanionState;
  size: number;
  accentColor: string;
  animationsEnabled: boolean;
}

const STATE_EYE_COLORS: Record<CompanionState, number> = {
  idle: 0x38bdf8,
  listening: 0x22d3ee,
  thinking: 0xf59e0b,
  speaking: 0x34d399,
  warning: 0xf59e0b,
  happy: 0x4ade80,
  error: 0xef4444,
};

export function Companion3D({ state, size, accentColor, animationsEnabled }: Companion3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<CompanionState>(state);
  const animRef = useRef<boolean>(animationsEnabled);
  const accentRef = useRef<string>(accentColor);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    stateRef.current = state;
    renderOnceRef.current?.();
  }, [state]);

  useEffect(() => {
    animRef.current = animationsEnabled;
    renderOnceRef.current?.();
  }, [animationsEnabled]);

  useEffect(() => {
    accentRef.current = accentColor;
    renderOnceRef.current?.();
  }, [accentColor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererInfo = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererInfo);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(size, size);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmremGenerator.dispose();
    }

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
    camera.position.set(0, 0.25, 3.3);
    camera.lookAt(0, 0, 0);

    // 3-point warm/cool studio rig
    const keyLight = new THREE.DirectionalLight(0xfff1e0, isSoftwareGl ? 2.6 : 2.2);
    keyLight.position.set(2.5, 3.2, 3.0);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xbcd7ff, 0x1e293b, isSoftwareGl ? 1.5 : 1.1);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.5);
    rimLight.position.set(-2.5, 1.5, -2.5);
    scene.add(rimLight);

    // Composite 7-part procedural companion character (THREE.Group)
    const companionGroup = new THREE.Group();
    scene.add(companionGroup);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.88,
      roughness: 0.2,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x090d16,
      metalness: 0.15,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.1,
    });

    // 1. Primary sculpted head shell
    const headGeo = new THREE.SphereGeometry(0.76, 28, 24);
    headGeo.scale(1.06, 0.96, 0.92);
    const headMesh = new THREE.Mesh(headGeo, shellMat);
    companionGroup.add(headMesh);

    // 2. Neck pedestal collar
    const collarGeo = new THREE.CylinderGeometry(0.42, 0.56, 0.24, 24);
    const collarMesh = new THREE.Mesh(collarGeo, trimMat);
    collarMesh.position.set(0, -0.74, 0);
    companionGroup.add(collarMesh);

    // 3. Recessed curved glass visor
    const visorGeo = new THREE.SphereGeometry(0.62, 24, 20, 0, Math.PI * 2, 0.35, 1.9);
    visorGeo.scale(1.08, 0.78, 0.55);
    const visorMesh = new THREE.Mesh(visorGeo, visorMat);
    visorMesh.position.set(0, 0.04, 0.36);
    companionGroup.add(visorMesh);

    // 4 & 5. Expressive optical eyes
    const eyeGeo = new THREE.SphereGeometry(0.115, 16, 16);
    eyeGeo.scale(1, 1.1, 0.45);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.23, 0.06, 0.72);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.23, 0.06, 0.72);
    companionGroup.add(leftEye, rightEye);

    // 6. Machined visor bezel ring
    const bezelGeo = new THREE.TorusGeometry(0.56, 0.035, 12, 32);
    bezelGeo.scale(1.12, 0.76, 0.8);
    const bezelMesh = new THREE.Mesh(bezelGeo, trimMat);
    bezelMesh.position.set(0, 0.04, 0.46);
    companionGroup.add(bezelMesh);

    // 7. Orbital halo ring
    const haloGeo = new THREE.TorusGeometry(0.95, 0.025, 10, 36);
    const haloMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentRef.current),
      emissive: new THREE.Color(accentRef.current),
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.25,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.rotation.x = Math.PI * 0.44;
    haloMesh.position.set(0, -0.08, 0);
    companionGroup.add(haloMesh);

    const clock = new THREE.Clock();
    const targetColor = new THREE.Color(0x38bdf8);
    let frameId = 0;
    let disposed = false;

    const applyPoseAndRender = (dt: number, instant = false) => {
      if (disposed) return;
      const t = clock.elapsedTime;
      const activeState = stateRef.current;

      targetColor.setHex(STATE_EYE_COLORS[activeState] ?? 0x38bdf8);
      if (instant) {
        eyeMat.color.copy(targetColor);
        eyeMat.emissive.copy(targetColor);
        haloMat.color.set(accentRef.current);
        haloMat.emissive.set(accentRef.current);
      } else {
        eyeMat.color.lerp(targetColor, Math.min(1, dt * 8));
        eyeMat.emissive.lerp(targetColor, Math.min(1, dt * 8));
      }

      if (animRef.current && !instant) {
        companionGroup.position.y = Math.sin(t * 2.2) * 0.05;
        const targetRotY =
          activeState === 'listening'
            ? -0.22
            : activeState === 'thinking'
              ? Math.sin(t * 1.8) * 0.28
              : Math.sin(t * 0.9) * 0.14;
        const targetRotX = activeState === 'thinking' ? -0.1 : Math.sin(t * 1.2) * 0.05;
        companionGroup.rotation.y = THREE.MathUtils.damp(companionGroup.rotation.y, targetRotY, 5, dt);
        companionGroup.rotation.x = THREE.MathUtils.damp(companionGroup.rotation.x, targetRotX, 5, dt);

        const eyeScaleY =
          activeState === 'speaking'
            ? 0.75 + Math.abs(Math.sin(t * 11)) * 0.5
            : activeState === 'happy'
              ? 0.65
              : 1.0;
        leftEye.scale.y = THREE.MathUtils.damp(leftEye.scale.y, eyeScaleY, 10, dt);
        rightEye.scale.y = THREE.MathUtils.damp(rightEye.scale.y, eyeScaleY, 10, dt);
        haloMesh.rotation.z += dt * (activeState === 'thinking' ? 1.8 : 0.45);
      } else {
        companionGroup.rotation.y = activeState === 'listening' ? -0.2 : 0.15;
        companionGroup.rotation.x = activeState === 'thinking' ? -0.1 : 0.04;
      }

      renderer.render(scene, camera);
    };

    renderOnceRef.current = () => {
      if (isSoftwareGl && !disposed) {
        applyPoseAndRender(0.016, true);
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      applyPoseAndRender(dt, false);
      frameId = requestAnimationFrame(tick);
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    if (isSoftwareGl) {
      applyPoseAndRender(0.016, true);
    } else {
      tick();
    }

    return () => {
      disposed = true;
      renderOnceRef.current = null;
      cancelAnimationFrame(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      headGeo.dispose();
      collarGeo.dispose();
      visorGeo.dispose();
      eyeGeo.dispose();
      bezelGeo.dispose();
      haloGeo.dispose();
      shellMat.dispose();
      trimMat.dispose();
      visorMat.dispose();
      eyeMat.dispose();
      haloMat.dispose();
      envTarget?.dispose();
      renderer.dispose();
    };
  }, [size]);

  if (webglUnavailable) {
    return (
      <div
        data-testid="nexa-3d-canvas"
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-full bg-slate-800 text-sky-400 text-xs font-semibold select-none"
      >
        3D
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="nexa-3d-canvas"
      style={{ width: size, height: size }}
      className="pointer-events-none select-none"
    />
  );
}
