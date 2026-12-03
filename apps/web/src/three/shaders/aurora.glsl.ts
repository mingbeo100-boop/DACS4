export const AURORA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const AURORA_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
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
    float t = uTime * 0.16;

    // Domain warp nhe cho dong aurora muot ma khong gay roi mat
    vec2 p = uv * vec2(2.2, 1.6);
    float n1 = noise(p + vec2(t * 0.7, -t * 0.4));
    float n2 = uQuality > 0.75
      ? noise(p * 1.9 - vec2(t * 0.5, t * 0.6) + n1 * 0.8)
      : n1 * 0.65;

    float wave1 = smoothstep(0.18, 0.85, sin(uv.x * 3.1 + n1 * 2.4 + t) * 0.5 + 0.5);
    float wave2 = smoothstep(0.22, 0.9, cos(uv.y * 2.8 - n2 * 2.2 - t * 0.8) * 0.5 + 0.5);

    vec3 baseDark = vec3(0.027, 0.035, 0.059);   // #07090F
    vec3 baseLight = vec3(0.953, 0.965, 0.988);  // #F3F6FC
    vec3 baseColor = mix(baseLight, baseDark, uIsDark);

    vec3 ribbonColor = mix(uPrimaryColor, uSecondaryColor, wave2);

    // Giam cuong do trong Light mode va Dark mode de chu luon doc ro rang
    float glowStrength = uIsDark > 0.5 ? 0.24 : 0.14;
    glowStrength += uPulse * 0.16;

    float radialMask = 1.0 - smoothstep(0.15, 1.05, length(uv - vec2(0.55, 0.45)));
    float aurora = (wave1 * 0.55 + n2 * 0.45) * (0.45 + radialMask * 0.75);

    vec3 finalColor = mix(baseColor, ribbonColor, clamp(aurora * glowStrength, 0.0, 0.55));
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;
