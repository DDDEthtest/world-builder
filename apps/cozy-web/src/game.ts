import * as THREE from "three";
import { AUTOSAVE_MS, CAMERA, COLORS, DAY_LENGTH_MS, PLOT_SIZE } from "./config";
import { catalogByCategory, getCatalogItem } from "./catalog";
import { CozyAudio } from "./audio";
import { HistoryStack } from "./history";
import { createAvatar, animateAvatar } from "./mesh/avatar";
import { buildMesh, disposeObject, setNightGlow } from "./mesh/buildMesh";
import { MeadowDressing } from "./mesh/dressing";
import { tintFoliage } from "./mesh/foliage";
import { SceneGrade } from "./mesh/grade";
import { paintSky } from "./mesh/sky";
import {
  TerrainMesh,
  footprintWorldCenter,
  tileWorldCenter,
  worldToTile,
} from "./mesh/terrain";
import { astar, type Cell } from "./pathfinding";
import {
  exportWorld,
  importWorldFile,
  loadWorld,
  saveWorld,
} from "./persist";
import { Hud } from "./ui/hud";
import {
  canPlace,
  createSeedWorld,
  makeObjId,
  occupancyMap,
  paintTerrain,
  walkableSet,
} from "./world";
import type { TabId, Terrain, WorldObject, WorldState } from "./types";

export class CozyGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private state: WorldState;
  private history = new HistoryStack();
  private audio = new CozyAudio();
  private hud: Hud;
  private terrain: TerrainMesh;
  private dressing = new MeadowDressing();
  private grade: SceneGrade;
  private sun!: THREE.DirectionalLight;
  private avatar: THREE.Group;
  private objectsGroup = new THREE.Group();
  private ghost: THREE.Group | null = null;
  private objectMeshes = new Map<string, THREE.Group>();
  private sky: THREE.CanvasTexture | null = null;
  private skyNight = -1;

  private tab: TabId = "walk";
  private selectedDefId: string | null = "house";
  private terrainBrush: Terrain = "path";
  private placementRot: 0 | 1 | 2 | 3 = 0;
  private camYawSteps = 0;
  private camDistance = CAMERA.distanceDefault;
  private camTarget = new THREE.Vector3();
  private camDesiredYaw = 0;

  private keys = new Set<string>();
  private path: Cell[] = [];
  private playerPos = new THREE.Vector3();
  private playerFacing = 0;
  private moving = false;
  private painting = false;
  private movePickId: string | null = null;
  private night = false;
  private nightAmount = 0;
  private lastAutosave = 0;
  private pointer = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private pinchStartDist = 0;
  private pinchStartZoom = 0;
  private petalSystem: THREE.Points;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.canvas = canvas;
    this.state = loadWorld();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1;

    this.camera = new THREE.PerspectiveCamera(
      CAMERA.fov,
      window.innerWidth / window.innerHeight,
      0.1,
      200,
    );

    this.scene.fog = new THREE.Fog(COLORS.fogDay, 78, 150);
    this.applySky(0);

    this.setupLights();
    this.terrain = new TerrainMesh(this.state.size);
    this.scene.add(this.terrain.group);
    this.scene.add(this.dressing.group);
    this.scene.add(this.objectsGroup);

    this.avatar = createAvatar();
    this.scene.add(this.avatar);

    this.petalSystem = this.createPetals();
    this.scene.add(this.petalSystem);

    this.grade = new SceneGrade(this.renderer, this.scene, this.camera);

    this.hud = new Hud(hudRoot, {
      onTab: (t) => this.setTab(t),
      onSelectItem: (id) => {
        this.selectedDefId = id;
        this.refreshGhost();
      },
      onSelectTerrain: (t) => {
        this.terrainBrush = t;
      },
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onRotate: () => this.rotatePlacement(),
      onScreenshot: () => this.screenshot(),
      onHelp: () => this.hud.showHelp(),
      onMute: () => this.hud.setMuted(this.audio.toggleMute()),
      onExport: () => exportWorld(this.state),
      onImport: (f) => void this.importFile(f),
      onNewPlot: () => this.newPlot(),
      onCamRotate: (d) => this.rotateCamera(d),
    });

    this.bindInput();
    this.reloadFromState(true);
    this.generateThumbs();
    this.setTab("walk");

    window.addEventListener("resize", () => this.onResize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private setupLights(): void {
    const amb = new THREE.AmbientLight(0xfff8f0, 0.50);
    amb.name = "amb";
    this.scene.add(amb);

    const sun = new THREE.DirectionalLight(COLORS.sunDay, 0.66);
    sun.position.set(18, 32, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 1;
    sun.name = "sun";
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);

    const hemi = new THREE.HemisphereLight(COLORS.hemiSky, COLORS.hemiGround, 2.52);
    hemi.name = "hemi";
    this.scene.add(hemi);
    this.fitSunShadow();
  }

  /** Keep the shadow frustum on the rabbit and sized to the visible ground. */
  private fitSunShadow(): void {
    const sun = this.sun;
    if (!sun) return;
    const target = this.camTarget;
    sun.target.position.set(target.x, 0, target.z);
    sun.position.set(target.x + 18, 32, target.z + 14);
    sun.target.updateMatrixWorld();

    const halfH = Math.tan(THREE.MathUtils.degToRad(CAMERA.fov * 0.5)) * this.camDistance;
    const halfW = halfH * this.camera.aspect;
    const stretch = 1 / Math.sin(CAMERA.pitch);
    const extent = THREE.MathUtils.clamp(Math.max(halfW, halfH * stretch) + 7, 16, 28);
    const cam = sun.shadow.camera;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 4;
    cam.far = 90;
    cam.updateProjectionMatrix();
  }

  private createPetals(): THREE.Points {
    const n = 48;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = (Math.random() - 0.5) * PLOT_SIZE;
      positions[i * 3 + 1] = 1 + Math.random() * 4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * PLOT_SIZE;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf2a0c0,
      size: 0.16,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private applySky(night: number): void {
    const bucket = night > 0.5 ? 1 : 0;
    if (bucket === this.skyNight && this.sky) return;
    this.skyNight = bucket;
    this.sky?.dispose();
    this.sky = paintSky(night);
    this.scene.background = this.sky;
  }

  private refreshDressing(): void {
    const occupied = new Set(occupancyMap(this.state).keys());
    this.dressing.rebuild(this.state.tiles, this.state.objects, this.state.size, occupied);
    tintFoliage(this.dressing.group, this.nightAmount);
  }

  private reloadFromState(resetCam = false): void {
    this.terrain.rebuild(this.state.tiles);
    this.terrain.setGridVisible(this.tab !== "walk");
    for (const [, mesh] of this.objectMeshes) {
      this.objectsGroup.remove(mesh);
      disposeObject(mesh);
    }
    this.objectMeshes.clear();
    for (const obj of this.state.objects) this.spawnObjectMesh(obj);
    this.refreshDressing();

    const c = tileWorldCenter(this.state.player.x, this.state.player.z, this.state.size);
    this.playerPos.set(c.x, 0, c.z);
    this.avatar.position.set(c.x, 0, c.z);
    this.path = [];
    if (resetCam) {
      this.camTarget.copy(this.playerPos);
      this.updateCamera(1);
    }
    this.applyDayNight(true);
  }

  private spawnObjectMesh(obj: WorldObject): void {
    const def = getCatalogItem(obj.defId, this.state.customDefs);
    if (!def) return;
    const mesh = buildMesh(def, { nightGlow: this.night });
    const [fw, fd] = def.footprint;
    const pos = footprintWorldCenter(obj.x, obj.z, fw, fd, obj.rotation, this.state.size);
    mesh.position.set(pos.x, 0, pos.z);
    mesh.rotation.y = -obj.rotation * (Math.PI / 2);
    mesh.userData.objectId = obj.id;
    mesh.userData.glowsAtNight = def.glowsAtNight;
    this.objectsGroup.add(mesh);
    this.objectMeshes.set(obj.id, mesh);
    setNightGlow(mesh, this.night);
    tintFoliage(mesh, this.nightAmount);
  }

  private setTab(tab: TabId): void {
    if (tab === "workshop") {
      this.hud.toast("Workshop comes in a later update");
      return;
    }
    this.tab = tab;
    this.movePickId = null;
    this.clearGhost();
    this.hud.setActiveTab(tab);
    this.terrain.setGridVisible(tab !== "walk");

    if (tab === "terrain") {
      this.hud.showPaletteItems("terrain", undefined, undefined, this.terrainBrush);
    } else if (tab === "build" || tab === "furniture" || tab === "plants") {
      const items = catalogByCategory(tab);
      if (!this.selectedDefId || !items.some((i) => i.id === this.selectedDefId)) {
        this.selectedDefId = items[0]?.id ?? null;
      }
      this.hud.showPaletteItems("items", items, this.selectedDefId ?? undefined);
      this.refreshGhost();
    } else {
      this.hud.hidePalette();
    }
  }

  private refreshGhost(): void {
    this.clearGhost();
    if (this.tab !== "build" && this.tab !== "furniture" && this.tab !== "plants" && this.tab !== "move") {
      return;
    }
    const defId = this.tab === "move" && this.movePickId
      ? this.state.objects.find((o) => o.id === this.movePickId)?.defId
      : this.selectedDefId;
    if (!defId) return;
    const def = getCatalogItem(defId, this.state.customDefs);
    if (!def) return;
    this.ghost = buildMesh(def, { ghost: true, valid: true });
    this.ghost.visible = false;
    this.scene.add(this.ghost);
  }

  private clearGhost(): void {
    if (this.ghost) {
      this.scene.remove(this.ghost);
      disposeObject(this.ghost);
      this.ghost = null;
    }
  }

  private rotatePlacement(): void {
    this.placementRot = ((this.placementRot + 1) % 4) as 0 | 1 | 2 | 3;
    this.refreshGhost();
  }

  private rotateCamera(dir: -1 | 1): void {
    this.camYawSteps = (this.camYawSteps + dir + 4) % 4;
    this.camDesiredYaw = this.camYawSteps * (Math.PI / 2);
  }

  private pushHistory(): void {
    this.history.push(this.state);
  }

  private undo(): void {
    const prev = this.history.undo(this.state);
    if (!prev) return;
    this.state = prev;
    this.reloadFromState();
    this.persistSoon();
  }

  private redo(): void {
    const next = this.history.redo(this.state);
    if (!next) return;
    this.state = next;
    this.reloadFromState();
    this.persistSoon();
  }

  private newPlot(): void {
    if (!confirm("Start a new plot? Your current island will be replaced.")) return;
    this.pushHistory();
    this.state = createSeedWorld();
    this.reloadFromState(true);
    saveWorld(this.state);
    this.hud.toast("Fresh island ready");
  }

  private async importFile(file: File): Promise<void> {
    try {
      const world = await importWorldFile(file);
      this.pushHistory();
      this.state = world;
      this.reloadFromState(true);
      saveWorld(this.state);
      this.hud.toast("Island imported");
    } catch {
      this.hud.toast("Could not import that file");
    }
  }

  private persistSoon(): void {
    this.lastAutosave = 0;
  }

  private screenshot(): void {
    if (this.nightAmount > 0.02) this.grade.render();
    else this.renderer.render(this.scene, this.camera);
    const url = this.canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `cozy-world-${Date.now()}.png`;
    a.click();
  }

  private bindInput(): void {
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      this.keys.add(e.key.length === 1 ? k : e.key);
      if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      }
      if ((e.ctrlKey || e.metaKey) && k === "y") {
        e.preventDefault();
        this.redo();
      }
      if (k === "r") this.rotatePlacement();
      if (k === "q") this.rotateCamera(-1);
      if (k === "e") this.rotateCamera(1);
    });
    window.addEventListener("keyup", (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(e.key.length === 1 ? k : e.key);
      this.keys.delete(e.key);
    });

    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.camDistance = THREE.MathUtils.clamp(
        this.camDistance + e.deltaY * 0.02,
        CAMERA.distanceMin,
        CAMERA.distanceMax,
      );
    }, { passive: false });

    this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    this.canvas.addEventListener("pointerup", (e) => this.onPointerUp(e));
    this.canvas.addEventListener("pointercancel", () => {
      this.painting = false;
    });

    this.canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          this.pinchStartDist = this.touchDist(e.touches);
          this.pinchStartZoom = this.camDistance;
        }
      },
      { passive: true },
    );
    this.canvas.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 2) {
          const d = this.touchDist(e.touches);
          const scale = this.pinchStartDist / Math.max(d, 1);
          this.camDistance = THREE.MathUtils.clamp(
            this.pinchStartZoom * scale,
            CAMERA.distanceMin,
            CAMERA.distanceMax,
          );
        }
      },
      { passive: true },
    );
  }

  private touchDist(touches: TouchList): number {
    const a = touches[0]!;
    const b = touches[1]!;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }

  private pickTile(e: PointerEvent): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    const t = worldToTile(hit.x, hit.z, this.state.size);
    if (t.x < 0 || t.z < 0 || t.x >= this.state.size || t.z >= this.state.size) return null;
    return t;
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    const tile = this.pickTile(e);
    if (!tile) return;

    if (this.tab === "walk") {
      this.pathTo(tile.x, tile.z);
      return;
    }
    if (this.tab === "terrain") {
      this.painting = true;
      this.pushHistory();
      this.paintAt(tile.x, tile.z);
      return;
    }
    if (this.tab === "erase") {
      this.eraseAt(tile.x, tile.z);
      return;
    }
    if (this.tab === "move") {
      this.handleMoveTap(tile.x, tile.z);
      return;
    }
    if (this.tab === "build" || this.tab === "furniture" || this.tab === "plants") {
      this.placeAt(tile.x, tile.z);
    }
  }

  private onPointerMove(e: PointerEvent): void {
    const tile = this.pickTile(e);
    if (this.painting && this.tab === "terrain" && tile) {
      this.paintAt(tile.x, tile.z, false);
    }
    if (tile && this.ghost) this.updateGhostAt(tile.x, tile.z);
  }

  private onPointerUp(e: PointerEvent): void {
    this.painting = false;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  private updateGhostAt(x: number, z: number): void {
    if (!this.ghost) return;
    const defId =
      this.tab === "move" && this.movePickId
        ? this.state.objects.find((o) => o.id === this.movePickId)?.defId
        : this.selectedDefId;
    if (!defId) return;
    const def = getCatalogItem(defId, this.state.customDefs);
    if (!def) return;
    const ignore = this.tab === "move" ? this.movePickId ?? undefined : undefined;
    const valid = canPlace(this.state, def, x, z, this.placementRot, ignore);
    const [fw, fd] = def.footprint;
    const pos = footprintWorldCenter(x, z, fw, fd, this.placementRot, this.state.size);
    this.ghost.visible = true;
    this.ghost.position.set(pos.x, 0.05, pos.z);
    this.ghost.rotation.y = -this.placementRot * (Math.PI / 2);
    const tint = valid ? "#7ddea0" : "#e88a8a";
    this.ghost.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const colored = mat as THREE.MeshLambertMaterial;
        if (colored.color) colored.color.set(tint);
      }
    });
  }

  private paintAt(x: number, z: number, record = true): void {
    if (record === false) {
      /* history already pushed on pointerdown */
    }
    paintTerrain(this.state.tiles, x, z, this.terrainBrush, this.state.size);
    this.terrain.rebuild(this.state.tiles);
    this.terrain.setGridVisible(this.tab !== "walk");
    this.terrain.setNight(this.nightAmount);
    this.refreshDressing();
    this.audio.paint();
    this.persistSoon();
  }

  private placeAt(x: number, z: number): void {
    if (!this.selectedDefId) return;
    const def = getCatalogItem(this.selectedDefId, this.state.customDefs);
    if (!def) return;
    if (!canPlace(this.state, def, x, z, this.placementRot)) {
      this.hud.toast("Can't place there");
      return;
    }
    this.pushHistory();
    const obj: WorldObject = {
      id: makeObjId(),
      defId: def.id,
      x,
      z,
      rotation: this.placementRot,
    };
    this.state.objects.push(obj);
    this.spawnObjectMesh(obj);
    this.refreshDressing();
    const mesh = this.objectMeshes.get(obj.id);
    if (mesh) {
      mesh.scale.set(1.15, 0.85, 1.15);
      const start = performance.now();
      const pop = () => {
        const t = Math.min(1, (performance.now() - start) / 180);
        const s = 1 + Math.sin(t * Math.PI) * 0.12 * (1 - t);
        mesh.scale.setScalar(s);
        if (t < 1) requestAnimationFrame(pop);
        else mesh.scale.set(1, 1, 1);
      };
      requestAnimationFrame(pop);
    }
    this.audio.plop();
    if (this.ghost) this.ghost.visible = false;
    this.persistSoon();
  }

  private eraseAt(x: number, z: number): void {
    const occ = occupancyMap(this.state);
    const id = occ.get(`${x},${z}`);
    if (!id) return;
    this.pushHistory();
    this.state.objects = this.state.objects.filter((o) => o.id !== id);
    const mesh = this.objectMeshes.get(id);
    if (mesh) {
      this.objectsGroup.remove(mesh);
      disposeObject(mesh);
      this.objectMeshes.delete(id);
    }
    this.refreshDressing();
    this.audio.erase();
    this.persistSoon();
  }

  private handleMoveTap(x: number, z: number): void {
    if (!this.movePickId) {
      const occ = occupancyMap(this.state);
      const id = occ.get(`${x},${z}`);
      if (!id) {
        this.hud.toast("Tap an object to pick up");
        return;
      }
      this.movePickId = id;
      const obj = this.state.objects.find((o) => o.id === id)!;
      this.placementRot = obj.rotation;
      this.refreshGhost();
      const mesh = this.objectMeshes.get(id);
      if (mesh) mesh.visible = false;
      this.hud.toast("Tap to place");
      return;
    }

    const obj = this.state.objects.find((o) => o.id === this.movePickId);
    if (!obj) {
      this.movePickId = null;
      return;
    }
    const def = getCatalogItem(obj.defId, this.state.customDefs);
    if (!def || !canPlace(this.state, def, x, z, this.placementRot, obj.id)) {
      this.hud.toast("Can't place there");
      return;
    }
    this.pushHistory();
    obj.x = x;
    obj.z = z;
    obj.rotation = this.placementRot;
    const mesh = this.objectMeshes.get(obj.id);
    if (mesh) {
      const [fw, fd] = def.footprint;
      const pos = footprintWorldCenter(x, z, fw, fd, obj.rotation, this.state.size);
      mesh.position.set(pos.x, 0, pos.z);
      mesh.rotation.y = -obj.rotation * (Math.PI / 2);
      mesh.visible = true;
    }
    this.movePickId = null;
    this.clearGhost();
    this.refreshDressing();
    this.audio.plop();
    this.persistSoon();
  }

  private pathTo(x: number, z: number): void {
    const start: Cell = {
      x: Math.round(worldToTile(this.playerPos.x, this.playerPos.z, this.state.size).x),
      z: Math.round(worldToTile(this.playerPos.x, this.playerPos.z, this.state.size).z),
    };
    const st = worldToTile(this.playerPos.x, this.playerPos.z, this.state.size);
    start.x = st.x;
    start.z = st.z;
    const walkable = walkableSet(this.state);
    const path = astar(start, { x, z }, walkable);
    if (!path || path.length < 2) {
      return;
    }
    this.path = path.slice(1);
  }

  private generateThumbs(): void {
    const thumbRenderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    thumbRenderer.setSize(96, 96);
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
    thumbRenderer.toneMapping = THREE.NoToneMapping;
    const thumbScene = new THREE.Scene();
    thumbScene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const dl = new THREE.DirectionalLight(0xffffff, 0.8);
    dl.position.set(2, 4, 3);
    thumbScene.add(dl);
    const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    cam.position.set(2.8, 2.8, 2.8);
    cam.lookAt(0, 0.8, 0);

    for (const item of [
      ...catalogByCategory("build"),
      ...catalogByCategory("furniture"),
      ...catalogByCategory("plants"),
    ]) {
      const mesh = buildMesh(item);
      thumbScene.add(mesh);
      thumbRenderer.render(thumbScene, cam);
      const url = thumbRenderer.domElement.toDataURL("image/png");
      this.hud.setThumb(item.id, url);
      thumbScene.remove(mesh);
      disposeObject(mesh);
    }
    thumbRenderer.dispose();
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.grade.resize(w, h, this.renderer.getPixelRatio());
  }

  private nightFromClock(t: number): number {
    if (t >= 0.22 && t <= 0.72) return 0;
    if (t < 0.16 || t > 0.8) return 1;
    if (t < 0.22) return 1 - (t - 0.16) / 0.06;
    return (t - 0.72) / 0.08;
  }

  private applyDayNight(force = false): void {
    const phase = ((this.state.dayOffsetMs % DAY_LENGTH_MS) + DAY_LENGTH_MS) % DAY_LENGTH_MS;
    const t = phase / DAY_LENGTH_MS;
    const amount = this.nightFromClock(t);
    const night = amount > 0.55;
    const changed = night !== this.night || force || Math.abs(amount - this.nightAmount) > 0.02;
    this.nightAmount = amount;
    this.night = night;
    if (!changed) {
      this.updateClockLabel(t, night);
      return;
    }

    const sun = this.scene.getObjectByName("sun") as THREE.DirectionalLight;
    const amb = this.scene.getObjectByName("amb") as THREE.AmbientLight;
    const hemi = this.scene.getObjectByName("hemi") as THREE.HemisphereLight;
    this.scene.fog = new THREE.Fog(
      night ? COLORS.fogNight : COLORS.fogDay,
      night ? 52 : 78,
      night ? 110 : 150,
    );
    if (sun) {
      sun.color.set(night ? COLORS.sunNight : COLORS.sunDay);
      sun.intensity = THREE.MathUtils.lerp(0.66, 0.18, amount);
    }
    if (amb) amb.intensity = THREE.MathUtils.lerp(0.50, 0.18, amount);
    if (hemi) hemi.intensity = THREE.MathUtils.lerp(2.52, 0.58, amount);
    this.applySky(amount);
    this.terrain.setNight(amount);
    this.grade.setNight(amount);
    for (const mesh of this.objectMeshes.values()) {
      setNightGlow(mesh, night);
      tintFoliage(mesh, amount);
    }
    tintFoliage(this.dressing.group, amount);
    this.updateClockLabel(t, night);
  }

  private updateClockLabel(t: number, night: boolean): void {
    const minutes = Math.floor(t * 24 * 60);
    const hh = Math.floor(minutes / 60) % 24;
    const mm = minutes % 60;
    const day = Math.floor(this.state.dayOffsetMs / DAY_LENGTH_MS) + 1;
    this.hud.updateClock(
      `Day ${day} · ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
      night,
    );
  }

  private updateCamera(dtFactor: number): void {
    this.camTarget.lerp(this.playerPos, 1 - Math.pow(1 - CAMERA.followLerp, dtFactor));
    const yaw = this.camDesiredYaw;
    const offset = new THREE.Vector3(
      Math.sin(yaw) * this.camDistance * Math.cos(CAMERA.pitch),
      this.camDistance * Math.sin(CAMERA.pitch),
      Math.cos(yaw) * this.camDistance * Math.cos(CAMERA.pitch),
    );
    this.camera.position.copy(this.camTarget).add(offset);
    this.camera.lookAt(this.camTarget.x, this.camTarget.y + 0.5, this.camTarget.z);
    this.fitSunShadow();
  }

  private updatePlayer(dt: number): void {
    let dx = 0;
    let dz = 0;
    if (this.keys.has("w") || this.keys.has("ArrowUp")) dz -= 1;
    if (this.keys.has("s") || this.keys.has("ArrowDown")) dz += 1;
    if (this.keys.has("a") || this.keys.has("ArrowLeft")) dx -= 1;
    if (this.keys.has("d") || this.keys.has("ArrowRight")) dx += 1;

    if (dx !== 0 || dz !== 0) {
      this.path = [];
      const yaw = this.camDesiredYaw;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const rdx = dx * cos + dz * sin;
      const rdz = -dx * sin + dz * cos;
      const len = Math.hypot(rdx, rdz) || 1;
      const speed = 3.2;
      this.tryMovePlayer((rdx / len) * speed * dt, (rdz / len) * speed * dt);
      this.playerFacing = Math.atan2(rdx, rdz);
      this.moving = true;
    } else if (this.path.length) {
      const next = this.path[0]!;
      const target = tileWorldCenter(next.x, next.z, this.state.size);
      const toX = target.x - this.playerPos.x;
      const toZ = target.z - this.playerPos.z;
      const dist = Math.hypot(toX, toZ);
      const step = 3.2 * dt;
      if (dist <= step) {
        this.playerPos.x = target.x;
        this.playerPos.z = target.z;
        this.path.shift();
      } else {
        this.tryMovePlayer((toX / dist) * step, (toZ / dist) * step);
      }
      this.playerFacing = Math.atan2(toX, toZ);
      this.moving = true;
    } else {
      this.moving = false;
    }

    this.avatar.position.x = this.playerPos.x;
    this.avatar.position.z = this.playerPos.z;
    this.avatar.rotation.y = this.playerFacing;
    animateAvatar(this.avatar, this.clock.elapsedTime, this.moving);

    const tile = worldToTile(this.playerPos.x, this.playerPos.z, this.state.size);
    this.state.player.x = tile.x;
    this.state.player.z = tile.z;
  }

  private tryMovePlayer(dx: number, dz: number): void {
    const walkable = walkableSet(this.state);
    const next = this.playerPos.clone();
    next.x += dx;
    const t1 = worldToTile(next.x, next.z, this.state.size);
    if (walkable.has(`${t1.x},${t1.z}`)) this.playerPos.x = next.x;
    else next.x = this.playerPos.x;

    next.z += dz;
    const t2 = worldToTile(next.x, next.z, this.state.size);
    if (walkable.has(`${t2.x},${t2.z}`)) this.playerPos.z = next.z;
  }

  private faceLeaves(): void {
    const turn = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        if (!obj.userData.leaf) return;
        obj.quaternion.copy(this.camera.quaternion);
        const parent = obj.parent;
        if (parent) {
          const pq = new THREE.Quaternion();
          parent.getWorldQuaternion(pq);
          obj.quaternion.premultiply(pq.invert());
        }
      });
    };
    for (const mesh of this.objectMeshes.values()) turn(mesh);
    if (this.ghost) turn(this.ghost);
  }

  private spinMills(dt: number): void {
    for (const mesh of this.objectMeshes.values()) {
      const spin = mesh.userData.spin as THREE.Object3D | undefined;
      if (spin) spin.rotation.z += dt * 0.8;
    }
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.state.dayOffsetMs += dt * 1000;
    this.updatePlayer(dt);
    this.updateCamera(dt * 60);
    this.terrain.updateWater(this.clock.elapsedTime);
    this.dressing.update(this.clock.elapsedTime);
    this.applyDayNight();
    this.faceLeaves();
    this.spinMills(dt);

    const pos = this.petalSystem.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * (0.3 + (i % 5) * 0.05);
      let x = pos.getX(i) + Math.sin(this.clock.elapsedTime + i) * dt * 0.2;
      if (y < 0.2) {
        y = 3 + Math.random() * 2;
        x = (Math.random() - 0.5) * PLOT_SIZE;
        pos.setZ(i, (Math.random() - 0.5) * PLOT_SIZE);
      }
      pos.setY(i, y);
      pos.setX(i, x);
    }
    pos.needsUpdate = true;

    this.lastAutosave += dt * 1000;
    if (this.lastAutosave >= AUTOSAVE_MS) {
      this.lastAutosave = 0;
      saveWorld(this.state);
    }

    if (this.nightAmount > 0.02) this.grade.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
