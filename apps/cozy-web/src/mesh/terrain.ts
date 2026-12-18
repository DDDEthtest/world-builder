import * as THREE from "three";
import { COLORS, PLOT_SIZE, TILE } from "../config";
import { idx } from "../world";
import type { Terrain } from "../types";
import { cachedToon } from "./materials";

const TERRAIN_Y: Record<Terrain, number> = {
  grass: 0,
  path: 0,
  sand: 0,
  water: -0.18,
};

export function tileWorldCenter(
  x: number,
  z: number,
  size = PLOT_SIZE,
): { x: number; z: number } {
  const origin = -size / 2 + 0.5;
  return { x: origin + x * TILE, z: origin + z * TILE };
}

export function worldToTile(
  wx: number,
  wz: number,
  size = PLOT_SIZE,
): { x: number; z: number } {
  const origin = -size / 2 + 0.5;
  return {
    x: Math.round((wx - origin) / TILE),
    z: Math.round((wz - origin) / TILE),
  };
}

export function footprintWorldCenter(
  tx: number,
  tz: number,
  fw: number,
  fd: number,
  rotation: 0 | 1 | 2 | 3,
  size = PLOT_SIZE,
): { x: number; z: number } {
  const w = rotation % 2 === 0 ? fw : fd;
  const d = rotation % 2 === 0 ? fd : fw;
  const a = tileWorldCenter(tx, tz, size);
  const b = tileWorldCenter(tx + w - 1, tz + d - 1, size);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

export class TerrainMesh {
  readonly group = new THREE.Group();
  private tileMeshes: (THREE.Mesh | null)[] = [];
  private waterMats: THREE.MeshToonMaterial[] = [];
  private size: number;

  constructor(size = PLOT_SIZE) {
    this.size = size;
    this.tileMeshes = Array(size * size).fill(null);
  }

  rebuild(tiles: Terrain[]): void {
    while (this.group.children.length) {
      const c = this.group.children.pop()!;
      this.disposeObject(c);
    }
    this.waterMats = [];
    this.tileMeshes = Array(this.size * this.size).fill(null);

    // Island dirt slab
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(this.size + 0.4, 0.8, this.size + 0.4),
      cachedToon(COLORS.dirt),
    );
    slab.position.y = -0.55;
    slab.receiveShadow = true;
    slab.castShadow = true;
    this.group.add(slab);

    // Surrounding water ring (decorative)
    const ring = new THREE.Mesh(
      new THREE.BoxGeometry(this.size + 8, 0.3, this.size + 8),
      new THREE.MeshToonMaterial({
        color: COLORS.water,
        transparent: true,
        opacity: 0.85,
      }),
    );
    ring.position.y = -0.55;
    this.group.add(ring);

    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        this.rebuildTile(x, z, tiles[idx(x, z, this.size)]!);
      }
    }
  }

  rebuildTile(x: number, z: number, type: Terrain): void {
    const i = idx(x, z, this.size);
    const old = this.tileMeshes[i];
    if (old) {
      this.group.remove(old);
      this.disposeObject(old);
      this.tileMeshes[i] = null;
    }

    const { x: wx, z: wz } = tileWorldCenter(x, z, this.size);
    const checker = (x + z) % 2 === 0;
    let color = COLORS.grassA;
    if (type === "grass") color = checker ? COLORS.grassA : COLORS.grassB;
    else if (type === "path") color = COLORS.path;
    else if (type === "sand") color = COLORS.sand;
    else if (type === "water") color = COLORS.water;

    const mat = new THREE.MeshToonMaterial({ color });
    if (type === "water") {
      mat.transparent = true;
      mat.opacity = 0.9;
      this.waterMats.push(mat);
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.98), mat);
    mesh.position.set(wx, TERRAIN_Y[type], wz);
    mesh.receiveShadow = true;
    mesh.userData.tile = { x, z };
    this.group.add(mesh);
    this.tileMeshes[i] = mesh;
  }

  updateWater(t: number): void {
    for (const m of this.waterMats) {
      const c = m.color;
      const pulse = 0.92 + Math.sin(t * 1.5 + c.g * 10) * 0.04;
      m.opacity = pulse;
    }
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else (mat as THREE.Material).dispose();
      }
    });
  }
}
