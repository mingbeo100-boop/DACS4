import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls } from '@react-three/drei';
import type * as THREE from 'three';
import { ACCENT_THEMES, type AccentThemeId, type GraphicsMode } from '@pulsechat/shared';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import { createSpeechBubbleGeometry } from './chatSculptureUtils';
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
  const dotRefs = useRef<Array<THREE.Mesh | null>>([]);
  const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;

  const bubbleMainGeom = useMemo(
    () => createSpeechBubbleGeometry(1.42, 0.98, 0.25, 0.24, 'left'),
    [],
  );
  const bubbleReplyGeom = useMemo(
    () => createSpeechBubbleGeometry(1.12, 0.8, 0.22, 0.18, 'right'),
    [],
  );

  useEffect(() => {
    const group = groupRef.current;
    return () => {
      disposeObjectResources(group);
      bubbleMainGeom.dispose();
      bubbleReplyGeom.dispose();
    };
  }, [bubbleMainGeom, bubbleReplyGeom]);

  useFrame((state, delta) => {
    if (paused || !groupRef.current) return;
    groupRef.current.rotation.y += Math.min(delta, 0.08) * 0.24;

    dotRefs.current.forEach((dot, i) => {
      if (!dot) return;
      const wave = Math.sin(state.clock.elapsedTime * 5 - i * 0.85);
      dot.position.y = 0.06 + Math.max(0, wave) * 0.12;
      dot.scale.setScalar(0.9 + Math.max(0, wave) * 0.24);
    });
  });

  return (
    <>
      <hemisphereLight
        args={[theme.primaryHex, isDark ? '#0b1020' : '#dbe4f5', 1.25]}
      />
      <directionalLight position={[4, 5, 4]} intensity={2.2} color="#ffffff" />
      <directionalLight
        position={[-4, -3, -2]}
        intensity={1.5}
        color={theme.secondaryHex}
      />
      <pointLight position={[2, 3, -3]} intensity={1.8} color={theme.tertiaryHex} />

      <Float
        speed={paused ? 0 : 1.8}
        rotationIntensity={0.35}
        floatIntensity={0.48}
      >
        <group ref={groupRef}>
          <mesh geometry={bubbleMainGeom} position={[-0.18, 0.06, 0.15]}>
            {quality === 'high' ? (
              <meshPhysicalMaterial
                color={theme.primaryHex}
                emissive={theme.secondaryHex}
                emissiveIntensity={isDark ? 0.28 : 0.16}
                roughness={0.14}
                metalness={0.22}
                clearcoat={1}
                clearcoatRoughness={0.08}
                iridescence={0.95}
                iridescenceIOR={1.4}
              />
            ) : (
              <meshStandardMaterial
                color={theme.primaryHex}
                emissive={theme.secondaryHex}
                emissiveIntensity={0.25}
                roughness={0.22}
                metalness={0.4}
              />
            )}
          </mesh>

          {[-0.44, -0.18, 0.08].map((xPos, idx) => (
            <mesh
              key={xPos}
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              position={[xPos, 0.06, 0.36]}
            >
              <sphereGeometry args={[0.085, 16, 16]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#ffffff"
                emissiveIntensity={1.5}
              />
            </mesh>
          ))}

          <mesh geometry={bubbleReplyGeom} position={[0.56, -0.28, -0.22]}>
            <meshStandardMaterial
              color={theme.tertiaryHex}
              emissive={theme.tertiaryHex}
              emissiveIntensity={0.5}
              roughness={0.2}
              metalness={0.38}
            />
          </mesh>

          <mesh rotation={[Math.PI / 3, 0, 0]}>
            <torusGeometry args={[1.55, 0.014, 10, 72]} />
            <meshBasicMaterial
              color={theme.secondaryHex}
              transparent
              opacity={isDark ? 0.5 : 0.35}
            />
          </mesh>

          <mesh rotation={[-Math.PI / 4, Math.PI / 5, 0]}>
            <torusGeometry args={[1.78, 0.01, 8, 72]} />
            <meshBasicMaterial
              color={theme.tertiaryHex}
              transparent
              opacity={isDark ? 0.4 : 0.3}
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
  const detachRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      detachRef.current?.();
      detachRef.current = null;
    };
  }, []);

  const paused = hidden || reduced;

  return (
    <Canvas
      className="h-full w-full cursor-grab active:cursor-grabbing"
      camera={{ position: [0, 0, 4.5], fov: 42, near: 0.1, far: 25 }}
      dpr={quality === 'high' ? [1, 1.5] : 1}
      frameloop={paused ? 'never' : 'always'}
      gl={{
        alpha: true,
        antialias: quality === 'high',
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        detachRef.current?.();
        detachRef.current = attachWebGLContextHandlers(gl, onFallback);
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
