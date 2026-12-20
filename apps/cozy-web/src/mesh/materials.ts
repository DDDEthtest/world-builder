import * as THREE from "three";

export function lambertMaterial(
  color: string,
  opts?: {
    emissive?: string;
    emissiveIntensity?: number;
    vertexColors?: boolean;
    transparent?: boolean;
    opacity?: number;
    depthWrite?: boolean;
    map?: THREE.Texture | null;
  },
): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color: new THREE.Color(color),
    map: opts?.map ?? null,
    flatShading: true,
    vertexColors: Boolean(opts?.vertexColors),
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: Boolean(opts?.transparent),
    opacity: opts?.opacity ?? 1,
    depthWrite: opts?.depthWrite ?? true,
  });
}

const cache = new Map<string, THREE.MeshLambertMaterial>();

export function cachedLambert(
  color: string,
  emissive?: string,
  emissiveIntensity = 0,
): THREE.MeshLambertMaterial {
  const key = `${color}|${emissive ?? ""}|${emissiveIntensity}`;
  let m = cache.get(key);
  if (!m) {
    m = lambertMaterial(color, { emissive, emissiveIntensity });
    cache.set(key, m);
  }
  return m;
}
