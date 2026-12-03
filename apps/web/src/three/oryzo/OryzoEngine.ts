import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GraphicsMode } from '@pulsechat/shared';
import chatHeroImg from '@/assets/intro/chat-hero.webp';
import chatVoicePollImg from '@/assets/intro/chat-voice-poll.webp';
import {
  createSpeechBubbleGeometry,
  loadOwnedTextures,
} from '../chatSculptureUtils';
import { attachWebGLContextHandlers, disposeObjectResources } from '../disposeUtils';
import {
  BACKGROUND_FRAGMENT,
  COMPOSITE_FRAGMENT_SHADER,
  FLUID_TRAIL_FRAGMENT,
  QUAD_VERTEX_SHADER,
  VESSEL_FRAGMENT_SHADER,
  VESSEL_VERTEX_SHADER,
} from './shaders';

export type PeekTier = 'standard' | 'pro' | 'pro-max';

export interface OryzoEngineCallbacks {
  onProgressFrame?: (smoothProgress: number, velocity: number) => void;
  onFallback: () => void;
}

const TIER_MAP: Record<PeekTier, number> = {
  standard: 0,
  pro: 1,
  'pro-max': 2,
};

function smoothBand(p: number, start: number, peakStart: number, peakEnd: number, end: number): number {
  const up = THREE.MathUtils.smoothstep(p, start, peakStart);
  const down = 1 - THREE.MathUtils.smoothstep(p, peakEnd, end);
  return up * down;
}

/**
 * Pure Vanilla Three.js WebGL2 engine mô phỏng chuẩn kỹ thuật oryzo.ai:
 * - Không phụ thuộc R3F / GSAP / ScrollTrigger / Lenis.
 * - Tích hợp 5 GLSL passes: Blue-Noise Dithering, Gobo Lighting, Ping-Pong Fluid Trail,
 *   Thermal Diffusion Shader, Peel Color Grading & Focus Blur Reveal.
 */
export class OryzoWebGL2Engine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly callbacks: OryzoEngineCallbacks;

  private readonly fluidScene: THREE.Scene;
  private readonly orthoCam: THREE.OrthographicCamera;
  private fluidRTA: THREE.WebGLRenderTarget;
  private fluidRTB: THREE.WebGLRenderTarget;
  private readonly fluidMat: THREE.ShaderMaterial;

  private readonly bgMat: THREE.ShaderMaterial;
  private readonly vesselMat: THREE.ShaderMaterial;
  private readonly compositeScene: THREE.Scene;
  private readonly compositeMat: THREE.ShaderMaterial;
  private sceneRT: THREE.WebGLRenderTarget;

  private readonly vesselRig: THREE.Group;
  private readonly outerShell: THREE.Mesh;
  private readonly backCipherPlate: THREE.Mesh;
  private readonly coreDotsGroup: THREE.Group;
  private readonly chatCardLeft: THREE.Mesh;
  private readonly chatCardRight: THREE.Mesh;
  private readonly orbitalRing: THREE.Mesh;
  private readonly satelliteMesh: THREE.InstancedMesh;

  private targetScroll = 0;
  private smoothScroll = 0;
  private targetTemperature = 1.0;
  private smoothTemperature = 1.0;
  private targetTier: PeekTier = 'pro-max';
  private smoothTier = 2.0;
  private flipTarget = 0; // 0 or Math.PI (Smart Flip 180 deg)
  private flipAngle = 0;

  private pointerX = 0;
  private pointerY = 0;
  private prevPointerUvX = 0.5;
  private prevPointerUvY = 0.5;
  private pointerUvX = 0.5;
  private pointerUvY = 0.5;
  private dragRotX = 0;
  private dragRotY = 0;
  private isDragging = false;

  private paused = false;
  private quality: Exclude<GraphicsMode, 'off'>;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private destroyed = false;

  private detachWebGLHandlers: (() => void) | null = null;
  private cancelTextureLoad: (() => void) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    quality: Exclude<GraphicsMode, 'off'>,
    callbacks: OryzoEngineCallbacks,
  ) {
    this.canvas = canvas;
    this.quality = quality;
    this.callbacks = callbacks;

    const gl2 = canvas.getContext('webgl2', {
      alpha: false,
      antialias: quality === 'high',
      powerPreference: 'high-performance',
    });

    if (!gl2) {
      throw new Error('WEBGL2_UNSUPPORTED');
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl2,
      antialias: quality === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1));

    this.detachWebGLHandlers = attachWebGLContextHandlers(this.renderer, callbacks.onFallback);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
    this.camera.position.set(0, 0, 6.8);

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // 1. Ping-Pong Fluid Trail RenderTargets
    const fluidSize = quality === 'high' ? 256 : 128;
    const rtOpts: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.fluidRTA = new THREE.WebGLRenderTarget(fluidSize, fluidSize, rtOpts);
    this.fluidRTB = new THREE.WebGLRenderTarget(fluidSize, fluidSize, rtOpts);

    this.fluidScene = new THREE.Scene();
    this.fluidMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX_SHADER,
      fragmentShader: FLUID_TRAIL_FRAGMENT,
      uniforms: {
        u_prevTrail: { value: this.fluidRTA.texture },
        u_pointer: { value: new THREE.Vector2(0.5, 0.5) },
        u_pointerVel: { value: new THREE.Vector2(0, 0) },
        u_aspect: { value: 1 },
        u_time: { value: 0 },
        u_dissipation: { value: 0.945 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.fluidScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fluidMat));

    // 2. Scene RenderTarget cho Optical Focus Reveal (27%-45%) + Blue-Noise Composite
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const dpr = this.renderer.getPixelRatio();
    this.sceneRT = new THREE.WebGLRenderTarget(Math.floor(w * dpr), Math.floor(h * dpr), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    // 3. Background Morph & Gobo Shader Quad (truyen raw sRGB floats khop 1:1 voi CSS)
    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX_SHADER,
      fragmentShader: BACKGROUND_FRAGMENT,
      uniforms: {
        u_time: { value: 0 },
        u_scrollProgress: { value: 0 },
        u_resolution: { value: new THREE.Vector2(w * dpr, h * dpr) },
        u_pointer: { value: new THREE.Vector2(0, 0) },
        u_clearColor: { value: new THREE.Vector3(16 / 255, 9 / 255, 4 / 255) },    // #100904
        u_bgColor0: { value: new THREE.Vector3(56 / 255, 36 / 255, 22 / 255) },     // #382416
        u_bgColor1: { value: new THREE.Vector3(220 / 255, 80 / 255, 0 / 255) },     // #DC5000
        u_peelProgress: { value: 0 },
        u_thermalMix: { value: 0 },
        u_temperature: { value: 1.0 },
        u_fluidTrail: { value: this.fluidRTB.texture },
      },
      depthTest: false,
      depthWrite: false,
    });
    const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bgMat);
    bgMesh.frustumCulled = false;
    bgMesh.renderOrder = -100;
    this.scene.add(bgMesh);

    // 4. Composite Pass Quad
    this.compositeScene = new THREE.Scene();
    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX_SHADER,
      fragmentShader: COMPOSITE_FRAGMENT_SHADER,
      uniforms: {
        u_sceneTex: { value: this.sceneRT.texture },
        u_resolution: { value: new THREE.Vector2(w * dpr, h * dpr) },
        u_blurAmount: { value: 0 },
        u_time: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.compositeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat));

    // 5. Procedural PEEK-1 Speech Vessel Assembly
    this.vesselRig = new THREE.Group();
    this.scene.add(this.vesselRig);

    this.vesselMat = new THREE.ShaderMaterial({
      vertexShader: VESSEL_VERTEX_SHADER,
      fragmentShader: VESSEL_FRAGMENT_SHADER,
      uniforms: {
        u_time: { value: 0 },
        u_scrollProgress: { value: 0 },
        u_thermalMix: { value: 0 },
        u_temperature: { value: 1.0 },
        u_peelProgress: { value: 0 },
        u_tier: { value: 2.0 },
        u_flipSignal: { value: 0 },
        u_pointer: { value: new THREE.Vector2(0, 0) },
        u_resolution: { value: new THREE.Vector2(w * dpr, h * dpr) },
        u_fluidTrail: { value: this.fluidRTB.texture },
      },
    });

    const bubbleGeom = createSpeechBubbleGeometry(1.72, 1.18, 0.3, 0.24, 'left');
    this.outerShell = new THREE.Mesh(bubbleGeom, this.vesselMat);
    this.vesselRig.add(this.outerShell);

    // 3 hat Typing[3] ben trong bong bong (tach lop khi vao Exploded View)
    this.coreDotsGroup = new THREE.Group();
    const dotGeom = new THREE.SphereGeometry(0.11, 20, 20);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#FFEDD7' });
    [-0.38, 0, 0.38].forEach((x) => {
      const dot = new THREE.Mesh(dotGeom, dotMat);
      dot.position.set(x, 0.04, 0.28);
      this.coreDotsGroup.add(dot);
    });
    this.vesselRig.add(this.coreDotsGroup);

    // Tam niêm phong Smart Flip Encryption phia mat sau (xoay 180 do de lo)
    const plateGeom = new THREE.BoxGeometry(1.18, 0.68, 0.05);
    const plateMat = new THREE.MeshBasicMaterial({ color: '#DC5000' });
    this.backCipherPlate = new THREE.Mesh(plateGeom, plateMat);
    this.backCipherPlate.position.set(0, 0.02, -0.22);
    this.vesselRig.add(this.backCipherPlate);

    // 2 Tam anh Chat WebP tach lop trong Exploded View (27%-45%)
    this.chatCardLeft = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.85),
      new THREE.MeshBasicMaterial({ color: '#382416', transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    );
    this.chatCardLeft.position.set(-0.35, 0, -0.45);
    this.vesselRig.add(this.chatCardLeft);

    this.chatCardRight = new THREE.Mesh(
      new THREE.PlaneGeometry(1.22, 0.78),
      new THREE.MeshBasicMaterial({ color: '#445231', transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    );
    this.chatCardRight.position.set(0.45, -0.1, -0.65);
    this.vesselRig.add(this.chatCardRight);

    this.cancelTextureLoad = loadOwnedTextures(
      [chatHeroImg, chatVoicePollImg],
      (textures) => {
        if (this.destroyed) {
          textures.forEach((t) => t.dispose());
          return;
        }
        if (textures[0]) {
          const mat = this.chatCardLeft.material as THREE.MeshBasicMaterial;
          mat.color.set('#ffffff');
          mat.map = textures[0];
          mat.needsUpdate = true;
        }
        if (textures[1]) {
          const mat = this.chatCardRight.material as THREE.MeshBasicMaterial;
          mat.color.set('#ffffff');
          mat.map = textures[1];
          mat.needsUpdate = true;
        }
      },
    );

    // Vong quy dao tin hieu
    this.orbitalRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.72, 0.018, 10, 96),
      new THREE.MeshBasicMaterial({ color: '#DC5000', transparent: true, opacity: 0.72 }),
    );
    this.orbitalRing.rotation.set(Math.PI / 3, 0, 0);
    this.vesselRig.add(this.orbitalRing);

    // Satellites InstancedMesh (42 nodes, dieu khien so luong hien thi theo Standard/Pro/Pro Max)
    const satCount = 42;
    this.satelliteMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.045, 0),
      new THREE.MeshBasicMaterial({ color: '#FFEDD7' }),
      satCount,
    );
    const dummy = new THREE.Object3D();
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < satCount; i++) {
      const y = 1 - (i / (satCount - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = golden * i;
      dummy.position.set(Math.cos(theta) * r * 2.25, y * 2.25, Math.sin(theta) * r * 2.25);
      dummy.scale.setScalar(0.75 + (i % 4) * 0.18);
      dummy.updateMatrix();
      this.satelliteMesh.setMatrixAt(i, dummy.matrix);
    }
    this.satelliteMesh.instanceMatrix.needsUpdate = true;
    this.vesselRig.add(this.satelliteMesh);

    this.resize();
    window.addEventListener('resize', this.resize);
    this.rafId = requestAnimationFrame(this.tick);
  }

  /**
   * Optional Draco-compressed GLB loader hook theo chuan kien truc oryzo.ai
   * cho phep nap model .glb nen Draco khi bo sung file 3D ben ngoai.
   */
  public loadOptionalDracoModel(
    glbUrl: string,
    decoderPath = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
  ): Promise<THREE.Group> {
    const draco = new DRACOLoader();
    draco.setDecoderPath(decoderPath);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    return new Promise((resolve, reject) => {
      loader.load(
        glbUrl,
        (gltf) => {
          draco.dispose();
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          draco.dispose();
          reject(err);
        },
      );
    });
  }

  public setScrollTarget(progress: number): void {
    this.targetScroll = THREE.MathUtils.clamp(progress, 0, 1);
  }

  public setTemperature(temp: number): void {
    this.targetTemperature = THREE.MathUtils.clamp(temp, 0.1, 10);
  }

  public setTier(tier: PeekTier): void {
    this.targetTier = tier;
  }

  public setFlipped(flipped: boolean): void {
    this.flipTarget = flipped ? Math.PI : 0;
  }

  public setPointer(normX: number, normY: number, uvX: number, uvY: number): void {
    this.pointerX = THREE.MathUtils.clamp(normX, -1, 1);
    this.pointerY = THREE.MathUtils.clamp(normY, -1, 1);
    this.pointerUvX = THREE.MathUtils.clamp(uvX, 0, 1);
    this.pointerUvY = THREE.MathUtils.clamp(uvY, 0, 1);
  }

  public setDragging(dragging: boolean, deltaX = 0, deltaY = 0): void {
    this.isDragging = dragging;
    if (dragging) {
      this.dragRotY += deltaX * 0.008;
      this.dragRotX = THREE.MathUtils.clamp(this.dragRotX + deltaY * 0.008, -0.75, 0.75);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setQuality(quality: Exclude<GraphicsMode, 'off'>): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1));
    this.resize();
  }

  public resize = (): void => {
    if (this.destroyed) return;
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height, false);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const dpr = this.renderer.getPixelRatio();
    const rw = Math.floor(width * dpr);
    const rh = Math.floor(height * dpr);

    this.sceneRT.setSize(rw, rh);
    this.bgMat.uniforms.u_resolution.value.set(rw, rh);
    this.vesselMat.uniforms.u_resolution.value.set(rw, rh);
    this.compositeMat.uniforms.u_resolution.value.set(rw, rh);
    this.fluidMat.uniforms.u_aspect.value = width / height;
  };

  private tick = (now: number): void => {
    if (this.destroyed) return;
    const dt = Math.min((now - this.lastTime) * 0.001, 0.08);
    this.lastTime = now;

    if (!this.paused) {
      this.elapsed += dt;
      const damp = 1 - Math.exp(-dt * 6.5);
      const prevScroll = this.smoothScroll;
      this.smoothScroll += (this.targetScroll - this.smoothScroll) * damp;
      const scrollVelocity = (this.smoothScroll - prevScroll) / Math.max(dt, 0.001);

      this.smoothTemperature += (this.targetTemperature - this.smoothTemperature) * damp;
      this.smoothTier += (TIER_MAP[this.targetTier] - this.smoothTier) * damp;
      this.flipAngle += (this.flipTarget - this.flipAngle) * (1 - Math.exp(-dt * 8.5));

      if (!this.isDragging) {
        this.dragRotX *= Math.exp(-dt * 3.5);
        this.dragRotY *= Math.exp(-dt * 3.5);
      }

      const p = this.smoothScroll;

      // Tinh trang thai cac phan doan theo moc % cuon
      const explode = smoothBand(p, 0.25, 0.34, 0.43, 0.48);
      const focusBlur = smoothBand(p, 0.25, 0.3, 0.34, 0.43) * 0.85;
      const thermalMix = smoothBand(p, 0.43, 0.48, 0.54, 0.59);
      const flipSection = smoothBand(p, 0.54, 0.58, 0.62, 0.66);
      const peelProgress = THREE.MathUtils.smoothstep(p, 0.62, 0.72);

      // 1. Cap nhat Ping-Pong Pointer Fluid Trail Pass
      const velX = this.pointerUvX - this.prevPointerUvX;
      const velY = this.pointerUvY - this.prevPointerUvY;
      this.prevPointerUvX = this.pointerUvX;
      this.prevPointerUvY = this.pointerUvY;

      this.fluidMat.uniforms.u_prevTrail.value = this.fluidRTA.texture;
      this.fluidMat.uniforms.u_pointer.value.set(this.pointerUvX, this.pointerUvY);
      this.fluidMat.uniforms.u_pointerVel.value.set(velX, velY);
      this.fluidMat.uniforms.u_time.value = this.elapsed;

      this.renderer.setRenderTarget(this.fluidRTB);
      this.renderer.render(this.fluidScene, this.orthoCam);

      // Swap A <-> B
      const tmp = this.fluidRTA;
      this.fluidRTA = this.fluidRTB;
      this.fluidRTB = tmp;

      // 2. Cap nhat Uniforms Shader nen & vat the PEEK-1
      this.bgMat.uniforms.u_time.value = this.elapsed;
      this.bgMat.uniforms.u_scrollProgress.value = p;
      this.bgMat.uniforms.u_pointer.value.set(this.pointerX, this.pointerY);
      this.bgMat.uniforms.u_peelProgress.value = peelProgress;
      this.bgMat.uniforms.u_thermalMix.value = thermalMix;
      this.bgMat.uniforms.u_temperature.value = this.smoothTemperature;
      this.bgMat.uniforms.u_fluidTrail.value = this.fluidRTA.texture;

      this.vesselMat.uniforms.u_time.value = this.elapsed;
      this.vesselMat.uniforms.u_scrollProgress.value = p;
      this.vesselMat.uniforms.u_thermalMix.value = thermalMix;
      this.vesselMat.uniforms.u_temperature.value = this.smoothTemperature;
      this.vesselMat.uniforms.u_peelProgress.value = peelProgress;
      this.vesselMat.uniforms.u_tier.value = this.smoothTier;
      this.vesselMat.uniforms.u_flipSignal.value =
        Math.max(flipSection, Math.abs(Math.sin(this.flipAngle)) * 0.95);
      this.vesselMat.uniforms.u_pointer.value.set(this.pointerX, this.pointerY);
      this.vesselMat.uniforms.u_fluidTrail.value = this.fluidRTA.texture;

      // Doi hinh thai vat the theo Tier 0/1/2 o moc 91%-100%
      if (p > 0.88) {
        this.vesselMat.wireframe = this.targetTier === 'standard';
        this.satelliteMesh.count =
          this.targetTier === 'standard' ? 0 : this.targetTier === 'pro' ? 18 : 42;
        this.orbitalRing.visible = this.targetTier !== 'standard';
      } else {
        this.vesselMat.wireframe = false;
        this.satelliteMesh.count = this.quality === 'high' ? 42 : 20;
        this.orbitalRing.visible = true;
      }

      // 3. Bien hinh Khong gian & Exploded View (tach lop + macro zoom)
      const isCompact = (this.canvas.clientWidth || window.innerWidth) < 900;
      const targetRigX = isCompact
        ? 0
        : p < 0.25
          ? 0.45
          : p < 0.56
            ? -0.85
            : p < 0.74
              ? 0.55
              : p < 0.9
                ? 1.35
                : 0;
      const targetRigY = isCompact
        ? 0.45
        : p > 0.9
          ? 0.55
          : Math.sin(p * Math.PI * 2) * 0.14;

      this.vesselRig.position.x += (targetRigX - this.vesselRig.position.x) * damp;
      this.vesselRig.position.y += (targetRigY - this.vesselRig.position.y) * damp;

      this.outerShell.position.z = explode * 0.85;
      this.coreDotsGroup.position.z = explode * 0.18;
      this.backCipherPlate.position.z = -0.22 - explode * 0.35;
      this.chatCardLeft.position.set(-0.35 - explode * 1.15, explode * 0.25, -0.45 - explode * 0.55);
      this.chatCardRight.position.set(0.45 + explode * 1.1, -0.1 - explode * 0.22, -0.65 - explode * 0.7);
      const cardOpacity = THREE.MathUtils.clamp(0.25 + explode * 0.72 + (1 - peelProgress) * 0.2, 0.12, 0.95);
      (this.chatCardLeft.material as THREE.MeshBasicMaterial).opacity = cardOpacity;
      (this.chatCardRight.material as THREE.MeshBasicMaterial).opacity = cardOpacity;

      // Nhip 3 cham Typing[3]
      this.coreDotsGroup.children.forEach((child, i) => {
        const wave = Math.sin(this.elapsed * 5.0 - i * 0.85);
        child.position.y = 0.04 + Math.max(0, wave) * 0.12;
      });

      // Camera choreography 0% -> 100%
      const camX = Math.sin(p * Math.PI * 2.5) * 0.85 + this.pointerX * 0.35;
      const camY = Math.cos(p * Math.PI * 2.0) * 0.28 + this.pointerY * 0.22;
      const macroPullIn = smoothBand(p, 0.12, 0.26, 0.42, 0.48) * 1.8;
      const camZ = 6.6 - macroPullIn + (p > 0.88 ? 0.5 : 0);

      this.camera.position.x += (camX - this.camera.position.x) * damp;
      this.camera.position.y += (camY - this.camera.position.y) * damp;
      this.camera.position.z += (camZ - this.camera.position.z) * damp;
      this.camera.lookAt(
        this.vesselRig.position.x * 0.38,
        this.vesselRig.position.y * 0.38,
        0,
      );

      // Xoay Parallax + Smart Flip 180° + Thermal Rung nhe
      const heatJitter =
        thermalMix * ((this.smoothTemperature - 0.1) / 9.9) * Math.sin(this.elapsed * 32) * 0.03;
      this.vesselRig.rotation.y =
        this.flipAngle +
        this.dragRotY +
        this.pointerX * 0.28 +
        Math.sin(p * Math.PI * 3.0) * 0.42 +
        Math.sin(this.elapsed * 0.4) * 0.08;
      this.vesselRig.rotation.x =
        this.dragRotX - this.pointerY * 0.2 + Math.sin(p * Math.PI * 2) * 0.14 + heatJitter;
      this.vesselRig.rotation.z = Math.sin(p * Math.PI) * 0.08 + scrollVelocity * 0.18;

      this.orbitalRing.rotation.z = this.elapsed * 0.22 + p * 3.2;

      // 4. Render Scene vao sceneRT -> Composite Focus Blur + Dithering ra Man hinh
      this.compositeMat.uniforms.u_blurAmount.value = focusBlur;
      this.compositeMat.uniforms.u_time.value = this.elapsed;

      this.renderer.setRenderTarget(this.sceneRT);
      this.renderer.render(this.scene, this.camera);

      this.renderer.setRenderTarget(null);
      this.renderer.render(this.compositeScene, this.orthoCam);

      this.callbacks.onProgressFrame?.(this.smoothScroll, scrollVelocity);
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.detachWebGLHandlers?.();
    this.cancelTextureLoad?.();

    disposeObjectResources(this.scene);
    disposeObjectResources(this.fluidScene);
    disposeObjectResources(this.compositeScene);

    this.fluidRTA.dispose();
    this.fluidRTB.dispose();
    this.sceneRT.dispose();
    this.renderer.dispose();
  }
}
