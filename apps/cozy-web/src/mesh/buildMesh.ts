import * as THREE from "three";
import type { CatalogItem, PartDef } from "../types";
import { cachedToon } from "./materials";

function partGeometry(part: PartDef): THREE.BufferGeometry {
  const [sx, sy, sz] = part.size;
  switch (part.shape) {
    case "box":
    case "roundedBox":
      return new THREE.BoxGeometry(Math.max(sx, 0.02), Math.max(sy, 0.02), Math.max(sz, 0.02));
    case "cylinder":
      return new THREE.CylinderGeometry(
        Math.max(sx, 0.02),
        Math.max(sz, 0.02),
        Math.max(sy, 0.02),
        12,
      );
    case "cone":
      return new THREE.ConeGeometry(Math.max(sx, 0.02), Math.max(sy, 0.02), 10);
    case "sphere":
      return new THREE.SphereGeometry(Math.max(sx, 0.02), 12, 10);
    default:
      return new THREE.BoxGeometry(0.2, 0.2, 0.2);
  }
}

export function buildMesh(
  def: CatalogItem,
  opts?: { ghost?: boolean; valid?: boolean; nightGlow?: boolean },
): THREE.Group {
  const group = new THREE.Group();
  group.name = def.id;

  for (const part of def.parts) {
    // Skip tiny placeholder cones used as no-ops in catalog
    if (
      part.shape === "cone" &&
      part.size[0] < 0.05 &&
      part.size[1] < 0.05 &&
      part.size[2] < 0.05
    ) {
      continue;
    }
    const geo = partGeometry(part);
    let mat: THREE.Material;
    if (opts?.ghost) {
      mat = new THREE.MeshToonMaterial({
        color: opts.valid ? "#7ddea0" : "#e88a8a",
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
    } else {
      const glowOn = Boolean(opts?.nightGlow && (part.glow || def.glowsAtNight));
      mat = cachedToon(
        part.color,
        glowOn ? part.emissive ?? "#ffd88a" : undefined,
        glowOn ? 1.2 : 0,
      ).clone();
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
    mesh.castShadow = !opts?.ghost;
    mesh.receiveShadow = !opts?.ghost;
    if (part.glow) mesh.userData.glow = true;
    group.add(mesh);
  }

  group.userData.glowsAtNight = Boolean(def.glowsAtNight);
  group.userData.footprint = def.footprint;
  return group;
}

export function setNightGlow(root: THREE.Object3D, night: boolean): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const mat = m as THREE.MeshToonMaterial;
      if (!mat.isMeshToonMaterial) continue;
      if (mesh.userData.glow || root.userData.glowsAtNight) {
        mat.emissiveIntensity = night ? 1.2 : 0;
        if (night && mat.emissive.equals(new THREE.Color(0, 0, 0))) {
          mat.emissive = new THREE.Color("#ffd88a");
        }
      }
    }
  });
}
