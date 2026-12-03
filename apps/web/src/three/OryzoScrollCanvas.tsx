import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ACCENT_THEMES, type AccentThemeId, type GraphicsMode } from '@pulsechat/shared';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import { attachWebGLContextHandlers, disposeObjectResources } from './disposeUtils';

interface OryzoSceneProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  progressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  paused: boolean;
}

const _dummy = new THREE.Object3D();

function buildOrbitalPoints(count: number, radius: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = golden * i;
    pts.push(
      new THREE.Vector3(
        Math.cos(theta) * r * radius,
        y * radius,
        Math.sin(theta) * r * radius,
      ),
    );
  }
  return pts;
}

function sampleKeyframedValue(
  p: number,
  anchors: ReadonlyArray<readonly [number, number]>,
): number {
  if (p <= anchors[0][0]) return anchors[0][1];
  const last = anchors[anchors.length - 1];
  if (p >= last[0]) return last[1];

  for (let i = 0; i < anchors.length - 1; i++) {
    const [t0, v0] = anchors[i];
    const [t1, v1] = anchors[i + 1];
    if (p >= t0 && p <= t1) {
      const local = (p - t0) / Math.max(t1 - t0, 0.0001);
      const eased = local * local * (3 - 2 * local);
      return THREE.MathUtils.lerp(v0, v1, eased);
    }
  }
  return last[1];
}

// Khop voi 5 chang bo cuc the thong tin: Giua-duoi -> Trai -> Phai -> Trai -> Giua-duoi
const RIG_OFFSET_X_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.25, 1.32],
  [0.5, -1.32],
  [0.75, 1.24],
  [1, 0],
];

const RIG_OFFSET_Y_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.56],
  [0.25, 0.08],
  [0.5, 0.04],
  [0.75, 0.06],
  [1, 0.52],
];

const OryzoRig: React.FC<OryzoSceneProps> = ({
  accentTheme,
  isDark,
  quality,
  progressRef,
  pointerRef,
  paused,
}) => {
  const rigRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const smoothPRef = useRef(0);
  const velocityRef = useRef(0);

  const nodeCount = quality === 'high' ? 68 : 34;
  const points = useMemo(() => buildOrbitalPoints(nodeCount, 2.05), [nodeCount]);
  const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;
  const bgColor = isDark ? '#07090F' : '#F3F6FC';

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    points.forEach((pt, idx) => {
      _dummy.position.copy(pt);
      _dummy.scale.setScalar(0.65 + (idx % 4) * 0.2);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [points]);

  useEffect(() => {
    const rig = rigRef.current;
    return () => {
      disposeObjectResources(rig);
    };
  }, []);

  useFrame((state, delta) => {
    if (paused || !rigRef.current) return;
    const dt = Math.min(delta, 0.08);
    const targetP = progressRef.current;
    const prevP = smoothPRef.current;

    // Quan tinh cuon muot kieu Lusion/Oryzo
    const damp = 1 - Math.exp(-dt * 7.5);
    const nextP = prevP + (targetP - prevP) * damp;
    velocityRef.current = (nextP - prevP) / Math.max(dt, 0.001);
    smoothPRef.current = nextP;

    const p = nextP;
    const velTilt = THREE.MathUtils.clamp(velocityRef.current * 0.26, -0.36, 0.36);

    // Dich chuyen khoi 3D ra vung thoang doi dien the chu de khong bi che khuat
    const isCompactViewport = state.size.width < 768;
    const targetRigX = isCompactViewport
      ? 0
      : sampleKeyframedValue(p, RIG_OFFSET_X_ANCHORS);
    const targetRigY = isCompactViewport
      ? 0.72
      : sampleKeyframedValue(p, RIG_OFFSET_Y_ANCHORS);

    rigRef.current.position.x += (targetRigX - rigRef.current.position.x) * damp;
    rigRef.current.position.y += (targetRigY - rigRef.current.position.y) * damp;

    // Camera Parallax & Z-axis zoom choreography
    const camX = Math.sin(p * Math.PI * 2) * 0.45 + pointerRef.current.x * 0.38;
    const camY = Math.sin(p * Math.PI * 3) * 0.22 + pointerRef.current.y * 0.24;
    const camZ =
      5.6 - Math.sin(p * Math.PI) * 1.65 + (p > 0.8 ? (p - 0.8) * 2.2 : 0);

    state.camera.position.x += (camX - state.camera.position.x) * damp;
    state.camera.position.y += (camY - state.camera.position.y) * damp;
    state.camera.position.z += (camZ - state.camera.position.z) * damp;
    state.camera.lookAt(
      rigRef.current.position.x * 0.25,
      rigRef.current.position.y * 0.25,
      0,
    );

    // Xoay khoi trung tam theo tien trinh cuon + gio tro
    rigRef.current.rotation.y = p * Math.PI * 3.2 + state.clock.elapsedTime * 0.16;
    rigRef.current.rotation.x = p * Math.PI * 0.9 + velTilt + pointerRef.current.y * 0.24;
    rigRef.current.rotation.z = Math.sin(p * Math.PI * 2) * 0.28;

    // Phan tach vong con quay khi vao giua hanh trinh (p ~ 0.2 -> 0.85)
    const spread = Math.sin(p * Math.PI) * 0.48;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = Math.PI / 3 + p * 2.2;
      ring1Ref.current.scale.setScalar(1 + spread * 0.32);
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -p * 2.8 + state.clock.elapsedTime * 0.24;
      ring2Ref.current.scale.setScalar(1 + spread * 0.24);
    }
    if (coreRef.current) {
      const pulseScale =
        1 + Math.sin(state.clock.elapsedTime * 2) * 0.032 + Math.abs(velTilt) * 0.14;
      coreRef.current.scale.setScalar(pulseScale);
    }
  });

  const segT = quality === 'high' ? 110 : 52;
  const segR = quality === 'high' ? 22 : 12;

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fogExp2 attach="fog" args={[bgColor, 0.075]} />

      <hemisphereLight
        args={[theme.primaryHex, isDark ? '#0e1629' : '#d6e2f5', 1.25]}
      />
      <directionalLight position={[5, 6, 5]} intensity={2.4} color="#ffffff" />
      <pointLight position={[-4, -3, 3]} intensity={2.6} color={theme.secondaryHex} />
      <pointLight position={[3, 2, -4]} intensity={2.0} color={theme.primaryHex} />

      <group ref={rigRef}>
        <mesh ref={coreRef}>
          <torusKnotGeometry args={[0.84, 0.26, segT, segR]} />
          {quality === 'high' ? (
            <meshPhysicalMaterial
              color={theme.primaryHex}
              emissive={theme.secondaryHex}
              emissiveIntensity={isDark ? 0.3 : 0.16}
              roughness={0.14}
              metalness={0.28}
              clearcoat={1}
              clearcoatRoughness={0.08}
              iridescence={0.9}
              iridescenceIOR={1.35}
            />
          ) : (
            <meshStandardMaterial
              color={theme.primaryHex}
              emissive={theme.secondaryHex}
              emissiveIntensity={0.25}
              roughness={0.22}
              metalness={0.45}
            />
          )}
        </mesh>

        <mesh ref={ring1Ref}>
          <torusGeometry args={[1.48, 0.022, 12, 96]} />
          <meshStandardMaterial
            color={theme.secondaryHex}
            emissive={theme.primaryHex}
            emissiveIntensity={0.68}
            roughness={0.2}
            metalness={0.8}
          />
        </mesh>

        <mesh ref={ring2Ref} rotation={[0, 0, Math.PI / 4]}>
          <torusGeometry args={[1.76, 0.014, 10, 96]} />
          <meshStandardMaterial
            color={theme.primaryHex}
            emissive={theme.secondaryHex}
            emissiveIntensity={0.52}
            transparent
            opacity={0.78}
          />
        </mesh>

        <instancedMesh ref={instancedRef} args={[undefined, undefined, nodeCount]}>
          <icosahedronGeometry args={[0.036, 1]} />
          <meshStandardMaterial
            color={theme.primaryHex}
            emissive={theme.secondaryHex}
            emissiveIntensity={isDark ? 1.55 : 0.85}
          />
        </instancedMesh>
      </group>
    </>
  );
};

interface OryzoScrollCanvasProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  progressRef: React.MutableRefObject<number>;
  onFallback: () => void;
}

const OryzoScrollCanvas: React.FC<OryzoScrollCanvasProps> = ({
  accentTheme,
  isDark,
  quality,
  progressRef,
  onFallback,
}) => {
  const hidden = useDocumentHidden();
  const reduced = useReducedMotion();
  const pointerRef = useRef({ x: 0, y: 0 });
  const detachRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    return () => {
      detachRef.current?.();
      detachRef.current = null;
    };
  }, []);

  const paused = hidden || reduced;

  return (
    <Canvas
      className="h-full w-full pointer-events-none"
      camera={{ position: [0, 0, 5.6], fov: 44, near: 0.1, far: 30 }}
      dpr={quality === 'high' ? [1, 1.5] : 1}
      frameloop={paused ? 'never' : 'always'}
      gl={{
        antialias: quality === 'high',
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        detachRef.current?.();
        detachRef.current = attachWebGLContextHandlers(gl, onFallback);
      }}
    >
      <OryzoRig
        accentTheme={accentTheme}
        isDark={isDark}
        quality={quality}
        progressRef={progressRef}
        pointerRef={pointerRef}
        paused={paused}
      />
    </Canvas>
  );
};

export default OryzoScrollCanvas;
