import * as THREE from "three";

export type FoliageKind = "leaf" | "blossom" | "needle" | "tuft";

const textures = new Map<string, THREE.CanvasTexture>();
const wind = { value: 0 };

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function paintCluster(kind: FoliageKind, variant: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 128);

  const palettes: Record<FoliageKind, string[]> = {
    leaf: ["#3f8f55", "#4ea364", "#62b56f", "#7dcb7a", "#2f7348", "#a8dc86"],
    blossom: ["#f4b4cc", "#f7c4d6", "#ef9fbe", "#ffd0e0", "#e889b0", "#fff0f5"],
    needle: ["#2f6d45", "#3d8b55", "#4a9e62", "#24583a", "#67b57a", "#1e4a32"],
    tuft: ["#5faf6a", "#6db872", "#4a9e62", "#8ed48a", "#3f8f55", "#b7e3a0"],
  };
  const colors = palettes[kind];
  const count = kind === "tuft" ? 22 : kind === "needle" ? 56 : 52;

  for (let i = 0; i < count; i++) {
    const a = hash(variant * 19 + i * 3.1);
    const b = hash(variant * 7 + i * 5.7);
    const c = hash(variant * 13 + i * 2.3);
    const x = 64 + (a - 0.5) * (kind === "tuft" ? 40 : 70);
    const y = kind === "tuft" ? 112 - b * 86 : 66 + (b - 0.5) * 68;
    const rx = kind === "needle" ? 3.5 + c * 4 : kind === "tuft" ? 2.4 + c * 2.2 : 9 + c * 9;
    const ry = kind === "needle" ? 12 + a * 10 : kind === "tuft" ? 12 + b * 14 : 6 + a * 7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((c - 0.5) * (kind === "tuft" ? 0.5 : 1.2));
    ctx.fillStyle = colors[Math.floor(hash(i + variant * 4) * colors.length)]!;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  return tex;
}

export function foliageTexture(kind: FoliageKind, variant: number): THREE.CanvasTexture {
  const key = `${kind}:${variant % 4}`;
  let tex = textures.get(key);
  if (!tex) {
    tex = paintCluster(kind, variant % 4);
    textures.set(key, tex);
  }
  return tex;
}

export function foliageMaterial(
  kind: FoliageKind,
  variant: number,
  ghost = false,
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    map: ghost ? null : foliageTexture(kind, variant),
    color: ghost ? "#7ddea0" : "#ffffff",
    transparent: true,
    alphaTest: ghost ? 0 : 0.2,
    side: THREE.DoubleSide,
    depthWrite: !ghost,
    opacity: ghost ? 0.55 : 1,
  });
  if (!ghost) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = wind;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         float sway = sin(uTime * 1.35 + transformed.x * 1.7 + transformed.y) * 0.045;
         transformed.x += sway;
         transformed.z += cos(uTime * 1.1 + transformed.y) * 0.03;`,
      );
    };
  }
  return mat;
}

export function setFoliageTime(t: number): void {
  wind.value = t;
}

export function tintFoliage(root: THREE.Object3D, night: number): void {
  const v = 1 - night * 0.55;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const basic = mat as THREE.MeshBasicMaterial;
      if (basic.isMeshBasicMaterial && basic.map) basic.color.setRGB(v, v, Math.min(1, v + 0.08));
    }
  });
}

export function tuftGeometry(): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(0.42, 0.38);
  a.translate(0, 0.18, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  const geo = mergePlanes([a, b]);
  a.dispose();
  b.dispose();
  return geo;
}

function mergePlanes(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let offset = 0;
  for (const geo of geos) {
    const pos = geo.getAttribute("position");
    const nor = geo.getAttribute("normal");
    const uv = geo.getAttribute("uv");
    const idx = geo.getIndex();
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    }
    offset += pos.count;
  }
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}
