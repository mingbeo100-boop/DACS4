export const QUAD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 1. Ping-Pong Pointer Fluid / Paint Trail voi Curl Noise & Dissipation
export const FLUID_TRAIL_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D u_prevTrail;
  uniform vec2 u_pointer;
  uniform vec2 u_pointerVel;
  uniform float u_aspect;
  uniform float u_time;
  uniform float u_dissipation;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

  vec2 curlVelocity(vec2 p) {
    float eps = 0.015;
    float n1 = noise(p + vec2(0.0, eps));
    float n2 = noise(p - vec2(0.0, eps));
    float a = (n1 - n2) / (2.0 * eps);
    float n3 = noise(p + vec2(eps, 0.0));
    float n4 = noise(p - vec2(eps, 0.0));
    float b = (n3 - n4) / (2.0 * eps);
    return vec2(a, -b);
  }

  void main() {
    vec2 curl = curlVelocity(vUv * 4.5 + vec2(u_time * 0.25, -u_time * 0.18));
    vec2 advectUv = clamp(vUv - curl * 0.0042 - u_pointerVel * 0.035, 0.0, 1.0);
    vec4 prev = texture2D(u_prevTrail, advectUv) * u_dissipation;

    vec2 delta = (vUv - u_pointer) * vec2(u_aspect, 1.0);
    float dist = length(delta);
    float speed = clamp(length(u_pointerVel) * 18.0, 0.0, 1.2);
    float radius = 0.065 + speed * 0.04;
    float splat = smoothstep(radius, 0.0, dist) * (0.28 + speed * 0.65);

    float energy = clamp(prev.r + splat, 0.0, 1.0);
    vec2 flowDir = mix(prev.gb, normalize(u_pointerVel + curl * 0.2 + vec2(0.0001)) * 0.5 + 0.5, splat);

    gl_FragColor = vec4(energy, flowDir, 1.0);
  }
`;

// 2. Background Morph + Gobo Lighting + Peel Transition (#100904 -> #FFEDD7) + Blue-Noise Dithering
export const BACKGROUND_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform float u_time;
  uniform float u_scrollProgress;
  uniform vec2 u_resolution;
  uniform vec2 u_pointer;
  uniform vec3 u_clearColor;
  uniform vec3 u_bgColor0;
  uniform vec3 u_bgColor1;
  uniform float u_peelProgress;
  uniform float u_thermalMix;
  uniform float u_temperature;
  uniform sampler2D u_fluidTrail;

  // Blue-noise style interleaved gradient noise triet tieu color banding tren nen toi
  float interleavedGradientNoise(vec2 coord) {
    vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
    return fract(magic.z * fract(dot(coord, magic.xy)));
  }

  void main() {
    vec2 uv = vUv;
    vec2 centered = (uv - 0.5) * vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);

    // Gobo Lighting: vet nang xien kien truc trong nua dau toi (0% -> 45%)
    vec2 goboCoord = uv + u_pointer * 0.035;
    float slat = sin((goboCoord.x * 0.85 - goboCoord.y * 0.65) * 22.0 + u_scrollProgress * 4.0);
    float goboBeam = smoothstep(-0.15, 0.72, slat) * (1.0 - smoothstep(0.15, 0.95, length(centered - vec2(-0.1, 0.12))));
    float goboStrength = (1.0 - smoothstep(0.32, 0.56, u_scrollProgress)) * 0.34;

    vec3 darkCanvas = mix(u_clearColor, u_bgColor0, smoothstep(0.15, 0.95, uv.y));
    darkCanvas = mix(darkCanvas, u_bgColor1, clamp(goboBeam * goboStrength, 0.0, 0.7));

    // Thermal backdrop tint o phan doan 46% - 55%
    float tempNorm = clamp(log(max(u_temperature, 0.1)) / log(10.0) * 0.5 + 0.5, 0.0, 1.0);
    vec3 thermalBg = mix(vec3(0.09, 0.04, 0.22), vec3(0.32, 0.08, 0.03), tempNorm);
    darkCanvas = mix(darkCanvas, thermalBg, u_thermalMix * 0.78);

    // Fluid trail glow tu con tro chuot
    vec4 fluid = texture2D(u_fluidTrail, uv);
    vec3 fluidColor = mix(vec3(0.863, 0.314, 0.0), vec3(1.0, 0.929, 0.843), fluid.r * 0.75);
    darkCanvas += fluidColor * fluid.r * (0.48 + u_thermalMix * 0.35);

    // Chuyen canh Peel Transition (#100904 -> #FFEDD7) moc 64% - 73%
    float diag = uv.x * 0.68 + (1.0 - uv.y) * 0.52;
    float edge = mix(-0.18, 1.35, u_peelProgress);
    float peelMask = smoothstep(edge - 0.05, edge + 0.03, diag);
    float curlShadow = smoothstep(edge - 0.12, edge - 0.02, diag) * (1.0 - peelMask);

    vec3 creamBase = vec3(1.0, 0.929, 0.843); // #FFEDD7
    vec3 creamCorner = vec3(0.955, 0.865, 0.755);
    vec3 lightPaper = mix(creamBase, creamCorner, smoothstep(0.2, 1.0, length(centered)));

    // Them vet fluid am tinh te ngay ca tren nen sang
    lightPaper = mix(lightPaper, vec3(0.863, 0.314, 0.0), fluid.r * 0.14);

    vec3 color = mix(lightPaper, darkCanvas, peelMask);
    color = mix(color, vec3(0.22, 0.14, 0.09), curlShadow * 0.45 * step(0.01, u_peelProgress) * step(u_peelProgress, 0.99));

    // Ap dung Blue-Noise Dithering triet tieu banding
    float dither = (interleavedGradientNoise(gl_FragCoord.xy + fract(u_time) * 97.0) - 0.5) * (2.2 / 255.0);
    color = clamp(color + dither, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
  }
`;

// 3. PEEK-1 Procedural Speech Vessel Custom Shader (Gobo + Thermal Diffusion + Fluid Reflection + 3 Tiers)
export const VESSEL_VERTEX_SHADER = /* glsl */ `
  uniform float u_time;
  uniform float u_thermalMix;
  uniform float u_temperature;
  uniform float u_scrollProgress;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Nhiet do cao lam be mat dao dong vi mo theo song nhiet
    float heatFactor = clamp((u_temperature - 0.1) / 9.9, 0.0, 1.0) * u_thermalMix;
    float wave = sin(pos.x * 5.2 + u_time * (2.5 + heatFactor * 7.5)) *
                 cos(pos.y * 4.8 - u_time * 3.1);
    pos += normal * wave * (0.012 + heatFactor * 0.048);

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const VESSEL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float u_time;
  uniform float u_scrollProgress;
  uniform float u_thermalMix;
  uniform float u_temperature;
  uniform float u_peelProgress;
  uniform float u_tier;       // 0.0 = Standard, 1.0 = Pro, 2.0 = Pro Max
  uniform float u_flipSignal; // 0.0 .. 1.0 quet ma hoa khi lat 180 do
  uniform vec2 u_pointer;
  uniform vec2 u_resolution;
  uniform sampler2D u_fluidTrail;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  vec3 thermalGradient(float t) {
    vec3 c0 = vec3(0.08, 0.04, 0.25);   // Cold Indigo
    vec3 c1 = vec3(0.55, 0.09, 0.28);   // Magenta
    vec3 c2 = vec3(0.863, 0.314, 0.0);  // #DC5000
    vec3 c3 = vec3(1.0, 0.929, 0.843);  // #FFEDD7 White-Hot
    if (t < 0.33) return mix(c0, c1, t / 0.33);
    if (t < 0.66) return mix(c1, c2, (t - 0.33) / 0.33);
    return mix(c2, c3, (t - 0.66) / 0.34);
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewDir);
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.6);

    vec3 lightDir = normalize(vec3(0.6 + u_pointer.x * 0.4, 0.8 + u_pointer.y * 0.3, 0.9));
    float diff = max(dot(n, lightDir), 0.0);
    vec3 halfDir = normalize(lightDir + v);
    float spec = pow(max(dot(n, halfDir), 0.0), mix(18.0, 64.0, u_tier * 0.5));

    // Anh sang Gobo cat ngang vat the
    float goboPattern = smoothstep(-0.1, 0.75, sin((vWorldPos.x * 2.8 - vWorldPos.y * 2.1) * 3.5 + u_pointer.x * 1.4));

    vec2 screenUv = gl_FragCoord.xy / max(u_resolution, vec2(1.0));
    float fluidVal = texture2D(u_fluidTrail, screenUv).r;

    // Bang mau cho 3 phien ban Standard (0) / Pro (1) / Pro Max (2)
    vec3 tierDark = u_tier < 0.5
      ? vec3(0.22, 0.141, 0.086)   // Standard: #382416
      : u_tier < 1.5
        ? vec3(0.267, 0.322, 0.192) // Pro: #445231
        : vec3(0.14, 0.08, 0.05);   // Pro Max: Deep Obsidian + #DC5000 glow

    vec3 tierAccent = u_tier < 0.5
      ? vec3(0.424, 0.373, 0.318)  // #6C5F51
      : u_tier < 1.5
        ? vec3(1.0, 0.929, 0.843)  // #FFEDD7
        : vec3(0.863, 0.314, 0.0); // #DC5000

    vec3 baseShaded = tierDark * (0.35 + diff * 0.85) +
      tierAccent * (spec * (0.35 + goboPattern * 0.65) + fresnel * (0.45 + u_tier * 0.25));

    // Phan xa vet fluid len vo PEEK-1
    baseShaded += vec3(0.863, 0.314, 0.0) * fluidVal * 0.55;

    // Editorial Matte Ceramic khi chuyen sang nen sang #FFEDD7
    vec3 editorialCeramic = mix(vec3(0.22, 0.141, 0.086), vec3(0.95, 0.85, 0.74), diff * 0.8 + 0.15);
    editorialCeramic += vec3(0.863, 0.314, 0.0) * fresnel * 0.35;
    baseShaded = mix(baseShaded, editorialCeramic, u_peelProgress * 0.82);

    // Thermal Diffusion Spectrum Mode
    float tempNorm = clamp(log(max(u_temperature, 0.1)) / log(10.0) * 0.5 + 0.5, 0.0, 1.0);
    float heat = clamp(fresnel * 0.48 + diff * 0.34 + tempNorm * 0.45 + fluidVal * 0.35, 0.0, 1.0);
    vec3 thermalCol = thermalGradient(heat);

    vec3 finalCol = mix(baseShaded, thermalCol, u_thermalMix);

    // Tia quet Smart Flip Encryption o moc 56% - 63%
    float scanBand = smoothstep(0.06, 0.0, abs(vWorldPos.y - (sin(u_time * 3.0) * 0.9)));
    finalCol += vec3(1.0, 0.929, 0.843) * scanBand * u_flipSignal * 0.9;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

// 4. Composite & Optical Focus Blur Reveal Pass (27% - 45% Blur -> Razor Sharp 0.0 + Blue-Noise)
export const COMPOSITE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D u_sceneTex;
  uniform vec2 u_resolution;
  uniform float u_blurAmount;
  uniform float u_time;

  float interleavedGradientNoise(vec2 coord) {
    vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
    return fract(magic.z * fract(dot(coord, magic.xy)));
  }

  void main() {
    if (u_blurAmount <= 0.004) {
      vec4 crisp = texture2D(u_sceneTex, vUv);
      float d = (interleavedGradientNoise(gl_FragCoord.xy + fract(u_time) * 53.0) - 0.5) * (1.2 / 255.0);
      gl_FragColor = vec4(clamp(crisp.rgb + d, 0.0, 1.0), 1.0);
      return;
    }

    vec2 texel = (1.0 / max(u_resolution, vec2(1.0))) * (u_blurAmount * 14.0);
    vec3 acc = texture2D(u_sceneTex, vUv).rgb * 0.24;
    acc += texture2D(u_sceneTex, vUv + vec2(texel.x, 0.0)).rgb * 0.12;
    acc += texture2D(u_sceneTex, vUv - vec2(texel.x, 0.0)).rgb * 0.12;
    acc += texture2D(u_sceneTex, vUv + vec2(0.0, texel.y)).rgb * 0.12;
    acc += texture2D(u_sceneTex, vUv - vec2(0.0, texel.y)).rgb * 0.12;
    acc += texture2D(u_sceneTex, vUv + texel * 0.75).rgb * 0.07;
    acc += texture2D(u_sceneTex, vUv - texel * 0.75).rgb * 0.07;
    acc += texture2D(u_sceneTex, vUv + vec2(texel.x, -texel.y) * 0.75).rgb * 0.07;
    acc += texture2D(u_sceneTex, vUv + vec2(-texel.x, texel.y) * 0.75).rgb * 0.07;

    float dither = (interleavedGradientNoise(gl_FragCoord.xy + fract(u_time) * 53.0) - 0.5) * (1.5 / 255.0);
    gl_FragColor = vec4(clamp(acc + dither, 0.0, 1.0), 1.0);
  }
`;
