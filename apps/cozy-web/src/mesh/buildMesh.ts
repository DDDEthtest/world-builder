import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { CatalogItem, PartDef } from "../types";
import { buildArt } from "./art";
import { cachedToon, getToonGradient } from "./materials";
import { paintShade } from "./shade";

function partGeometry(part: PartDef): THREE.BufferGeometry {
  const [sx, sy, sz] = part.size;
  switch (part.shape) {
    case "box":
      return new THREE.BoxGeometry(Math.max(sx, 0.02), Math.max(sy, 0.02), Math.max(sz, 0.02));
    case "roundedBox": {
      const radius = Math.min(0.08, sx * 0.2, sy * 0.2, sz * 0.2);
      return new RoundedBoxGeometry(Math.max(sx, 0.02), Math.max(sy, 0.02), Math.max(sz, 0.02), 2, radius);
    }
    case "cylinder":
      return new THREE.CylinderGeometry(Math.max(sx, 0.02), Math.max(sz, 0.02), Math.max(sy, 0.02), 12);
    case "cone":
      return new THREE.ConeGeometry(Math.max(sx, 0.02), Math.max(sy, 0.02), 10);
    case "sphere":
      return new THREE.SphereGeometry(Math.max(sx, 0.02), 12, 10);
    default:
      return new THREE.BoxGeometry(0.2, 0.2, 0.2);
  }
}

function buildFromParts(
  def: CatalogItem,
  opts?: { ghost?: boolean; valid?: boolean; nightGlow?: boolean },
): THREE.Group {
  const group = new THREE.Group();
  for (const part of def.parts) {
    if (part.shape === "cone" && part.size[0] < 0.05 && part.size[1] < 0.05 && part.size[2] < 0.05) {
      continue;
    }
    const geo = partGeometry(part);
    let meshMat: THREE.Material;
    if (opts?.ghost) {
      meshMat = new THREE.MeshToonMaterial({
        color: opts.valid ? "#7ddea0" : "#e88a8a",
        gradientMap: getToonGradient(),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
    } else {
      paintShade(geo);
      const glowOn = Boolean(opts?.nightGlow && (part.glow || def.glowsAtNight));
      meshMat = cachedToon(
        part.color,
        glowOn ? part.emissive ?? "#ffd88a" : undefined,
        glowOn ? 1.2 : 0,
      ).clone();
      (meshMat as THREE.MeshToonMaterial).vertexColors = true;
    }
    const mesh = new THREE.Mesh(geo, meshMat);
    mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
    mesh.castShadow = !opts?.ghost;
    mesh.receiveShadow = !opts?.ghost;
    if (part.glow) mesh.userData.glow = true;
    group.add(mesh);
  }
  return group;
}

function contactShadow(def: CatalogItem): THREE.Mesh {
  const radius = Math.max(def.footprint[0], def.footprint[1]) * 0.42;
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 18),
    new THREE.MeshBasicMaterial({
      color: 0x243024,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  mesh.userData.contact = true;
  return mesh;
}

export function buildMesh(
  def: CatalogItem,
  opts?: { ghost?: boolean; valid?: boolean; nightGlow?: boolean },
): THREE.Group {
  const group = buildArt(def, opts ?? {}) ?? buildFromParts(def, opts);
  group.name = def.id;
  group.userData.glowsAtNight = Boolean(def.glowsAtNight);
  group.userData.footprint = def.footprint;
  if (!opts?.ghost) group.add(contactShadow(def));
  return group;
}

export function setNightGlow(root: THREE.Object3D, night: boolean): void {
  root.traverse((obj) => {
    if (obj.userData.glowSprite) {
      const sprite = obj as THREE.Sprite;
      (sprite.material as THREE.SpriteMaterial).opacity = night ? 0.9 : 0;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const material = m as THREE.MeshToonMaterial;
      if (!material.isMeshToonMaterial) continue;
      if (mesh.userData.glow) {
        material.emissiveIntensity = night ? 1.2 : 0;
        if (night && material.emissive.equals(new THREE.Color(0, 0, 0))) {
          material.emissive = new THREE.Color("#ffd88a");
        }
      }
    }
  });
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const sprite = o as THREE.Sprite;
    if (mesh.isMesh) mesh.geometry.dispose();
    const raw = mesh.isMesh ? mesh.material : sprite.isSprite ? sprite.material : null;
    if (!raw) return;
    const mats = Array.isArray(raw) ? raw : [raw];
    for (const mat of mats) {
      const map = (mat as THREE.MeshToonMaterial).map;
      if (map && !map.userData.shared) map.dispose();
      mat.dispose();
    }
  });
}
