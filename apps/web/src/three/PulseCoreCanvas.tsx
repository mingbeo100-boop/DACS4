import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ACCENT_THEMES, type AccentThemeId, type GraphicsMode } from '@pulsechat/shared';
import chatFunGamesImg from '@/assets/intro/chat-fun-games.webp';
import chatHeroImg from '@/assets/intro/chat-hero.webp';
import chatVideoAiImg from '@/assets/intro/chat-video-ai.webp';
import chatVoicePollImg from '@/assets/intro/chat-voice-poll.webp';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import {
  INTRO_INSTANCE_COLORS,
  createSpeechBubbleGeometry,
  loadOwnedTextures,
} from './chatSculptureUtils';
import { attachWebGLContextHandlers, disposeObjectResources } from './disposeUtils';

interface PulseCoreSceneProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  paused: boolean;
  pulseTick: number;
}

const _dummy = new THREE.Object3D();

const PULSECORE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Shader Aurora đa sắc rực rỡ, tránh pha xỉn nâu ở vùng giao màu đối
const PULSECORE_FRAGMENT = /* glsl */ `
  precision mediump float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uTertiaryColor;
  uniform float uIsDark;
  uniform float uPulse;
  uniform float uQuality;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime * 0.15;

    vec2 p = uv * vec2(2.1, 1.6);
    float n1 = noise(p + vec2(t * 0.65, -t * 0.35));
    float n2 = uQuality > 0.75
      ? noise(p * 2.1 - vec2(t * 0.45, t * 0.55) + n1 * 0.85)
      : n1 * 0.65;

    float wave1 = smoothstep(0.12, 0.9, sin(uv.x * 3.4 + uv.y * 1.2 + n1 * 2.5 + t) * 0.5 + 0.5);
    float wave2 = smoothstep(0.14, 0.92, cos(uv.y * 3.1 - uv.x * 1.8 + n2 * 2.4 - t * 0.7) * 0.5 + 0.5);
    float ribbonBand = smoothstep(0.25, 0.85, sin((uv.x - uv.y) * 4.2 + n2 * 2.8 + t * 1.1) * 0.5 + 0.5);

    vec3 baseDark = vec3(0.02, 0.026, 0.075);
    vec3 baseLight = vec3(0.935, 0.955, 0.995);
    vec3 baseColor = mix(baseLight, baseDark, uIsDark);

    // Giu sat color ruc ro, pha qua tim violet nhe de tranh mau bun nau
    vec3 spectralCyan = vec3(0.02, 0.88, 1.0);
    vec3 spectralViolet = vec3(0.56, 0.28, 0.98);
    vec3 spectralMagenta = vec3(0.98, 0.22, 0.62);

    vec3 cA = mix(uPrimaryColor, spectralCyan, 0.32);
    vec3 cB = mix(uSecondaryColor, spectralViolet, 0.35);
    vec3 cC = mix(uTertiaryColor, spectralMagenta, 0.3);

    vec3 auroraHue = mix(cA, cB, wave1);
    auroraHue = mix(auroraHue, cC, wave2 * 0.72);
    auroraHue = mix(auroraHue, mix(spectralCyan, spectralMagenta, ribbonBand), 0.28);

    float distCenter = length((uv - vec2(0.5, 0.5)) * vec2(1.25, 1.0));
    float coreHalo = exp(-distCenter * 2.1) * (0.45 + uPulse * 0.42);
    float fieldMask = (wave1 * 0.45 + wave2 * 0.35 + ribbonBand * 0.2) * (0.55 + (1.0 - smoothstep(0.05, 1.05, distCenter)) * 0.65);

    float mixWeight = clamp(fieldMask * (uIsDark > 0.5 ? 0.56 : 0.34) + coreHalo * (uIsDark > 0.5 ? 0.42 : 0.22), 0.0, 0.86);
    vec3 finalColor = mix(baseColor, auroraHue, mixWeight);

    // Hat bui anh sang tinh van nho nen sau
    float starNoise = pow(hash(floor(uv * 220.0)), 22.0);
    finalColor += vec3(0.75, 0.9, 1.0) * starNoise * (uIsDark > 0.5 ? 0.65 : 0.15);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

const AUTH_CARD_URLS = [
  chatHeroImg,
  chatVoicePollImg,
  chatVideoAiImg,
  chatFunGamesImg,
] as const;

const AUTH_CARD_SLOTS: Array<{
  pos: [number, number, number];
  rot: [number, number, number];
  border: string;
}> = [
  { pos: [-3.25, 1.42, -1.55], rot: [0.1, 0.42, -0.06], border: '#22d3ee' },
  { pos: [3.28, 1.3, -1.35], rot: [0.08, -0.44, 0.06], border: '#10b981' },
  { pos: [-3.08, -1.36, -1.2], rot: [-0.09, 0.36, 0.05], border: '#ec4899' },
  { pos: [3.18, -1.24, -1.45], rot: [-0.07, -0.38, -0.05], border: '#a855f7' },
];

interface OrbNode {
  pos: THREE.Vector3;
  scale: number;
  color: THREE.Color;
}

function buildLayeredOrbs(count: number): OrbNode[] {
  const nodes: OrbNode[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const y = (1 - t * 2) * 3.1;
    const radius = 2.6 + (i % 5) * 0.55;
    const theta = goldenAngle * i;
    const zDepth = Math.sin(theta) * radius - 1.1;
    nodes.push({
      pos: new THREE.Vector3(Math.cos(theta) * radius * 1.45, y, zDepth),
      scale: zDepth > 0 ? 0.045 + (i % 4) * 0.022 : 0.025 + (i % 5) * 0.018,
      color: INTRO_INSTANCE_COLORS[i % INTRO_INSTANCE_COLORS.length],
    });
  }
  return nodes;
}

/**
 * Tao HDR Environment Map thu cong bang PMREMGenerator (khong can tai file HDR mang),
 * giup vat lieu thuy tinh & kim loai phan chieu da sac ruc ro.
 */
function buildProceduralStudioEnv(gl: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#040714');

  const panelGeom = new THREE.PlaneGeometry(6, 3.2);
  const panels: Array<{
    pos: [number, number, number];
    lookAt: [number, number, number];
    color: string;
    boost: number;
  }> = [
    { pos: [0, 5.5, 1], lookAt: [0, 0, 0], color: '#ffffff', boost: 3.4 },
    { pos: [-6, 2.2, 2.5], lookAt: [0, 0, 0], color: '#00f0ff', boost: 4.4 },
    { pos: [6, 1.8, 2.5], lookAt: [0, 0, 0], color: '#ff2e93', boost: 4.4 },
    { pos: [-3.5, -4.5, 2], lookAt: [0, 0, 0], color: '#a855f7', boost: 3.8 },
    { pos: [4.2, -3.8, -2], lookAt: [0, 0, 0], color: '#38bdf8', boost: 3.6 },
    { pos: [0, 1.5, -6], lookAt: [0, 0, 0], color: '#fbbf24', boost: 2.8 },
  ];

  const createdMaterials: THREE.Material[] = [];
  panels.forEach((cfg) => {
    const col = new THREE.Color(cfg.color).multiplyScalar(cfg.boost);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
    });
    createdMaterials.push(mat);
    const mesh = new THREE.Mesh(panelGeom, mat);
    mesh.position.set(...cfg.pos);
    mesh.lookAt(...cfg.lookAt);
    envScene.add(mesh);
  });

  const envRT = pmrem.fromScene(envScene, 0.045);

  panelGeom.dispose();
  createdMaterials.forEach((m) => m.dispose());
  pmrem.dispose();

  return envRT;
}

const StudioEnvironment: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = isDark ? 1.16 : 1.02;
  }, [gl, isDark]);

  useEffect(() => {
    const envRT = buildProceduralStudioEnv(gl);
    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;

    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.45;

    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
      envRT.dispose();
    };
  }, [gl, scene]);

  return null;
};

const PulseCoreNetwork: React.FC<PulseCoreSceneProps> = ({
  accentTheme,
  isDark,
  quality,
  pointerRef,
  paused,
  pulseTick,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const rigRef = useRef<THREE.Group>(null);
  const cardsGroupRef = useRef<THREE.Group>(null);
  const gyroARef = useRef<THREE.Mesh>(null);
  const gyroBRef = useRef<THREE.Mesh>(null);
  const gyroCRef = useRef<THREE.Mesh>(null);
  const crystalGroupRef = useRef<THREE.Group>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const dotRefs = useRef<Array<THREE.Mesh | null>>([]);
  const [cardTextures, setCardTextures] = useState<THREE.Texture[]>([]);
  const spinBurstRef = useRef(0);

  const orbCount = quality === 'high' ? 84 : 42;
  const orbs = useMemo(() => buildLayeredOrbs(orbCount), [orbCount]);
  const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;

  const bubbleLeftGeom = useMemo(
    () => createSpeechBubbleGeometry(1.52, 1.06, 0.28, 0.28, 'left'),
    [],
  );
  const bubbleRightGeom = useMemo(
    () => createSpeechBubbleGeometry(1.22, 0.86, 0.24, 0.22, 'right'),
    [],
  );

  const bgUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(...theme.primaryRgb) },
      uSecondaryColor: { value: new THREE.Color(...theme.secondaryRgb) },
      uTertiaryColor: { value: new THREE.Color(...theme.tertiaryRgb) },
      uIsDark: { value: isDark ? 1.0 : 0.0 },
      uPulse: { value: 0.35 },
      uQuality: { value: quality === 'high' ? 1.0 : 0.5 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    bgUniforms.uPrimaryColor.value.setRGB(...theme.primaryRgb);
    bgUniforms.uSecondaryColor.value.setRGB(...theme.secondaryRgb);
    bgUniforms.uTertiaryColor.value.setRGB(...theme.tertiaryRgb);
    bgUniforms.uIsDark.value = isDark ? 1.0 : 0.0;
    bgUniforms.uQuality.value = quality === 'high' ? 1.0 : 0.5;
  }, [theme, isDark, quality, bgUniforms]);

  useEffect(() => {
    const cancel = loadOwnedTextures(AUTH_CARD_URLS, setCardTextures);
    return cancel;
  }, []);

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    orbs.forEach((orb, idx) => {
      _dummy.position.copy(orb.pos);
      _dummy.scale.setScalar(orb.scale / 0.06);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
      mesh.setColorAt(idx, orb.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [orbs]);

  useEffect(() => {
    const root = rootRef.current;
    return () => {
      disposeObjectResources(root);
      bubbleLeftGeom.dispose();
      bubbleRightGeom.dispose();
    };
  }, [bubbleLeftGeom, bubbleRightGeom]);

  useEffect(() => {
    if (pulseTick === 0) return;
    bgUniforms.uPulse.value = 1.25;
    spinBurstRef.current = pulseTick % 2 === 0 ? -0.55 : 0.55;
  }, [pulseTick, bgUniforms]);

  useFrame((state, delta) => {
    if (paused || !rigRef.current) return;
    const dt = Math.min(delta, 0.08);
    const t = state.clock.elapsedTime;
    bgUniforms.uTime.value += dt;
    bgUniforms.uPulse.value = THREE.MathUtils.lerp(
      bgUniforms.uPulse.value,
      0.35,
      1 - Math.exp(-dt * 2.2),
    );
    spinBurstRef.current = THREE.MathUtils.lerp(
      spinBurstRef.current,
      0,
      1 - Math.exp(-dt * 2.6),
    );

    const factor = 1 - Math.exp(-dt * 3.4);
    const targetRotX = pointerRef.current.y * 0.24;
    const targetRotY =
      Math.sin(t * 0.28) * 0.34 +
      pointerRef.current.x * 0.42 +
      spinBurstRef.current;
    rigRef.current.rotation.x += (targetRotX - rigRef.current.rotation.x) * factor;
    rigRef.current.rotation.y += (targetRotY - rigRef.current.rotation.y) * factor;

    if (crystalGroupRef.current) {
      crystalGroupRef.current.position.y = -0.05 + Math.sin(t * 1.1) * 0.09;
      crystalGroupRef.current.rotation.z = Math.sin(t * 0.7) * 0.045;
    }

    if (gyroARef.current) {
      gyroARef.current.rotation.x = 0.65 + t * 0.26 + spinBurstRef.current * 0.7;
      gyroARef.current.rotation.y = t * 0.34;
    }
    if (gyroBRef.current) {
      gyroBRef.current.rotation.x = -0.55 - t * 0.22;
      gyroBRef.current.rotation.z = 0.4 + t * 0.31 + spinBurstRef.current * 0.9;
    }
    if (gyroCRef.current) {
      gyroCRef.current.rotation.y = -t * 0.24;
      gyroCRef.current.rotation.x = 1.05 + Math.sin(t * 0.4) * 0.2;
    }

    if (cardsGroupRef.current) {
      cardsGroupRef.current.position.y = Math.sin(t * 0.75) * 0.12;
      cardsGroupRef.current.rotation.y = Math.sin(t * 0.22) * 0.09;
    }

    dotRefs.current.forEach((dot, i) => {
      if (!dot) return;
      const wave = Math.sin(t * 3.8 - i * 0.85);
      dot.position.y = -0.06 + Math.max(0, wave) * 0.11;
      dot.scale.setScalar(0.92 + Math.max(0, wave) * 0.26);
    });
  });

  return (
    <group ref={rootRef}>
      {/* Nen shader Aurora da sac khong xau mau bun */}
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={PULSECORE_VERTEX}
          fragmentShader={PULSECORE_FRAGMENT}
          uniforms={bgUniforms}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 6, 5]} intensity={2.2} color="#ffffff" />
      <pointLight position={[5, 3, 4]} intensity={14} distance={16} color={theme.primaryHex} />
      <pointLight position={[-5, -2.5, 3.5]} intensity={14} distance={16} color={theme.secondaryHex} />
      <pointLight position={[0, 4.5, -2]} intensity={12} distance={14} color={theme.tertiaryHex} />

      <group ref={rigRef}>
        {/* 4 The Showcase kính dày 3D thực tế nổi xung quanh */}
        <group ref={cardsGroupRef}>
          {AUTH_CARD_SLOTS.map((slot, idx) => {
            const tex = cardTextures[idx];
            return (
              <group key={slot.border} position={slot.pos} rotation={slot.rot}>
                {/* Khoi kinh day tao chieu sau 3D */}
                <mesh position={[0, 0, -0.04]}>
                  <boxGeometry args={[1.76, 1.12, 0.06]} />
                  <meshPhysicalMaterial
                    color={slot.border}
                    metalness={0.25}
                    roughness={0.14}
                    iridescence={0.95}
                    clearcoat={1}
                    transparent
                    opacity={0.42}
                    envMapIntensity={1.9}
                  />
                </mesh>

                {/* Mat anh chat sac net */}
                <mesh position={[0, 0, 0.005]}>
                  <planeGeometry args={[1.66, 1.02]} />
                  {tex ? (
                    <meshBasicMaterial
                      map={tex}
                      transparent
                      opacity={isDark ? 0.94 : 0.98}
                      side={THREE.DoubleSide}
                    />
                  ) : (
                    <meshStandardMaterial
                      color={slot.border}
                      emissive={slot.border}
                      emissiveIntensity={0.55}
                      transparent
                      opacity={0.55}
                    />
                  )}
                </mesh>

                {/* Vien phat sang manh bao quanh khung kinh */}
                <mesh position={[0, 0, -0.075]}>
                  <planeGeometry args={[1.82, 1.18]} />
                  <meshBasicMaterial
                    color={slot.border}
                    transparent
                    opacity={0.45}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            );
          })}
        </group>

        {/* 3 Vong con quay hologram da sac quay quanh cum trung tam */}
        <mesh ref={gyroARef} position={[0, -0.05, -0.3]}>
          <torusGeometry args={[2.12, 0.022, 16, 120]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#00f0ff"
            emissiveIntensity={0.7}
            metalness={0.85}
            roughness={0.1}
            iridescence={1}
            clearcoat={1}
            envMapIntensity={2.2}
          />
        </mesh>
        <mesh ref={gyroBRef} position={[0, -0.05, -0.35]}>
          <torusGeometry args={[2.52, 0.017, 16, 120]} />
          <meshPhysicalMaterial
            color="#c084fc"
            emissive="#a855f7"
            emissiveIntensity={0.65}
            metalness={0.85}
            roughness={0.12}
            iridescence={1}
            clearcoat={1}
            envMapIntensity={2.1}
          />
        </mesh>
        <mesh ref={gyroCRef} position={[0, -0.05, -0.45]}>
          <torusGeometry args={[2.95, 0.013, 16, 120]} />
          <meshPhysicalMaterial
            color="#f472b6"
            emissive="#ff2e93"
            emissiveIntensity={0.6}
            metalness={0.88}
            roughness={0.1}
            iridescence={1}
            clearcoat={1}
            envMapIntensity={2.1}
          />
        </mesh>

        {/* Cum trung tam: Bong bong thuy tinh khuc xa cau vong + Bong bong kim loai long */}
        <group ref={crystalGroupRef} position={[0, -0.05, -0.25]}>
          <mesh geometry={bubbleLeftGeom} position={[-0.22, 0.06, 0.24]}>
            <meshPhysicalMaterial
              color={theme.primaryHex}
              emissive={theme.secondaryHex}
              emissiveIntensity={0.22}
              roughness={0.05}
              metalness={0.08}
              transmission={quality === 'high' ? 0.68 : 0}
              thickness={1.5}
              ior={1.48}
              clearcoat={1}
              clearcoatRoughness={0.04}
              iridescence={1}
              iridescenceIOR={1.75}
              sheen={0.85}
              sheenColor={theme.tertiaryHex}
              envMapIntensity={2.1}
              transparent={quality !== 'high'}
              opacity={quality === 'high' ? 1 : 0.88}
            />
          </mesh>

          {/* 3 vien ngoc typing phat sang tinh the */}
          {[-0.5, -0.22, 0.06].map((xPos, idx) => (
            <mesh
              key={xPos}
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              position={[xPos, -0.06, 0.56]}
            >
              <sphereGeometry args={[0.082, 20, 20]} />
              <meshPhysicalMaterial
                color="#ffffff"
                emissive="#e0f2fe"
                emissiveIntensity={1.9}
                roughness={0.08}
                clearcoat={1}
                iridescence={0.9}
                envMapIntensity={1.8}
              />
            </mesh>
          ))}

          {/* Bong bong thu 2 dang kim loai long phan chieu da sac */}
          <mesh geometry={bubbleRightGeom} position={[0.68, -0.34, -0.28]}>
            <meshPhysicalMaterial
              color={theme.tertiaryHex}
              emissive={theme.primaryHex}
              emissiveIntensity={0.32}
              roughness={0.1}
              metalness={0.88}
              clearcoat={1}
              clearcoatRoughness={0.05}
              iridescence={1}
              iridescenceIOR={1.85}
              envMapIntensity={2.4}
            />
          </mesh>
        </group>

        {/* Cac hat ngoc phat sang da tang chieu sau 3D */}
        <instancedMesh ref={instancedRef} args={[undefined, undefined, orbCount]}>
          <sphereGeometry args={[0.055, 14, 14]} />
          <meshPhysicalMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.85}
            roughness={0.12}
            metalness={0.4}
            clearcoat={1}
            envMapIntensity={2.0}
          />
        </instancedMesh>
      </group>
    </group>
  );
};

interface PulseCoreCanvasProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  pulseTick?: number;
  onFallback: () => void;
}

const PulseCoreCanvas: React.FC<PulseCoreCanvasProps> = ({
  accentTheme,
  isDark,
  quality,
  pulseTick = 0,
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
      camera={{ position: [0, 0, 6.4], fov: 45, near: 0.1, far: 30 }}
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
      <StudioEnvironment isDark={isDark} />
      <PulseCoreNetwork
        accentTheme={accentTheme}
        isDark={isDark}
        quality={quality}
        pointerRef={pointerRef}
        paused={paused}
        pulseTick={pulseTick}
      />
    </Canvas>
  );
};

export default PulseCoreCanvas;
