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

// 6 bang mau da sac chuyen tiep theo 6 chang cuon
const BIOME_PALETTES = [
  { a: '#4f46e5', b: '#06b6d4', c: '#ec4899' }, // 01: Electric Indigo + Cyan + Pink
  { a: '#2563eb', b: '#14b8a6', c: '#38bdf8' }, // 02: Deep Azure + Teal + Sky
  { a: '#10b981', b: '#f59e0b', c: '#0ea5e9' }, // 03: Emerald + Solar Gold + Aqua
  { a: '#f97316', b: '#f43f5e', c: '#8b5cf6' }, // 04: Sunset Coral + Rose + Violet
  { a: '#d946ef', b: '#eab308', c: '#06b6d4' }, // 05: Neon Magenta + Yellow + Cyan
  { a: '#6366f1', b: '#10b981', c: '#ec4899' }, // 06: Prismatic Finale
] as const;

const INSTANCE_PALETTE = [
  new THREE.Color('#22d3ee'),
  new THREE.Color('#a855f7'),
  new THREE.Color('#f43f5e'),
  new THREE.Color('#10b981'),
  new THREE.Color('#f59e0b'),
  new THREE.Color('#38bdf8'),
];

const PRISM_BG_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const PRISM_BG_FRAGMENT = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uProgress;
  uniform float uVelocity;
  uniform float uIsDark;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime * 0.22 + uProgress * 3.4;

    float n1 = noise(uv * 2.4 + vec2(t * 0.45, -t * 0.35));
    float n2 = noise(uv * 3.6 - vec2(t * 0.3, t * 0.5) + n1 * 0.9);

    float bandA = smoothstep(0.1, 0.9, sin(uv.x * 3.2 + uv.y * 1.4 + n1 * 2.1 + t) * 0.5 + 0.5);
    float bandB = smoothstep(0.15, 0.88, cos(uv.y * 3.0 - uv.x * 1.7 + n2 * 2.0 - t * 0.8) * 0.5 + 0.5);

    vec3 grad = mix(uColorA, uColorB, bandA);
    grad = mix(grad, uColorC, bandB * 0.72);

    // Giu nen du do sau de chu va card luon doc ro rang
    vec3 baseDark = vec3(0.045, 0.055, 0.11);
    vec3 baseLight = vec3(0.92, 0.95, 0.99);
    vec3 base = mix(baseLight, baseDark, uIsDark);

    float intensity = uIsDark > 0.5 ? 0.56 : 0.34;
    intensity += clamp(abs(uVelocity) * 0.25, 0.0, 0.14);

    float radial = 1.0 - smoothstep(0.05, 1.05, length(uv - vec2(0.5, 0.5)));
    vec3 col = mix(base, grad, clamp((0.35 + radial * 0.65) * intensity, 0.0, 0.82));

    gl_FragColor = vec4(col, 1.0);
  }
`;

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

type KeyframeAnchor = readonly [number, number];

function sampleKeyframedValue(p: number, anchors: ReadonlyArray<KeyframeAnchor>): number {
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

// 6 moc camera chuyển hướng từ nhiều góc độ kiểu Oryzo.ai:
// 0.0 Tiến sâu -> 0.2 Quét Phải-Trái -> 0.4 Bổ nhào Trên-Xuống -> 0.6 Quét Trái-Phải -> 0.8 Ngước Dưới-Lên -> 1.0 Toàn cảnh
const CAM_X_TRACK: KeyframeAnchor[] = [
  [0.0, 0.0],
  [0.2, 3.25],
  [0.4, -0.55],
  [0.6, -3.35],
  [0.8, 1.65],
  [1.0, 0.0],
];

const CAM_Y_TRACK: KeyframeAnchor[] = [
  [0.0, 0.18],
  [0.2, 0.35],
  [0.4, 3.35],
  [0.6, -0.25],
  [0.8, -2.95],
  [1.0, 0.28],
];

const CAM_Z_TRACK: KeyframeAnchor[] = [
  [0.0, 7.6],
  [0.2, 5.1],
  [0.4, 4.9],
  [0.6, 4.4],
  [0.8, 5.0],
  [1.0, 6.2],
];

const RIG_X_TRACK: KeyframeAnchor[] = [
  [0.0, 0.6],
  [0.2, 1.35],
  [0.4, -1.25],
  [0.6, 1.3],
  [0.8, -1.1],
  [1.0, 0.0],
];

const RIG_Y_TRACK: KeyframeAnchor[] = [
  [0.0, 0.1],
  [0.2, 0.05],
  [0.4, -0.15],
  [0.6, 0.05],
  [0.8, 0.25],
  [1.0, 0.55],
];

const CAM_ROLL_TRACK: KeyframeAnchor[] = [
  [0.0, 0.0],
  [0.2, 0.09],
  [0.4, -0.11],
  [0.6, 0.1],
  [0.8, -0.08],
  [1.0, 0.0],
];

const _colorWorkA = new THREE.Color();
const _colorWorkB = new THREE.Color();
const _colorWorkC = new THREE.Color();
const _colorTarget = new THREE.Color();

const OryzoRig: React.FC<OryzoSceneProps> = ({
  accentTheme,
  isDark,
  quality,
  progressRef,
  pointerRef,
  paused,
}) => {
  const sceneGroupRef = useRef<THREE.Group>(null);
  const rigRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const coreMatRef = useRef<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial | null>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const smoothPRef = useRef(0);
  const velocityRef = useRef(0);

  const nodeCount = quality === 'high' ? 84 : 42;
  const points = useMemo(() => buildOrbitalPoints(nodeCount, 2.35), [nodeCount]);
  const accent = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;

  const bgUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVelocity: { value: 0 },
      uIsDark: { value: isDark ? 1.0 : 0.0 },
      uColorA: { value: new THREE.Color(BIOME_PALETTES[0].a) },
      uColorB: { value: new THREE.Color(BIOME_PALETTES[0].b) },
      uColorC: { value: new THREE.Color(BIOME_PALETTES[0].c) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    bgUniforms.uIsDark.value = isDark ? 1.0 : 0.0;
  }, [isDark, bgUniforms]);

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    points.forEach((pt, idx) => {
      _dummy.position.copy(pt);
      _dummy.scale.setScalar(0.7 + (idx % 5) * 0.18);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
      mesh.setColorAt(idx, INSTANCE_PALETTE[idx % INSTANCE_PALETTE.length]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [points]);

  useEffect(() => {
    const root = sceneGroupRef.current;
    return () => {
      disposeObjectResources(root);
    };
  }, []);

  useFrame((state, delta) => {
    if (paused || !rigRef.current) return;
    const dt = Math.min(delta, 0.08);
    const targetP = progressRef.current;
    const prevP = smoothPRef.current;

    const damp = 1 - Math.exp(-dt * 6.8);
    const nextP = prevP + (targetP - prevP) * damp;
    velocityRef.current = (nextP - prevP) / Math.max(dt, 0.001);
    smoothPRef.current = nextP;

    const p = nextP;
    const velTilt = THREE.MathUtils.clamp(velocityRef.current * 0.26, -0.38, 0.38);

    // Noi suy mau shader theo 6 chang cuon da sac
    const scaled = p * (BIOME_PALETTES.length - 1);
    const idx0 = Math.min(BIOME_PALETTES.length - 2, Math.floor(scaled));
    const idx1 = idx0 + 1;
    const localT = scaled - idx0;

    _colorWorkA.set(BIOME_PALETTES[idx0].a).lerp(_colorTarget.set(BIOME_PALETTES[idx1].a), localT);
    bgUniforms.uColorA.value.copy(_colorWorkA);

    _colorWorkB.set(BIOME_PALETTES[idx0].b).lerp(_colorTarget.set(BIOME_PALETTES[idx1].b), localT);
    bgUniforms.uColorB.value.copy(_colorWorkB);

    _colorWorkC.set(BIOME_PALETTES[idx0].c).lerp(_colorTarget.set(BIOME_PALETTES[idx1].c), localT);
    bgUniforms.uColorC.value.copy(_colorWorkC);

    bgUniforms.uTime.value += dt;
    bgUniforms.uProgress.value = p;
    bgUniforms.uVelocity.value = velocityRef.current;

    if (coreMatRef.current) {
      coreMatRef.current.color.lerp(_colorWorkA, 0.12);
      coreMatRef.current.emissive.lerp(_colorWorkB, 0.12);
    }

    // Chuyen huong camera da chieu
    const isCompact = state.size.width < 900;
    const targetRigX = isCompact ? 0 : sampleKeyframedValue(p, RIG_X_TRACK);
    const targetRigY = isCompact ? 0.55 : sampleKeyframedValue(p, RIG_Y_TRACK);

    rigRef.current.position.x += (targetRigX - rigRef.current.position.x) * damp;
    rigRef.current.position.y += (targetRigY - rigRef.current.position.y) * damp;

    const camX =
      sampleKeyframedValue(p, CAM_X_TRACK) + pointerRef.current.x * 0.42;
    const camY =
      sampleKeyframedValue(p, CAM_Y_TRACK) + pointerRef.current.y * 0.26;
    const camZ = sampleKeyframedValue(p, CAM_Z_TRACK);

    state.camera.position.x += (camX - state.camera.position.x) * damp;
    state.camera.position.y += (camY - state.camera.position.y) * damp;
    state.camera.position.z += (camZ - state.camera.position.z) * damp;
    state.camera.lookAt(
      rigRef.current.position.x * 0.42,
      rigRef.current.position.y * 0.42,
      0,
    );
    state.camera.rotation.z +=
      sampleKeyframedValue(p, CAM_ROLL_TRACK) + velTilt * 0.14;

    rigRef.current.rotation.y = p * Math.PI * 3.8 + state.clock.elapsedTime * 0.18;
    rigRef.current.rotation.x = p * Math.PI * 1.1 + velTilt + pointerRef.current.y * 0.25;
    rigRef.current.rotation.z = Math.sin(p * Math.PI * 2.5) * 0.34;

    const spread = Math.sin(p * Math.PI) * 0.45;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = Math.PI / 3 + p * 2.6;
      ring1Ref.current.scale.setScalar(1 + spread * 0.28);
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -p * 3.1 + state.clock.elapsedTime * 0.26;
      ring2Ref.current.scale.setScalar(1 + spread * 0.22);
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.z = p * 2.4 - state.clock.elapsedTime * 0.2;
      ring3Ref.current.scale.setScalar(1 + spread * 0.34);
    }
    if (coreRef.current) {
      const pulse =
        1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.04 + Math.abs(velTilt) * 0.16;
      coreRef.current.scale.setScalar(pulse);
    }
  });

  const segT = quality === 'high' ? 110 : 52;
  const segR = quality === 'high' ? 22 : 12;

  return (
    <group ref={sceneGroupRef}>
      {/* Nen Shader đa sắc chuyển màu theo từng chặng cuộn */}
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={PRISM_BG_VERTEX}
          fragmentShader={PRISM_BG_FRAGMENT}
          uniforms={bgUniforms}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      <hemisphereLight args={['#38bdf8', '#f43f5e', 1.35]} />
      <directionalLight position={[5, 6, 5]} intensity={2.3} color="#ffffff" />
      <pointLight position={[-4, -3, 3]} intensity={2.8} color="#ec4899" />
      <pointLight position={[3, 2, -4]} intensity={2.6} color="#06b6d4" />
      <pointLight position={[0, -4, 2]} intensity={2.1} color="#f59e0b" />

      <group ref={rigRef}>
        <mesh ref={coreRef}>
          <torusKnotGeometry args={[0.82, 0.25, segT, segR]} />
          {quality === 'high' ? (
            <meshPhysicalMaterial
              ref={(m) => {
                coreMatRef.current = m;
              }}
              color={accent.primaryHex}
              emissive={accent.secondaryHex}
              emissiveIntensity={0.32}
              roughness={0.12}
              metalness={0.28}
              clearcoat={1}
              clearcoatRoughness={0.06}
              iridescence={1}
              iridescenceIOR={1.45}
            />
          ) : (
            <meshStandardMaterial
              ref={(m) => {
                coreMatRef.current = m;
              }}
              color={accent.primaryHex}
              emissive={accent.secondaryHex}
              emissiveIntensity={0.3}
              roughness={0.22}
              metalness={0.45}
            />
          )}
        </mesh>

        {/* Vong quy dao da sac: Cyan / Hong Neon / Vang Solar */}
        <mesh ref={ring1Ref}>
          <torusGeometry args={[1.45, 0.024, 12, 96]} />
          <meshStandardMaterial
            color="#22d3ee"
            emissive="#06b6d4"
            emissiveIntensity={0.85}
            roughness={0.18}
            metalness={0.82}
          />
        </mesh>

        <mesh ref={ring2Ref} rotation={[0, 0, Math.PI / 4]}>
          <torusGeometry args={[1.76, 0.018, 10, 96]} />
          <meshStandardMaterial
            color="#f472b6"
            emissive="#ec4899"
            emissiveIntensity={0.75}
            transparent
            opacity={0.85}
          />
        </mesh>

        <mesh ref={ring3Ref} rotation={[Math.PI / 2.5, Math.PI / 5, 0]}>
          <torusGeometry args={[2.06, 0.014, 10, 96]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#f59e0b"
            emissiveIntensity={0.7}
            transparent
            opacity={0.78}
          />
        </mesh>

        {/* Dam may hat phan quang da mau (1 Draw call) */}
        <instancedMesh ref={instancedRef} args={[undefined, undefined, nodeCount]}>
          <octahedronGeometry args={[0.048, 0]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.35}
            roughness={0.2}
            metalness={0.4}
          />
        </instancedMesh>
      </group>
    </group>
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
      camera={{ position: [0, 0.18, 7.6], fov: 44, near: 0.1, far: 30 }}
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
