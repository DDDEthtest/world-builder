import * as THREE from "three";

let toonGradient: THREE.DataTexture | null = null;

export function getToonGradient(): THREE.DataTexture {
  if (toonGradient) return toonGradient;
  const data = new Uint8Array([80, 80, 80, 160, 160, 160, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  toonGradient = tex;
  return tex;
}

export function toonMaterial(
  color: string,
  opts?: { emissive?: string; emissiveIntensity?: number },
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: getToonGradient(),
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
  });
}

const cache = new Map<string, THREE.MeshToonMaterial>();

export function cachedToon(
  color: string,
  emissive?: string,
  emissiveIntensity = 0,
): THREE.MeshToonMaterial {
  const key = `${color}|${emissive ?? ""}|${emissiveIntensity}`;
  let m = cache.get(key);
  if (!m) {
    m = toonMaterial(color, { emissive, emissiveIntensity });
    cache.set(key, m);
  }
  return m;
}
