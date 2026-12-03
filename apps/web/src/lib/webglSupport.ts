let cachedSupport: boolean | null = null;

export function hasWebGLSupport(): boolean {
  if (cachedSupport !== null) return cachedSupport;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    cachedSupport = Boolean(gl);
    return cachedSupport;
  } catch {
    cachedSupport = false;
    return false;
  }
}
