import * as THREE from "three";

/** Lighten upward faces and darken one side so flat colors read as painted forms. */
export function paintShade(geo: THREE.BufferGeometry, side = 0.16): void {
  const normal = geo.getAttribute("normal");
  if (!normal) return;
  const colors = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i++) {
    const ny = normal.getY(i);
    const nx = normal.getX(i);
    const nz = normal.getZ(i);
    const lift = 0.78 + Math.max(0, ny) * 0.28;
    const turn = 1 - Math.max(0, -nx) * side - Math.max(0, -nz) * side * 0.45;
    const v = Math.min(1.08, lift * turn);
    colors[i * 3] = v;
    colors[i * 3 + 1] = v;
    colors[i * 3 + 2] = v * (ny > 0.6 ? 1.02 : 0.98);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}
