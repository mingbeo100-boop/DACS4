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
    float t = uTime * 0.18;

    vec2 p = uv * vec2(2.3, 1.7);
    float n1 = noise(p + vec2(t * 0.7, -t * 0.4));
    float n2 = uQuality > 0.75
      ? noise(p * 1.9 - vec2(t * 0.5, t * 0.6) + n1 * 0.8)
      : n1 * 0.65;

    float wave1 = smoothstep(0.15, 0.88, sin(uv.x * 3.1 + n1 * 2.4 + t) * 0.5 + 0.5);
    float wave2 = smoothstep(0.18, 0.9, cos(uv.y * 2.8 - n2 * 2.2 - t * 0.8) * 0.5 + 0.5);

    vec3 baseDark = vec3(0.038, 0.046, 0.095);
    vec3 baseLight = vec3(0.945, 0.96, 0.992);
    vec3 baseColor = mix(baseLight, baseDark, uIsDark);

    vec3 ribbonColor = mix(uPrimaryColor, uSecondaryColor, wave1);
    ribbonColor = mix(ribbonColor, uTertiaryColor, wave2 * 0.68);

    // Tang sac mau dong bo Intro nhung van giu tuong phan cao cho noi dung chat
    float glowStrength = uIsDark > 0.5 ? 0.36 : 0.22;
    glowStrength += uPulse * 0.22;

    float radialMask = 1.0 - smoothstep(0.1, 1.08, length(uv - vec2(0.52, 0.48)));
    float aurora = (wave1 * 0.5 + n2 * 0.5) * (0.45 + radialMask * 0.75);

    vec3 finalColor = mix(baseColor, ribbonColor, clamp(aurora * glowStrength, 0.0, 0.68));
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;
