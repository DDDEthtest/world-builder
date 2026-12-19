import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { CatalogItem } from "../types";
import { getToonGradient } from "./materials";
import { foliageMaterial, type FoliageKind } from "./foliage";
import { paintShade } from "./shade";

export interface ArtOptions {
  ghost?: boolean;
  valid?: boolean;
  nightGlow?: boolean;
}

function mat(color: string, opts: ArtOptions, glow = false): THREE.MeshToonMaterial {
  const ghostColor = opts.valid === false ? "#e88a8a" : "#7ddea0";
  return new THREE.MeshToonMaterial({
    color: opts.ghost ? ghostColor : color,
    gradientMap: getToonGradient(),
    vertexColors: !opts.ghost,
    transparent: Boolean(opts.ghost),
    opacity: opts.ghost ? 0.55 : 1,
    depthWrite: !opts.ghost,
    emissive: glow && opts.nightGlow && !opts.ghost ? "#ffd88a" : "#000000",
    emissiveIntensity: glow && opts.nightGlow && !opts.ghost ? 1.15 : 0,
  });
}

function add(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  color: string,
  opts: ArtOptions,
  pos: [number, number, number],
  rot?: [number, number, number],
  glow = false,
): THREE.Mesh {
  if (!opts.ghost) paintShade(geo);
  const mesh = new THREE.Mesh(geo, mat(color, opts, glow));
  mesh.position.set(...pos);
  if (rot) mesh.rotation.set(...rot);
  mesh.castShadow = !opts.ghost;
  mesh.receiveShadow = !opts.ghost;
  if (glow) mesh.userData.glow = true;
  group.add(mesh);
  return mesh;
}

function box(
  group: THREE.Group,
  size: [number, number, number],
  color: string,
  opts: ArtOptions,
  pos: [number, number, number],
  rot?: [number, number, number],
  glow = false,
): THREE.Mesh {
  const radius = Math.min(0.06, size[0] * 0.2, size[1] * 0.2, size[2] * 0.2);
  const geo = new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius);
  return add(group, geo, color, opts, pos, rot, glow);
}

function cyl(
  group: THREE.Group,
  rTop: number,
  rBot: number,
  h: number,
  color: string,
  opts: ArtOptions,
  pos: [number, number, number],
  rot?: [number, number, number],
): THREE.Mesh {
  return add(group, new THREE.CylinderGeometry(rTop, rBot, h, 12), color, opts, pos, rot);
}

function glowSprite(group: THREE.Group, pos: [number, number, number], night: boolean): void {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255, 230, 160, 0.95)");
  g.addColorStop(1, "rgba(255, 200, 90, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: night ? 0.9 : 0,
    }),
  );
  sprite.position.set(...pos);
  sprite.scale.set(1.1, 1.1, 1);
  sprite.userData.glowSprite = true;
  group.add(sprite);
}

function canopy(
  group: THREE.Group,
  kind: FoliageKind,
  opts: ArtOptions,
  center: [number, number, number],
  radius: number,
  count: number,
  seed: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed;
    const lift = ((i * 17 + seed * 10) % 10) / 10;
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 1.15, radius * 0.95),
      foliageMaterial(kind, i + seed, Boolean(opts.ghost)),
    );
    const ring = i % 3 === 0 ? 0.18 : 0.52;
    card.position.set(
      center[0] + Math.cos(a) * radius * ring,
      center[1] + (lift - 0.25) * radius * 0.85,
      center[2] + Math.sin(a) * radius * ring,
    );
    card.rotation.y = a;
    card.userData.leaf = true;
    card.castShadow = !opts.ghost;
    group.add(card);
  }
}

function house(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  box(g, [3.05, 0.16, 3.05], "#e4d0b4", opts, [0, 0.08, 0]);
  box(g, [2.7, 1.35, 2.55], "#f6ead8", opts, [0, 0.82, 0]);
  box(g, [1.85, 0.12, 2.85], "#d46565", opts, [-0.72, 1.78, 0], [0, 0, 0.52]);
  box(g, [1.85, 0.12, 2.85], "#c45555", opts, [0.72, 1.78, 0], [0, 0, -0.52]);
  box(g, [0.16, 0.12, 2.9], "#a94444", opts, [0, 2.18, 0]);
  box(g, [0.62, 0.95, 0.08], "#8b5a2b", opts, [0, 0.58, 1.3]);
  box(g, [0.08, 0.08, 0.06], "#f0d7a2", opts, [0.2, 0.58, 1.36]);
  for (const x of [-0.78, 0.78]) {
    box(g, [0.52, 0.52, 0.06], "#f3e2c4", opts, [x, 1.02, 1.3]);
    box(g, [0.4, 0.4, 0.05], "#8fd0ea", opts, [x, 1.02, 1.34], undefined, true);
    if (!opts.ghost) glowSprite(g, [x, 1.02, 1.5], Boolean(opts.nightGlow));
  }
  cyl(g, 0.12, 0.14, 0.7, "#c9b8a6", opts, [0.85, 2.15, -0.55]);
  box(g, [0.7, 0.08, 0.42], "#d8c4a4", opts, [0, 0.12, 1.55]);
  return g;
}

function shed(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  box(g, [1.85, 1.15, 1.7], "#d2b48c", opts, [0, 0.62, 0]);
  box(g, [2.15, 0.1, 1.95], "#6b8f71", opts, [0, 1.32, 0], [0.12, 0, 0]);
  box(g, [0.48, 0.78, 0.06], "#6b4423", opts, [0, 0.46, 0.88]);
  box(g, [0.32, 0.28, 0.05], "#8fd0ea", opts, [0.55, 0.85, 0.88]);
  return g;
}

function windmill(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.42, 0.62, 2.2, "#f3e6d4", opts, [0, 1.1, 0]);
  add(g, new THREE.ConeGeometry(0.72, 0.7, 10), "#d46565", opts, [0, 2.5, 0]);
  box(g, [0.28, 0.42, 0.06], "#8b5a2b", opts, [0, 0.4, 0.58]);
  const spin = new THREE.Group();
  spin.name = "spin";
  spin.position.set(0, 2.0, 0.62);
  for (let i = 0; i < 4; i++) {
    const blade = box(spin, [0.16, 1.35, 0.05], "#f7f1e6", opts, [0, 0.7, 0]);
    blade.rotation.z = (i * Math.PI) / 2;
    blade.position.set(Math.sin((i * Math.PI) / 2) * 0.7, Math.cos((i * Math.PI) / 2) * 0.7, 0);
  }
  g.add(spin);
  g.userData.spin = spin;
  return g;
}

function bridge(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const z = -1.2 + i * 0.4;
    const y = 0.16 + Math.sin((i / 6) * Math.PI) * 0.12;
    box(g, [0.95, 0.08, 0.34], i % 2 ? "#d4a06a" : "#c49258", opts, [0, y, z]);
  }
  for (const x of [-0.48, 0.48]) {
    box(g, [0.08, 0.55, 0.08], "#8a5a2b", opts, [x, 0.42, -1.25]);
    box(g, [0.08, 0.55, 0.08], "#8a5a2b", opts, [x, 0.42, 1.25]);
    box(g, [0.06, 0.06, 2.6], "#a56b38", opts, [x, 0.68, 0]);
  }
  return g;
}

function well(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.48, 0.52, 0.55, "#b7c0c6", opts, [0, 0.28, 0]);
  cyl(g, 0.34, 0.34, 0.08, "#5aa0c4", opts, [0, 0.52, 0]);
  cyl(g, 0.05, 0.05, 0.7, "#8a5a2b", opts, [-0.38, 0.9, 0]);
  cyl(g, 0.05, 0.05, 0.7, "#8a5a2b", opts, [0.38, 0.9, 0]);
  box(g, [0.95, 0.08, 0.08], "#8a5a2b", opts, [0, 1.22, 0]);
  add(g, new THREE.ConeGeometry(0.62, 0.38, 8), "#d46565", opts, [0, 1.48, 0]);
  return g;
}

function bench(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  box(g, [1.7, 0.1, 0.48], "#d4a06a", opts, [0, 0.42, 0]);
  box(g, [1.7, 0.32, 0.08], "#c49258", opts, [0, 0.66, -0.2]);
  box(g, [0.1, 0.4, 0.4], "#8a5a2b", opts, [-0.7, 0.2, 0]);
  box(g, [0.1, 0.4, 0.4], "#8a5a2b", opts, [0.7, 0.2, 0]);
  return g;
}

function table(opts: ArtOptions, round: boolean): THREE.Group {
  const g = new THREE.Group();
  if (round) cyl(g, 0.48, 0.48, 0.08, "#e0b888", opts, [0, 0.56, 0]);
  else box(g, [0.9, 0.08, 0.9], "#d4a574", opts, [0, 0.56, 0]);
  cyl(g, 0.08, 0.1, 0.5, "#8a5a2b", opts, [0, 0.26, 0]);
  return g;
}

function chair(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  box(g, [0.46, 0.08, 0.46], "#d4a06a", opts, [0, 0.36, 0]);
  box(g, [0.46, 0.4, 0.08], "#c49258", opts, [0, 0.58, -0.2]);
  for (const [x, z] of [
    [-0.16, -0.16],
    [0.16, -0.16],
    [-0.16, 0.16],
    [0.16, 0.16],
  ] as const) {
    box(g, [0.07, 0.34, 0.07], "#8a5a2b", opts, [x, 0.17, z]);
  }
  return g;
}

function streetlamp(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.05, 0.07, 1.45, "#6d6a66", opts, [0, 0.72, 0]);
  box(g, [0.38, 0.06, 0.06], "#6d6a66", opts, [0.16, 1.42, 0]);
  add(g, new THREE.SphereGeometry(0.16, 12, 10), "#fff4c2", opts, [0.32, 1.28, 0], undefined, true);
  if (!opts.ghost) glowSprite(g, [0.32, 1.28, 0], Boolean(opts.nightGlow));
  return g;
}

function mailbox(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.05, 0.06, 0.7, "#8a5a2b", opts, [0, 0.35, 0]);
  box(g, [0.42, 0.28, 0.26], "#5b8fd9", opts, [0, 0.86, 0]);
  box(g, [0.46, 0.08, 0.3], "#4a7bc0", opts, [0, 1.02, 0]);
  return g;
}

function signpost(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.05, 0.06, 1.05, "#8a5a2b", opts, [0, 0.52, 0]);
  box(g, [0.72, 0.28, 0.06], "#f0e0bc", opts, [0.18, 0.95, 0]);
  return g;
}

function fence(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  box(g, [0.1, 0.72, 0.1], "#e0c49a", opts, [-0.36, 0.36, 0]);
  box(g, [0.1, 0.72, 0.1], "#e0c49a", opts, [0.36, 0.36, 0]);
  box(g, [0.92, 0.08, 0.06], "#d4b483", opts, [0, 0.48, 0]);
  box(g, [0.92, 0.08, 0.06], "#c9a66b", opts, [0, 0.26, 0]);
  return g;
}

function flowerPot(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.22, 0.28, 0.32, "#d06a58", opts, [0, 0.16, 0]);
  canopy(g, "blossom", opts, [0, 0.48, 0], 0.28, 6, 2);
  return g;
}

function rock(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  add(g, new THREE.DodecahedronGeometry(0.38, 0), "#a7b0b6", opts, [0, 0.22, 0]);
  add(g, new THREE.DodecahedronGeometry(0.22, 0), "#939ca3", opts, [0.22, 0.14, 0.1]);
  return g;
}

function stump(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.32, 0.36, 0.38, "#8a5a2b", opts, [0, 0.19, 0]);
  cyl(g, 0.3, 0.3, 0.05, "#e0c49a", opts, [0, 0.4, 0]);
  return g;
}

function tree(kind: "fruit" | "cherry" | "pine", opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  const trunk = kind === "pine" ? "#6b4423" : "#8a5a2b";
  cyl(g, 0.11, 0.18, kind === "pine" ? 0.95 : 1.15, trunk, opts, [0, kind === "pine" ? 0.48 : 0.58, 0]);
  if (kind !== "pine") {
    cyl(g, 0.04, 0.06, 0.55, trunk, opts, [0.22, 0.95, 0.05], [0, 0, -0.7]);
    cyl(g, 0.035, 0.05, 0.45, trunk, opts, [-0.18, 1.0, -0.04], [0.2, 0, 0.8]);
  }
  if (kind === "pine") {
    canopy(g, "needle", opts, [0, 1.05, 0], 0.78, 14, 1);
    canopy(g, "needle", opts, [0, 1.48, 0], 0.58, 12, 2);
    canopy(g, "needle", opts, [0, 1.88, 0], 0.4, 8, 3);
  } else if (kind === "cherry") {
    canopy(g, "blossom", opts, [0, 1.42, 0], 0.95, 22, 4);
  } else {
    canopy(g, "leaf", opts, [0, 1.42, 0], 0.9, 22, 5);
    add(g, new THREE.SphereGeometry(0.08, 8, 8), "#e85d5d", opts, [0.28, 1.2, 0.18]);
    add(g, new THREE.SphereGeometry(0.08, 8, 8), "#e85d5d", opts, [-0.22, 1.4, -0.12]);
    add(g, new THREE.SphereGeometry(0.07, 8, 8), "#f0a020", opts, [0.08, 1.5, -0.28]);
  }
  return g;
}

function bush(opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  canopy(g, "leaf", opts, [0, 0.34, 0], 0.52, 12, 6);
  return g;
}

function flowers(colorKind: FoliageKind, petal: string, opts: ArtOptions): THREE.Group {
  const g = new THREE.Group();
  const spots: [number, number][] = [
    [-0.18, 0.1],
    [0.14, -0.08],
    [0.02, 0.16],
    [-0.08, -0.14],
    [0.2, 0.12],
  ];
  spots.forEach(([x, z], i) => {
    cyl(g, 0.015, 0.02, 0.28, "#4a9e62", opts, [x, 0.14, z]);
    add(g, new THREE.SphereGeometry(0.07, 8, 6), petal, opts, [x, 0.32, z]);
    if (i % 2 === 0) canopy(g, colorKind, opts, [x, 0.16, z], 0.16, 2, i + 1);
  });
  return g;
}

const BUILDERS: Record<string, (opts: ArtOptions) => THREE.Group> = {
  house,
  shed,
  windmill,
  bridge,
  well,
  bench,
  table: (opts) => table(opts, false),
  "round-table": (opts) => table(opts, true),
  chair,
  streetlamp,
  mailbox,
  signpost,
  fence,
  "flower-pot": flowerPot,
  rock,
  stump,
  "fruit-tree": (opts) => tree("fruit", opts),
  "cherry-tree": (opts) => tree("cherry", opts),
  pine: (opts) => tree("pine", opts),
  bush,
  "flowers-pink": (opts) => flowers("blossom", "#f2a0c0", opts),
  "flowers-yellow": (opts) => flowers("leaf", "#f7c948", opts),
  "flowers-blue": (opts) => flowers("leaf", "#7ec8e3", opts),
};

export function buildArt(def: CatalogItem, opts: ArtOptions = {}): THREE.Group | null {
  const make = BUILDERS[def.id];
  if (!make) return null;
  const group = make(opts);
  group.name = def.id;
  return group;
}
