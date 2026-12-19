import * as THREE from "three";
import { idx } from "../world";
import type { Terrain, WorldObject } from "../types";
import { tileWorldCenter } from "./terrain";
import { foliageMaterial, setFoliageTime, tuftGeometry } from "./foliage";

function hash(x: number, z: number, salt: number): number {
  const n = Math.sin(x * 91.7 + z * 47.3 + salt * 13.1) * 43758.5453;
  return n - Math.floor(n);
}

export class MeadowDressing {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;

  rebuild(
    tiles: Terrain[],
    objects: WorldObject[],
    size: number,
    occupied: Set<string>,
  ): void {
    this.clear();
    const spots: { x: number; z: number; s: number; r: number }[] = [];
    const phone = window.innerWidth < 800;
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        if (tiles[idx(x, z, size)] !== "grass") continue;
        if (occupied.has(`${x},${z}`)) continue;
        const n = hash(x, z, 1);
        if (n < (phone ? 0.42 : 0.18)) continue;
        const c = tileWorldCenter(x, z, size);
        spots.push({
          x: c.x + (hash(x, z, 2) - 0.5) * 0.55,
          z: c.z + (hash(x, z, 3) - 0.5) * 0.55,
          s: 1.15 + hash(x, z, 4) * 0.7,
          r: hash(x, z, 5) * Math.PI,
        });
      }
    }
    void objects;
    if (!spots.length) return;
    const geo = tuftGeometry();
    const mat = foliageMaterial("tuft", 1);
    mat.side = THREE.DoubleSide;
    this.mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    this.mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    spots.forEach((spot, i) => {
      dummy.position.set(spot.x, 0.03, spot.z);
      dummy.rotation.set(0, spot.r, 0);
      dummy.scale.setScalar(spot.s);
      dummy.updateMatrix();
      this.mesh!.setMatrixAt(i, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.mesh);
  }

  update(time: number): void {
    setFoliageTime(time);
  }

  private clear(): void {
    if (!this.mesh) return;
    this.group.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh = null;
  }
}
