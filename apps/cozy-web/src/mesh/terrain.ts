import * as THREE from "three";
import { COLORS, PLOT_SIZE, TILE } from "../config";
import { idx } from "../world";
import type { Terrain } from "../types";
import { lambertMaterial } from "./materials";

const PX = 20;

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

function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function tileAt(tiles: Terrain[], x: number, z: number, size: number): Terrain | null {
  if (x < 0 || z < 0 || x >= size || z >= size) return null;
  return tiles[idx(x, z, size)] ?? null;
}

export class TerrainMesh {
  readonly group = new THREE.Group();
  private size: number;
  private ground: THREE.Mesh | null = null;
  private water: THREE.Mesh | null = null;
  private sea: THREE.Mesh | null = null;
  private cliff: THREE.Mesh | null = null;
  private grid: THREE.LineSegments | null = null;
  private groundTex: THREE.CanvasTexture | null = null;
  private waterTex: THREE.CanvasTexture | null = null;
  private groundMat: THREE.MeshLambertMaterial | null = null;
  private waterMat: THREE.MeshLambertMaterial | null = null;
  private seaMat: THREE.MeshLambertMaterial | null = null;
  private night = 0;
  private gridVisible = false;

  constructor(size = PLOT_SIZE) {
    this.size = size;
  }

  setGridVisible(visible: boolean): void {
    this.gridVisible = visible;
    if (this.grid) this.grid.visible = visible;
  }

  setNight(night: number): void {
    this.night = night;
    const tint = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(1, 0.62, night),
      THREE.MathUtils.lerp(1, 0.7, night),
      THREE.MathUtils.lerp(1, 0.95, night),
    );
    this.groundMat?.color.copy(tint);
    this.waterMat?.color.set(night > 0.5 ? "#3d6f8c" : "#ffffff");
    this.seaMat?.color.set(night > 0.5 ? "#1d3c58" : COLORS.water);
  }

  rebuild(tiles: Terrain[]): void {
    this.clear();

    this.groundTex = this.paintGround(tiles);
    this.groundMat = lambertMaterial("#ffffff", { map: this.groundTex });
    this.groundMat.flatShading = false;
    const groundGeo = new THREE.PlaneGeometry(this.size, this.size);
    groundGeo.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(groundGeo, this.groundMat);
    this.ground.position.y = 0.03;
    this.ground.receiveShadow = true;
    this.group.add(this.ground);

    this.waterTex = this.paintRipple();
    this.waterMat = lambertMaterial("#ffffff", {
      map: this.waterTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.waterMat.flatShading = false;
    const waterGeo = this.waterGeometry(tiles);
    if (waterGeo) {
      this.water = new THREE.Mesh(waterGeo, this.waterMat);
      this.water.position.y = 0.045;
      this.water.receiveShadow = true;
      this.group.add(this.water);
    }

    const cliffGeo = new THREE.BoxGeometry(this.size + 0.9, 5.2, this.size + 0.9, 1, 5, 1);
    this.paintCliffBands(cliffGeo);
    const cliffMat = lambertMaterial("#ffffff", { vertexColors: true });
    this.cliff = new THREE.Mesh(cliffGeo, cliffMat);
    this.cliff.position.y = -2.62;
    this.cliff.castShadow = true;
    this.cliff.receiveShadow = true;
    this.group.add(this.cliff);

    this.seaMat = lambertMaterial(COLORS.water, {
      transparent: true,
      opacity: 0.92,
    });
    this.seaMat.flatShading = false;
    const seaGeo = new THREE.CircleGeometry(this.size * 0.95, 48);
    seaGeo.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(seaGeo, this.seaMat);
    this.sea.position.y = -1.85;
    this.group.add(this.sea);

    this.grid = this.buildGrid();
    this.grid.visible = this.gridVisible;
    this.group.add(this.grid);
    this.setNight(this.night);
  }

  updateWater(t: number): void {
    if (this.waterTex) {
      this.waterTex.offset.x = (t * 0.015) % 1;
      this.waterTex.offset.y = (t * 0.01) % 1;
    }
    if (this.sea) this.sea.position.y = -1.85 + Math.sin(t * 0.7) * 0.03;
  }

  private paintGround(tiles: Terrain[]): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = this.size * PX;
    canvas.height = this.size * PX;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = COLORS.grassA;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const type = tiles[idx(x, z, this.size)]!;
        const cx = (x + 0.5) * PX;
        const cz = (z + 0.5) * PX;
        if (type === "grass") {
          const n = hash2(x, z);
          ctx.fillStyle = n > 0.55 ? COLORS.grassB : COLORS.grassA;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(cx, cz, PX * 0.72, PX * 0.62, n, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }

    this.stampSoft(ctx, tiles, "sand", COLORS.sand, PX * 0.78);
    this.stampSoft(ctx, tiles, "path", COLORS.path, PX * 0.92);
    this.stampSoft(ctx, tiles, "water", "#4aa3c4", PX * 0.62);
    this.connect(ctx, tiles, "path", COLORS.path, PX * 0.62);
    this.connect(ctx, tiles, "water", "#4aa3c4", PX * 0.5);

    const fleck = new THREE.Color(COLORS.grassFleck);
    ctx.fillStyle = `rgba(${Math.round(fleck.r * 255)}, ${Math.round(fleck.g * 255)}, ${Math.round(fleck.b * 255)}, 0.22)`;
    for (let i = 0; i < this.size * 18; i++) {
      const x = hash2(i, 2.2) * canvas.width;
      const y = hash2(i, 8.4) * canvas.height;
      ctx.fillRect(x, y, 1.4, 1.4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  private stampSoft(
    ctx: CanvasRenderingContext2D,
    tiles: Terrain[],
    type: Terrain,
    color: string,
    radius: number,
  ): void {
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        if (tiles[idx(x, z, this.size)] !== type) continue;
        const cx = (x + 0.5) * PX;
        const cz = (z + 0.5) * PX;
        const g = ctx.createRadialGradient(cx, cz, radius * 0.25, cx, cz, radius);
        g.addColorStop(0, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cz, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private connect(
    ctx: CanvasRenderingContext2D,
    tiles: Terrain[],
    type: Terrain,
    color: string,
    width: number,
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        if (tileAt(tiles, x, z, this.size) !== type) continue;
        const cx = (x + 0.5) * PX;
        const cz = (z + 0.5) * PX;
        for (const [dx, dz] of [
          [1, 0],
          [0, 1],
        ] as const) {
          if (tileAt(tiles, x + dx, z + dz, this.size) !== type) continue;
          ctx.beginPath();
          ctx.moveTo(cx, cz);
          ctx.lineTo((x + dx + 0.5) * PX, (z + dz + 0.5) * PX);
          ctx.stroke();
        }
      }
    }
  }

  private paintRipple(): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#6ebbd6";
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(20 + i * 12, 30 + (i % 3) * 24, 18, 6, 0.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.needsUpdate = true;
    return tex;
  }

  private waterGeometry(tiles: Terrain[]): THREE.BufferGeometry | null {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let v = 0;
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        if (tiles[idx(x, z, this.size)] !== "water") continue;
        const { x: wx, z: wz } = tileWorldCenter(x, z, this.size);
        const h = 0.52;
        positions.push(wx - h, 0, wz - h, wx + h, 0, wz - h, wx + h, 0, wz + h, wx - h, 0, wz + h);
        uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
        indices.push(v, v + 2, v + 1, v, v + 3, v + 2);
        v += 4;
      }
    }
    if (!v) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private paintCliffBands(geo: THREE.BufferGeometry): void {
    const pos = geo.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color("#c4a06a");
    const mid = new THREE.Color("#a67c52");
    const low = new THREE.Color("#7d5a3c");
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + 2.6) / 5.2, 0, 1);
      if (t > 0.72) c.copy(top);
      else if (t > 0.38) c.copy(mid);
      else c.copy(low);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }

  private buildGrid(): THREE.LineSegments {
    const pts: number[] = [];
    const half = this.size / 2;
    const y = 0.055;
    for (let i = 0; i <= this.size; i++) {
      const p = -half + i;
      pts.push(-half, y, p, half, y, p);
      pts.push(p, y, -half, p, y, half);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: "#f4fff0",
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    return new THREE.LineSegments(geo, mat);
  }

  private clear(): void {
    while (this.group.children.length) {
      const child = this.group.children.pop()!;
      child.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh || (o as THREE.LineSegments).isLineSegments) {
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else (mat as THREE.Material | undefined)?.dispose();
        }
      });
    }
    this.groundTex?.dispose();
    this.waterTex?.dispose();
    this.ground = null;
    this.water = null;
    this.sea = null;
    this.cliff = null;
    this.grid = null;
    this.groundTex = null;
    this.waterTex = null;
    this.groundMat = null;
    this.waterMat = null;
    this.seaMat = null;
  }
}
