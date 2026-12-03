import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ACCENT_THEMES, type AccentThemeId, type GraphicsMode } from '@pulsechat/shared';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import { attachWebGLContextHandlers, disposeObjectResources } from './disposeUtils';
import {
  AURORA_FRAGMENT_SHADER,
  AURORA_VERTEX_SHADER,
} from './shaders/aurora.glsl';

interface AuroraSceneProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  pulseTick: number;
  quality: Exclude<GraphicsMode, 'off'>;
  paused: boolean;
}

const AuroraQuad: React.FC<AuroraSceneProps> = ({
  accentTheme,
  isDark,
  pulseTick,
  quality,
  paused,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const pulseValueRef = useRef(0);
  const lastPulseTickRef = useRef(pulseTick);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(...ACCENT_THEMES.indigo.primaryRgb) },
      uSecondaryColor: { value: new THREE.Color(...ACCENT_THEMES.indigo.secondaryRgb) },
      uTertiaryColor: { value: new THREE.Color(...ACCENT_THEMES.indigo.tertiaryRgb) },
      uIsDark: { value: 1.0 },
      uPulse: { value: 0.0 },
      uQuality: { value: 1.0 },
    }),
    [],
  );

  useEffect(() => {
    const theme = ACCENT_THEMES[accentTheme] ?? ACCENT_THEMES.indigo;
    uniforms.uPrimaryColor.value.setRGB(...theme.primaryRgb);
    uniforms.uSecondaryColor.value.setRGB(...theme.secondaryRgb);
    uniforms.uTertiaryColor.value.setRGB(...theme.tertiaryRgb);
  }, [accentTheme, uniforms]);

  useEffect(() => {
    uniforms.uIsDark.value = isDark ? 1.0 : 0.0;
  }, [isDark, uniforms]);

  useEffect(() => {
    uniforms.uQuality.value = quality === 'high' ? 1.0 : 0.5;
  }, [quality, uniforms]);

  useEffect(() => {
    if (pulseTick !== lastPulseTickRef.current) {
      lastPulseTickRef.current = pulseTick;
      pulseValueRef.current = 1.0;
    }
  }, [pulseTick]);

  useEffect(() => {
    const mesh = meshRef.current;
    return () => {
      disposeObjectResources(mesh);
    };
  }, []);

  useFrame((_, delta) => {
    if (paused) return;
    const clampedDelta = Math.min(delta, 0.1);
    uniforms.uTime.value += clampedDelta;

    if (pulseValueRef.current > 0.002) {
      pulseValueRef.current *= Math.exp(-clampedDelta * 2.4);
      uniforms.uPulse.value = pulseValueRef.current;
    } else if (uniforms.uPulse.value !== 0) {
      pulseValueRef.current = 0;
      uniforms.uPulse.value = 0;
    }
  });

  return (
    <mesh ref={meshRef} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        vertexShader={AURORA_VERTEX_SHADER}
        fragmentShader={AURORA_FRAGMENT_SHADER}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
};

interface AmbientAuroraCanvasProps {
  accentTheme: AccentThemeId;
  isDark: boolean;
  pulseTick: number;
  quality: Exclude<GraphicsMode, 'off'>;
  onFallback: () => void;
}

const AmbientAuroraCanvas: React.FC<AmbientAuroraCanvasProps> = ({
  accentTheme,
  isDark,
  pulseTick,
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
      className="h-full w-full pointer-events-none"
      dpr={quality === 'high' ? [1, 1.25] : 1}
      frameloop={paused ? 'never' : 'always'}
      gl={{
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        detachRef.current?.();
        detachRef.current = attachWebGLContextHandlers(gl, onFallback);
      }}
    >
      <AuroraQuad
        accentTheme={accentTheme}
        isDark={isDark}
        pulseTick={pulseTick}
        quality={quality}
        paused={paused}
      />
    </Canvas>
  );
};

export default AmbientAuroraCanvas;
