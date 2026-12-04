import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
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
import {
  AURORA_FRAGMENT_SHADER,
  AURORA_VERTEX_SHADER,
} from './shaders/aurora.glsl';

interface PulseCoreSceneProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  paused: boolean;
  pulseTick: number;
}

const _dummy = new THREE.Object3D();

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
  { pos: [-3.1, 1.35, -1.6], rot: [0.08, 0.38, -0.05], border: '#22d3ee' },
  { pos: [3.15, 1.25, -1.4], rot: [0.06, -0.4, 0.06], border: '#10b981' },
  { pos: [-2.95, -1.3, -1.3], rot: [-0.08, 0.34, 0.05], border: '#ec4899' },
  { pos: [3.05, -1.2, -1.5], rot: [-0.06, -0.35, -0.05], border: '#f59e0b' },
];

function buildOrbitalPoints(count: number, radius: number): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    points.push(
      new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius),
    );
  }
  return points;
}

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
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const dotRefs = useRef<Array<THREE.Mesh | null>>([]);
  const [cardTextures, setCardTextures] = useState<THREE.Texture[]>([]);
  const spinBurstRef = useRef(0);

  const nodeCount = quality === 'high' ? 76 : 40;
  const points = useMemo(() => buildOrbitalPoints(nodeCount, 2.75), [nodeCount]);
  const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;

  const bubbleLeftGeom = useMemo(
    () => createSpeechBubbleGeometry(1.42, 0.98, 0.25, 0.22, 'left'),
    [],
  );
  const bubbleRightGeom = useMemo(
    () => createSpeechBubbleGeometry(1.16, 0.82, 0.22, 0.18, 'right'),
    [],
  );

  const bgUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(...theme.primaryRgb) },
      uSecondaryColor: { value: new THREE.Color(...theme.secondaryRgb) },
      uTertiaryColor: { value: new THREE.Color(...theme.tertiaryRgb) },
      uIsDark: { value: isDark ? 1.0 : 0.0 },
      uPulse: { value: 0.3 },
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
    points.forEach((pt, idx) => {
      _dummy.position.copy(pt);
      _dummy.scale.setScalar(0.75 + (idx % 4) * 0.2);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
      mesh.setColorAt(
        idx,
        INTRO_INSTANCE_COLORS[idx % INTRO_INSTANCE_COLORS.length],
      );
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [points]);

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
    bgUniforms.uPulse.value = 1.15;
    spinBurstRef.current = pulseTick % 2 === 0 ? -0.45 : 0.45;
  }, [pulseTick, bgUniforms]);

  useFrame((state, delta) => {
    if (paused || !rigRef.current) return;
    const dt = Math.min(delta, 0.08);
    bgUniforms.uTime.value += dt;
    bgUniforms.uPulse.value = THREE.MathUtils.lerp(
      bgUniforms.uPulse.value,
      0.32,
      1 - Math.exp(-dt * 2.6),
    );
    spinBurstRef.current = THREE.MathUtils.lerp(
      spinBurstRef.current,
      0,
      1 - Math.exp(-dt * 3.2),
    );

    const factor = 1 - Math.exp(-dt * 4);
    const targetRotX = pointerRef.current.y * 0.25;
    const targetRotY =
      Math.sin(state.clock.elapsedTime * 0.32) * 0.35 +
      pointerRef.current.x * 0.42 +
      spinBurstRef.current;
    rigRef.current.rotation.x += (targetRotX - rigRef.current.rotation.x) * factor;
    rigRef.current.rotation.y += (targetRotY - rigRef.current.rotation.y) * factor;

    if (cardsGroupRef.current) {
      cardsGroupRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.8) * 0.12;
      cardsGroupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.2) * 0.08;
    }

    dotRefs.current.forEach((dot, i) => {
      if (!dot) return;
      const wave = Math.sin(state.clock.elapsedTime * 4.8 - i * 0.8);
      dot.position.y = -0.1 + Math.max(0, wave) * 0.12;
      dot.scale.setScalar(0.9 + Math.max(0, wave) * 0.24);
    });
  });

  return (
    <group ref={rootRef}>
      {/* Nen shader da sac dong bo mau Intro */}
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={AURORA_VERTEX_SHADER}
          fragmentShader={AURORA_FRAGMENT_SHADER}
          uniforms={bgUniforms}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      <ambientLight intensity={0.85} />
      <pointLight position={[5, 4, 5]} intensity={2.3} color={theme.primaryHex} />
      <pointLight position={[-4, -3, 3]} intensity={2.0} color={theme.secondaryHex} />
      <pointLight position={[0, 4, -3]} intensity={1.8} color={theme.tertiaryHex} />

      <group ref={rigRef}>
        {/* 4 Khung tranh tinh nang Chat bao quanh form Dang nhap/Dang ky */}
        <group ref={cardsGroupRef}>
          {AUTH_CARD_SLOTS.map((slot, idx) => {
            const tex = cardTextures[idx];
            return (
              <group key={slot.border} position={slot.pos} rotation={slot.rot}>
                <mesh>
                  <planeGeometry args={[1.68, 1.05]} />
                  {tex ? (
                    <meshBasicMaterial
                      map={tex}
                      transparent
                      opacity={isDark ? 0.88 : 0.94}
                      side={THREE.DoubleSide}
                    />
                  ) : (
                    <meshStandardMaterial
                      color={slot.border}
                      emissive={slot.border}
                      emissiveIntensity={0.45}
                      transparent
                      opacity={0.45}
                    />
                  )}
                </mesh>
                <mesh position={[0, 0, -0.02]}>
                  <planeGeometry args={[1.76, 1.13]} />
                  <meshBasicMaterial
                    color={slot.border}
                    transparent
                    opacity={0.55}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            );
          })}
        </group>

        {/* Cap bong bong chat 3D o phia tren va sau */}
        <group position={[0, -0.1, -0.4]}>
          <mesh geometry={bubbleLeftGeom} position={[-0.2, 0, 0.2]}>
            <meshPhysicalMaterial
              color={theme.primaryHex}
              emissive={theme.secondaryHex}
              emissiveIntensity={0.3}
              roughness={0.14}
              metalness={0.25}
              clearcoat={1}
              iridescence={0.9}
            />
          </mesh>

          {[-0.48, -0.2, 0.08].map((xPos, idx) => (
            <mesh
              key={xPos}
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              position={[xPos, -0.1, 0.42]}
            >
              <sphereGeometry args={[0.08, 14, 14]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#ffffff"
                emissiveIntensity={1.4}
              />
            </mesh>
          ))}

          <mesh geometry={bubbleRightGeom} position={[0.65, -0.35, -0.25]}>
            <meshStandardMaterial
              color={theme.tertiaryHex}
              emissive={theme.tertiaryHex}
              emissiveIntensity={0.45}
              roughness={0.2}
              metalness={0.4}
            />
          </mesh>
        </group>

        <instancedMesh ref={instancedRef} args={[undefined, undefined, nodeCount]}>
          <octahedronGeometry args={[0.048, 0]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.35}
            roughness={0.22}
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
