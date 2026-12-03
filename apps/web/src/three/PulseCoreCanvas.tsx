import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ACCENT_THEMES, type AccentThemeId, type GraphicsMode } from '@pulsechat/shared';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import { attachWebGLContextHandlers, disposeObjectResources } from './disposeUtils';

interface PulseCoreSceneProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  paused: boolean;
}

const _dummy = new THREE.Object3D();

function buildFibonacciSphere(count: number, radius: number): THREE.Vector3[] {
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
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const linesRef = useRef<THREE.LineSegments>(null);

  const nodeCount = quality === 'high' ? 76 : 40;
  const radius = 2.35;
  const threshold = quality === 'high' ? 1.55 : 1.95;

  const { points, linePositions } = useMemo(() => {
    const pts = buildFibonacciSphere(nodeCount, radius);
    const segments: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if (pts[i].distanceTo(pts[j]) < threshold) {
          segments.push(
            pts[i].x,
            pts[i].y,
            pts[i].z,
            pts[j].x,
            pts[j].y,
            pts[j].z,
          );
        }
      }
    }
    return {
      points: pts,
      linePositions: new Float32Array(segments),
    };
  }, [nodeCount, threshold]);

  const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    points.forEach((pt, idx) => {
      _dummy.position.copy(pt);
      const scale = 0.75 + (idx % 3) * 0.25;
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [points]);

  useEffect(() => {
    return () => {
      disposeObjectResources(groupRef.current);
    };
  }, []);

  useFrame((state, delta) => {
    if (paused || !groupRef.current) return;
    const dt = Math.min(delta, 0.08);
    const targetRotX = pointerRef.current.y * 0.32;
    const targetRotY = state.clock.elapsedTime * 0.14 + pointerRef.current.x * 0.45;
    const factor = 1 - Math.exp(-dt * 4);
    groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * factor;
    groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * factor;
  });

  const fogColor = isDark ? '#07090F' : '#F3F6FC';

  return (
    <>
      <color attach="background" args={[fogColor]} />
      <fogExp2 attach="fog" args={[fogColor, 0.11]} />
      <ambientLight intensity={0.7} />
      <pointLight position={[5, 4, 5]} intensity={1.8} color={theme.primaryHex} />
      <pointLight position={[-4, -3, -4]} intensity={1.1} color={theme.secondaryHex} />

      <group ref={groupRef}>
        <instancedMesh ref={instancedRef} args={[undefined, undefined, nodeCount]}>
          <icosahedronGeometry args={[0.048, 1]} />
          <meshStandardMaterial
            color={theme.primaryHex}
            emissive={theme.secondaryHex}
            emissiveIntensity={isDark ? 1.4 : 0.75}
            roughness={0.25}
          />
        </instancedMesh>

        <lineSegments ref={linesRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[linePositions, 3]}
            />
          </bufferGeometry>
          <lineBasicMaterial
            color={theme.secondaryHex}
            transparent
            opacity={isDark ? 0.26 : 0.22}
          />
        </lineSegments>

        <mesh>
          <icosahedronGeometry args={[1.05, 1]} />
          <meshStandardMaterial
            color={theme.primaryHex}
            emissive={theme.primaryHex}
            emissiveIntensity={0.35}
            wireframe
            transparent
            opacity={isDark ? 0.18 : 0.14}
          />
        </mesh>
      </group>
    </>
  );
};

interface PulseCoreCanvasProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  onFallback: () => void;
}

const PulseCoreCanvas: React.FC<PulseCoreCanvasProps> = ({
  accentTheme,
  isDark,
  quality,
  onFallback,
}) => {
  const hidden = useDocumentHidden();
  const reduced = useReducedMotion();
  const pointerRef = useRef({ x: 0, y: 0 });
  const [cleanupFn, setCleanupFn] = useState<(() => void) | null>(null);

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
      cleanupFn?.();
    };
  }, [cleanupFn]);

  const paused = hidden || reduced;

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: [0, 0, 6.2], fov: 45, near: 0.1, far: 30 }}
      dpr={quality === 'high' ? [1, 1.5] : 1}
      frameloop={paused ? 'never' : 'always'}
      gl={{
        antialias: quality === 'high',
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        const detach = attachWebGLContextHandlers(gl, onFallback);
        setCleanupFn(() => detach);
      }}
    >
      <PulseCoreNetwork
        accentTheme={accentTheme}
        isDark={isDark}
        quality={quality}
        pointerRef={pointerRef}
        paused={paused}
      />
    </Canvas>
  );
};

export default PulseCoreCanvas;
