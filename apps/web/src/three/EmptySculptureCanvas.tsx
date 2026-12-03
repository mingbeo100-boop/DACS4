import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls } from '@react-three/drei';
import type * as THREE from 'three';
import { ACCENT_THEMES, type AccentThemeId, type GraphicsMode } from '@pulsechat/shared';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import { attachWebGLContextHandlers, disposeObjectResources } from './disposeUtils';

interface SculptureMeshProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  paused: boolean;
}

const SculptureMesh: React.FC<SculptureMeshProps> = ({
  accentTheme,
  isDark,
  quality,
  paused,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;

  useEffect(() => {
    return () => {
      disposeObjectResources(groupRef.current);
    };
  }, []);

  useFrame((_, delta) => {
    if (paused || !groupRef.current) return;
    groupRef.current.rotation.y += Math.min(delta, 0.08) * 0.22;
  });

  const tubularSegments = quality === 'high' ? 110 : 56;
  const radialSegments = quality === 'high' ? 24 : 14;

  return (
    <>
      <hemisphereLight
        args={[theme.primaryHex, isDark ? '#0b1020' : '#dbe4f5', 1.1]}
      />
      <directionalLight position={[4, 5, 4]} intensity={2.2} color="#ffffff" />
      <directionalLight
        position={[-4, -3, -2]}
        intensity={1.3}
        color={theme.secondaryHex}
      />

      <Float
        speed={paused ? 0 : 1.8}
        rotationIntensity={0.4}
        floatIntensity={0.55}
      >
        <group ref={groupRef}>
          <mesh>
            <torusKnotGeometry
              args={[0.92, 0.3, tubularSegments, radialSegments]}
            />
            {quality === 'high' ? (
              <meshPhysicalMaterial
                color={theme.primaryHex}
                emissive={theme.secondaryHex}
                emissiveIntensity={isDark ? 0.22 : 0.12}
                roughness={0.14}
                metalness={0.22}
                clearcoat={1}
                clearcoatRoughness={0.08}
                iridescence={0.85}
                iridescenceIOR={1.35}
              />
            ) : (
              <meshStandardMaterial
                color={theme.primaryHex}
                emissive={theme.secondaryHex}
                emissiveIntensity={0.22}
                roughness={0.22}
                metalness={0.45}
              />
            )}
          </mesh>

          <mesh rotation={[Math.PI / 3, 0, 0]}>
            <torusGeometry args={[1.65, 0.012, 8, 64]} />
            <meshBasicMaterial
              color={theme.secondaryHex}
              transparent
              opacity={isDark ? 0.35 : 0.28}
            />
          </mesh>
        </group>
      </Float>

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        autoRotate={!paused}
        autoRotateSpeed={0.85}
      />
    </>
  );
};

interface EmptySculptureCanvasProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  quality: Exclude<GraphicsMode, 'off'>;
  onFallback: () => void;
}

const EmptySculptureCanvas: React.FC<EmptySculptureCanvasProps> = ({
  accentTheme,
  isDark,
  quality,
  onFallback,
}) => {
  const hidden = useDocumentHidden();
  const reduced = useReducedMotion();
  const [cleanupFn, setCleanupFn] = useState<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupFn?.();
    };
  }, [cleanupFn]);

  const paused = hidden || reduced;

  return (
    <Canvas
      className="h-full w-full cursor-grab active:cursor-grabbing"
      camera={{ position: [0, 0, 4.4], fov: 42, near: 0.1, far: 25 }}
      dpr={quality === 'high' ? [1, 1.5] : 1}
      frameloop={paused ? 'never' : 'always'}
      gl={{
        alpha: true,
        antialias: quality === 'high',
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        const detach = attachWebGLContextHandlers(gl, onFallback);
        setCleanupFn(() => detach);
      }}
    >
      <SculptureMesh
        accentTheme={accentTheme}
        isDark={isDark}
        quality={quality}
        paused={paused}
      />
    </Canvas>
  );
};

export default EmptySculptureCanvas;
