import {
  Application,
  Assets,
  Container,
  FederatedPointerEvent,
  Graphics,
  Sprite,
  Text,
  Texture,
} from "pixi.js";
import {
  ARROW_DELTA,
  PLOT_SIZE,
  TILE_HALF_H,
  TILE_HALF_W,
  astar,
  buildingDoorOutside,
  compareDepth,
  facingFromStep,
  gridToScreen,
  interiorEntryCell,
  screenToGrid,
  spriteAnchor,
  walkableCells,
  type ArrowKey,
  type Cell,
  type PlacementLike,
} from "@iso/shared";
import { assetUrl } from "./api";

/** Safe inset as a fraction of the viewport — avatar outside this band nudges the camera. */
const VIEW_MARGIN = 0.18;
/** Minimum fraction of min(screen w,h) of the plot/room that must stay visible when panning. */
const BOUNDS_PAD = 0.25;

export type ScenePlacement = PlacementLike & {
  id: string;
  designId: string;
  imageUrl: string;
  interiorImageUrl?: string | null;
  collectible?: boolean;
  editionSize?: number | null;
  stockLeft?: number;
  space: "plot" | "interior";
  buildingPlacementId?: string | null;
  presetName?: string;
  hasInterior?: boolean;
  interiorW?: number;
  interiorD?: number;
  kind?: string;
};

export type PlotSceneCallbacks = {
  onHoverCell?: (cell: Cell | null) => void;
  onSelectPlacement?: (p: ScenePlacement | null) => void;
  onEnterBuilding?: (building: ScenePlacement) => void;
  onExitInterior?: () => void;
};

type Facing = "down-left" | "down-right" | "up-left" | "up-right";

const ALL_FACINGS: Facing[] = ["down-left", "down-right", "up-left", "up-right"];

export class PlotScene {
  app: Application;
  world = new Container();
  groundLayer = new Container();
  entityLayer = new Container();
  overlayLayer = new Container();
  avatar!: Sprite;
  placements: ScenePlacement[] = [];
  mode: "plot" | "interior" = "plot";
  activeBuilding: ScenePlacement | null = null;
  grid = { width: PLOT_SIZE, depth: PLOT_SIZE };
  entrance: Cell = { gx: Math.floor(PLOT_SIZE / 2), gy: PLOT_SIZE - 1 };
  avatarCell: Cell;
  path: Cell[] = [];
  facing: Facing = "down-left";
  zoom = 1;
  isOwner = true;
  footprintPreview: { w: number; d: number } | null = null;
  selectedFootprintCell: Cell | null = null;
  private dragging = false;
  /** True once a pan drag moved enough to count as a pan (not a click). */
  private panMoved = false;
  /** Suppress the pointertap that follows a pan gesture. */
  private suppressTap = false;
  private lastPan = { x: 0, y: 0 };
  private groundTex: Texture | null = null;
  private avatarTextures = new Map<Facing, Texture>();
  private pressedArrows = new Set<ArrowKey>();
  private lastArrow: ArrowKey | null = null;
  private stockLabels = new Map<string, Text>();
  /** Last canvas size — re-nudge/clamp when the host resizes. */
  private lastScreen = { w: 0, h: 0 };
  callbacks: PlotSceneCallbacks;

  constructor(private host: HTMLElement, callbacks: PlotSceneCallbacks = {}) {
    this.callbacks = callbacks;
    this.app = new Application();
    this.avatarCell = { ...this.entrance };
  }

  async init() {
    await this.app.init({
      backgroundAlpha: 0,
      antialias: true,
      resizeTo: this.host,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    this.host.appendChild(this.app.canvas);

    this.world.addChild(this.groundLayer, this.entityLayer, this.overlayLayer);
    this.app.stage.addChild(this.world);

    try {
      this.groundTex = Texture.from("/storage/ground-tile.png");
    } catch {
      const g = new Graphics();
      g.moveTo(32, 0).lineTo(64, 16).lineTo(32, 32).lineTo(0, 16).closePath().fill(0x8fbc8f);
      this.groundTex = this.app.renderer.generateTexture(g);
    }

    await this.loadAvatarTextures();
    this.avatar = new Sprite(this.avatarTexture("down-left"));
    this.avatar.anchor.set(0.5, 1);
    this.entityLayer.addChild(this.avatar);
    // Sync feet to entrance before any camera math — otherwise first-tick
    // ensureAvatarVisible frames the default (0,0) sprite and hides the avatar.
    this.syncAvatarSprite();
    this.centerOnEntrance();
    this.drawGround();
    this.bindInput();
    this.app.ticker.add(() => this.tick());
  }

  private async loadAvatarTextures() {
    await Promise.all(
      ALL_FACINGS.map(async (facing) => {
        // Prefer Vite-served public assets so localhost works without API seed.
        const urls = [`/avatars/${facing}.png`, `/storage/avatars/${facing}.png`];
        let loaded: Texture | null = null;
        for (const url of urls) {
          try {
            loaded = await Assets.load<Texture>(url);
            break;
          } catch (err) {
            console.warn(`Avatar texture failed: ${url}`, err);
          }
        }
        this.avatarTextures.set(facing, loaded ?? this.fallbackAvatarTexture(facing));
      }),
    );
  }

  private avatarTexture(facing: Facing): Texture {
    return this.avatarTextures.get(facing) ?? Texture.WHITE;
  }

  private fallbackAvatarTexture(facing: Facing): Texture {
    const g = new Graphics();
    const lean = facing === "down-right" || facing === "up-right" ? 2 : -2;
    g.ellipse(32 + lean, 88, 14, 5).fill({ color: 0x000000, alpha: 0.2 });
    g.circle(32 + lean, 28, 16).fill(0xf0c987).stroke({ width: 1.5, color: 0x5b4636 });
    g.roundRect(24 + lean, 42, 16, 28, 6).fill(0xf0c987).stroke({ width: 1.5, color: 0x5b4636 });
    g.roundRect(20 + lean * 1.5, 70, 8, 16, 3).fill(0x6b5344);
    g.roundRect(36 + lean * 1.5, 70, 8, 16, 3).fill(0x6b5344);
    return this.app.renderer.generateTexture(g);
  }

  setOwner(isOwner: boolean) {
    this.isOwner = isOwner;
  }

  setFootprintPreview(size: { w: number; d: number } | null) {
    this.footprintPreview = size;
    this.redrawOverlay();
  }

  async setPlacements(list: ScenePlacement[]) {
    this.placements = list.filter((p) =>
      this.mode === "plot" ? p.space === "plot" : p.space === "interior" && p.buildingPlacementId === this.activeBuilding?.id,
    );
    await this.redrawEntities();
  }

  async enterBuilding(building: ScenePlacement) {
    this.mode = "interior";
    this.activeBuilding = building;
    this.grid = {
      width: building.interiorW || 8,
      depth: building.interiorD || 8,
    };
    this.entrance = interiorEntryCell(this.grid.width, this.grid.depth);
    this.avatarCell = { ...this.entrance };
    this.path = [];
    this.drawGround();
    this.centerOnEntrance();
    this.callbacks.onEnterBuilding?.(building);
  }

  exitInterior() {
    this.mode = "plot";
    const building = this.activeBuilding;
    this.activeBuilding = null;
    this.grid = { width: PLOT_SIZE, depth: PLOT_SIZE };
    this.entrance = { gx: Math.floor(PLOT_SIZE / 2), gy: PLOT_SIZE - 1 };
    if (building) {
      const door = buildingDoorOutside(building);
      this.avatarCell = door;
    } else {
      this.avatarCell = { ...this.entrance };
    }
    this.path = [];
    this.drawGround();
    this.centerOnCell(this.avatarCell);
    this.callbacks.onExitInterior?.();
  }

  private drawGround() {
    this.groundLayer.removeChildren();
    for (let gx = 0; gx < this.grid.width; gx++) {
      for (let gy = 0; gy < this.grid.depth; gy++) {
        const { sx, sy } = gridToScreen(gx, gy);
        if (this.groundTex) {
          const s = new Sprite(this.groundTex);
          s.anchor.set(0.5, 0);
          s.position.set(sx, sy);
          s.eventMode = "none";
          this.groundLayer.addChild(s);
        } else {
          const g = new Graphics();
          g.moveTo(sx, sy)
            .lineTo(sx + 32, sy + 16)
            .lineTo(sx, sy + 32)
            .lineTo(sx - 32, sy + 16)
            .closePath()
            .fill(0x8fbc8f)
            .stroke({ width: 1, color: 0x6a9a6a, alpha: 0.5 });
          this.groundLayer.addChild(g);
        }
      }
    }

    // Interior background hint
    if (this.mode === "interior" && this.activeBuilding?.interiorImageUrl) {
      const bg = Sprite.from(assetUrl(this.activeBuilding.interiorImageUrl));
      bg.alpha = 0.85;
      const origin = gridToScreen(0, 0);
      bg.position.set(origin.sx - 256, origin.sy - 40);
      this.groundLayer.addChildAt(bg, 0);
    }
  }

  private async redrawEntities() {
    // keep avatar
    const avatar = this.avatar;
    this.entityLayer.removeChildren();
    this.entityLayer.addChild(avatar);
    this.stockLabels.clear();

    const sorted = [...this.placements].sort(compareDepth);
    for (const p of sorted) {
      const tex = Texture.from(assetUrl(p.imageUrl));
      const spr = new Sprite(tex);
      const anchor = spriteAnchor(p.w, p.d, p.h || 1);
      spr.anchor.set(anchor.ax / Math.max(spr.texture.width, 1), anchor.ay / Math.max(spr.texture.height, 1));
      // After texture loads, fix anchor using known canvas size
      const { sx, sy } = gridToScreen(p.gx + p.w, p.gy + p.d);
      // Anchor maps to (gx+w, gy+d); sprite position at that screen point
      spr.position.set(sx, sy);
      // Better: position at footprint origin + use anchor
      const origin = gridToScreen(p.gx, p.gy);
      spr.anchor.set(0, 0);
      // Use documented anchor in pixels relative to sprite
      const aw = p.w * 32;
      const ah = 16 * (p.w + p.d) + 32 * (p.h || 1);
      spr.anchor.set(aw / (p.w + p.d) / 32, 1); // fallback
      // Position so front corner of footprint sits at grid corner
      const front = gridToScreen(p.gx + p.w, p.gy + p.d);
      spr.anchor.set(aw / ((p.w + p.d) * 32), ah / (((p.w + p.d) * 16) + (p.h || 1) * 32));
      spr.position.set(front.sx, front.sy);
      spr.eventMode = "static";
      spr.cursor = "pointer";
      spr.on("pointertap", (e: FederatedPointerEvent) => {
        e.stopPropagation();
        this.callbacks.onSelectPlacement?.(p);
      });
      this.entityLayer.addChild(spr);

      if (p.collectible && p.editionSize) {
        const label = new Text({
          text: `${p.stockLeft ?? 0} of ${p.editionSize} left`,
          style: { fontSize: 12, fill: 0x1f2a24, fontFamily: "Nunito" },
        });
        label.position.set(front.sx - 30, front.sy - ah - 12);
        this.entityLayer.addChild(label);
        this.stockLabels.set(p.id, label);
      }
      void origin;
    }
    this.syncAvatarSprite();
    this.ensureAvatarVisible();
  }

  private syncAvatarSprite() {
    const { sx, sy } = gridToScreen(this.avatarCell.gx + 0.5, this.avatarCell.gy + 0.5);
    this.avatar.texture = this.avatarTexture(this.facing);
    this.avatar.position.set(sx, sy + 8);
    // depth: re-add avatar among entities roughly
  }

  /**
   * Avatar feet (and approximate head) in screen pixels.
   * Edge-nudge only — never hard-locks the camera to the avatar center, so
   * intentional shift-drag framing is preserved until the avatar hits the margin.
   */
  private avatarScreenPosition(): { feetX: number; feetY: number; headY: number } {
    const localX = this.avatar.position.x;
    const localY = this.avatar.position.y;
    const feetX = this.world.x + localX * this.zoom;
    const feetY = this.world.y + localY * this.zoom;
    const spriteH = this.avatar.texture?.height || 96;
    const headY = feetY - spriteH * this.zoom;
    return { feetX, feetY, headY };
  }

  /** Local-space AABB of the current plot or interior ground diamond. */
  private gridWorldBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    const { width, depth } = this.grid;
    return {
      minX: -depth * TILE_HALF_W,
      maxX: width * TILE_HALF_W,
      minY: 0,
      maxY: (width + depth) * TILE_HALF_H,
    };
  }

  /**
   * Keep some of the active grid on-screen so pan/nudge cannot drift into empty void.
   * Iso diamonds always leave corner voids — that is fine.
   */
  private clampWorldToBounds(): void {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return;

    const { minX, maxX, minY, maxY } = this.gridWorldBounds();
    const pad = BOUNDS_PAD * Math.min(sw, sh);
    const left = this.world.x + minX * this.zoom;
    const right = this.world.x + maxX * this.zoom;
    const top = this.world.y + minY * this.zoom;
    const bottom = this.world.y + maxY * this.zoom;

    if (right < pad) this.world.x += pad - right;
    if (left > sw - pad) this.world.x -= left - (sw - pad);
    if (bottom < pad) this.world.y += pad - bottom;
    if (top > sh - pad) this.world.y -= top - (sh - pad);
  }

  /**
   * If the avatar sits outside the safe inset, nudge world pan just enough to
   * bring them back — reveals more of the 50×50 as they walk toward edges.
   */
  private ensureAvatarVisible(): void {
    if (!this.avatar) {
      this.clampWorldToBounds();
      return;
    }

    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return;

    const marginX = sw * VIEW_MARGIN;
    const marginY = sh * VIEW_MARGIN;
    const { feetX, feetY, headY } = this.avatarScreenPosition();

    if (feetX < marginX) this.world.x += marginX - feetX;
    else if (feetX > sw - marginX) this.world.x -= feetX - (sw - marginX);

    if (headY < marginY) this.world.y += marginY - headY;
    if (feetY > sh - marginY) this.world.y -= feetY - (sh - marginY);

    this.clampWorldToBounds();
  }

  private currentWalkable() {
    const blockers = this.placements.filter((p) => p.space === (this.mode === "plot" ? "plot" : "interior"));
    return walkableCells(this.grid, blockers);
  }

  private bindInput() {
    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = this.app.screen;

    this.app.stage.on("pointerdown", (e: FederatedPointerEvent) => {
      if (e.button === 1 || e.button === 2 || e.shiftKey) {
        this.dragging = true;
        this.panMoved = false;
        this.lastPan = { x: e.globalX, y: e.globalY };
        return;
      }
    });
    this.app.stage.on("pointerup", () => {
      if (this.dragging && this.panMoved) this.suppressTap = true;
      this.dragging = false;
      this.panMoved = false;
    });
    this.app.stage.on("pointerupoutside", () => {
      if (this.dragging && this.panMoved) this.suppressTap = true;
      this.dragging = false;
      this.panMoved = false;
    });
    this.app.stage.on("pointermove", (e: FederatedPointerEvent) => {
      if (this.dragging) {
        const dx = e.globalX - this.lastPan.x;
        const dy = e.globalY - this.lastPan.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) this.panMoved = true;
        this.world.x += dx;
        this.world.y += dy;
        this.lastPan = { x: e.globalX, y: e.globalY };
        // Manual pan stays free until the avatar hits the margin again — only clamp.
        this.clampWorldToBounds();
        return;
      }
      const cell = this.pointerToCell(e);
      this.callbacks.onHoverCell?.(cell);
      if (this.footprintPreview && cell) {
        this.selectedFootprintCell = cell;
        this.redrawOverlay();
      }
    });
    this.app.stage.on("pointertap", (e: FederatedPointerEvent) => {
      if (this.suppressTap) {
        this.suppressTap = false;
        return;
      }
      // Shift is the pan modifier — never treat a shift-click/tap as move.
      if (this.dragging || e.shiftKey) return;
      const cell = this.pointerToCell(e);
      if (!cell) return;

      if (this.footprintPreview && this.isOwner) {
        this.selectedFootprintCell = cell;
        this.redrawOverlay();
        return;
      }

      // Enter building if clicking door cell
      if (this.mode === "plot") {
        for (const p of this.placements) {
          if (!p.isBuilding) continue;
          const door = buildingDoorOutside(p);
          if (door.gx === cell.gx && door.gy === cell.gy) {
            void this.enterBuilding(p);
            return;
          }
        }
      } else if (cell.gx === this.entrance.gx && cell.gy === this.entrance.gy) {
        this.exitInterior();
        return;
      }

      const walkable = this.currentWalkable();
      const path = astar(this.avatarCell, cell, walkable);
      if (path) this.path = path.slice(1);
    });

    this.host.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const next = Math.min(2.5, Math.max(0.4, this.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
        this.setZoom(next);
      },
      { passive: false },
    );

    this.host.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
  }

  private isArrowKey(key: string): key is ArrowKey {
    return key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight";
  }

  private onKeyDown(e: KeyboardEvent) {
    if (!this.isArrowKey(e.key)) return;
    if (this.isTypingTarget(e.target)) return;
    if (this.footprintPreview) return;
    e.preventDefault();
    if (e.repeat) return;
    this.pressedArrows.add(e.key);
    this.lastArrow = e.key;
    // Immediate first step; further steps via tick cooldown while held
    this.tryStep(ARROW_DELTA[e.key]);
    this.moveCooldown = 120;
  }

  private onKeyUp(e: KeyboardEvent) {
    if (!this.isArrowKey(e.key)) return;
    this.pressedArrows.delete(e.key);
    if (this.lastArrow === e.key) {
      this.lastArrow = [...this.pressedArrows].at(-1) ?? null;
    }
  }

  /** One grid-axis step; clears click path. Returns whether the cell changed. */
  private tryStep(delta: Cell): boolean {
    this.path = [];
    const next = { gx: this.avatarCell.gx + delta.gx, gy: this.avatarCell.gy + delta.gy };
    this.facing = facingFromStep(this.avatarCell, next);
    const walkable = this.currentWalkable();
    const key = `${next.gx},${next.gy}`;
    if (!walkable.has(key)) {
      this.syncAvatarSprite();
      return false;
    }
    this.avatarCell = next;
    this.syncAvatarSprite();
    this.ensureAvatarVisible();
    return true;
  }

  private pointerToCell(e: FederatedPointerEvent): Cell | null {
    const local = this.world.toLocal(e.global);
    const approx = screenToGrid(local.x, local.y);
    const gx = Math.floor(approx.gx);
    const gy = Math.floor(approx.gy);
    if (gx < 0 || gy < 0 || gx >= this.grid.width || gy >= this.grid.depth) return null;
    return { gx, gy };
  }

  private redrawOverlay() {
    this.overlayLayer.removeChildren();
    if (!this.footprintPreview || !this.selectedFootprintCell) return;
    const { w, d } = this.footprintPreview;
    const { gx, gy } = this.selectedFootprintCell;
    const g = new Graphics();
    for (let x = gx; x < gx + w; x++) {
      for (let y = gy; y < gy + d; y++) {
        const { sx, sy } = gridToScreen(x, y);
        g.moveTo(sx, sy)
          .lineTo(sx + 32, sy + 16)
          .lineTo(sx, sy + 32)
          .lineTo(sx - 32, sy + 16)
          .closePath()
          .fill({ color: 0xc45c26, alpha: 0.35 })
          .stroke({ width: 1, color: 0xc45c26 });
      }
    }
    this.overlayLayer.addChild(g);
  }

  setZoom(z: number) {
    this.zoom = z;
    this.world.scale.set(z);
    // Keep avatar on-screen after zoom; no zoom-to-cursor in v1.
    this.ensureAvatarVisible();
  }

  centerOnEntrance() {
    this.centerOnCell(this.entrance);
  }

  centerOnCell(cell: Cell) {
    const { sx, sy } = gridToScreen(cell.gx, cell.gy);
    this.world.position.set(
      this.app.screen.width / 2 - sx * this.zoom,
      this.app.screen.height / 2 - sy * this.zoom,
    );
    this.clampWorldToBounds();
  }

  private moveCooldown = 0;
  private tick() {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw !== this.lastScreen.w || sh !== this.lastScreen.h) {
      this.lastScreen = { w: sw, h: sh };
      this.ensureAvatarVisible();
    }

    this.moveCooldown -= this.app.ticker.deltaMS;
    if (this.moveCooldown > 0) return;

    if (this.lastArrow && this.pressedArrows.has(this.lastArrow)) {
      this.moveCooldown = 120;
      this.tryStep(ARROW_DELTA[this.lastArrow]);
      return;
    }

    if (this.path.length === 0) return;
    this.moveCooldown = 120;
    const next = this.path.shift()!;
    this.facing = facingFromStep(this.avatarCell, next);
    this.avatarCell = next;
    this.syncAvatarSprite();
    this.ensureAvatarVisible();
  }

  getSelectedFootprint(): { cell: Cell; w: number; d: number } | null {
    if (!this.footprintPreview || !this.selectedFootprintCell) return null;
    return {
      cell: this.selectedFootprintCell,
      w: this.footprintPreview.w,
      d: this.footprintPreview.d,
    };
  }
}
