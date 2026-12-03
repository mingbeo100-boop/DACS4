import * as THREE from 'three';

/**
 * Tao khoi bong bong chat 3D bo tron kem duoi nhon (ExtrudeGeometry),
 * thay the cho cac hinh khoi truu tuong khong lien quan den chat.
 */
export function createSpeechBubbleGeometry(
  width = 1.55,
  height = 1.12,
  radius = 0.28,
  depth = 0.24,
  tailDirection: 'left' | 'right' = 'left',
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hh);

  if (tailDirection === 'left') {
    // Duoi bong bong tin nhan ben trai duoi
    shape.lineTo(-hw + r + 0.14, -hh);
    shape.lineTo(-hw - 0.14, -hh - 0.22);
    shape.lineTo(-hw + 0.08, -hh + 0.04);
  } else {
    // Duoi bong bong tin nhan ben phai duoi
    shape.lineTo(hw - r - 0.28, -hh);
    shape.lineTo(hw + 0.14, -hh - 0.22);
    shape.lineTo(hw - 0.05, -hh + 0.04);
  }

  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.055,
    bevelThickness: 0.065,
    curveSegments: 14,
  });
  geom.center();
  return geom;
}

export const INTRO_INSTANCE_COLORS = [
  new THREE.Color('#22d3ee'), // Cyan
  new THREE.Color('#a855f7'), // Violet
  new THREE.Color('#ec4899'), // Magenta Pink
  new THREE.Color('#10b981'), // Emerald Mint
  new THREE.Color('#f59e0b'), // Solar Gold
  new THREE.Color('#38bdf8'), // Sky Blue
];

/**
 * Tai bo texture anh chat khong dung R3F cache toan cuc,
 * giup disposeObjectResources giai phong VRAM an toan khi unmount.
 */
export function loadOwnedTextures(
  urls: readonly string[],
  onLoaded: (textures: THREE.Texture[]) => void,
): () => void {
  let cancelled = false;
  const loader = new THREE.TextureLoader();
  const loaded: Array<THREE.Texture | null> = urls.map(() => null);
  let remaining = urls.length;

  urls.forEach((url, idx) => {
    loader.load(
      url,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        loaded[idx] = tex;
        remaining -= 1;
        if (remaining === 0) {
          onLoaded(loaded.filter((t): t is THREE.Texture => t !== null));
        }
      },
      undefined,
      () => {
        if (cancelled) return;
        remaining -= 1;
        if (remaining === 0) {
          onLoaded(loaded.filter((t): t is THREE.Texture => t !== null));
        }
      },
    );
  });

  return () => {
    cancelled = true;
    loaded.forEach((tex) => tex?.dispose());
  };
}
