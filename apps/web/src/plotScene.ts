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
  avatarDrawIndex,
  buildingAtDoorOutside,
  buildingDoorOutside,
  cellInFootprint,
  compareDepth,
  exitStandCell,
  facingFromStep,
  gridToScreen,
  interiorEntryCell,
  placementLegal,
  screenToGrid,
  sameCell,
  spriteAnchor,
  walkableCells,
  type ArrowKey,
  type Cell,
  type PlacementLike,
} from "@iso/shared";
import { assetUrl } from "./api";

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

export type FootprintPreviewMeta = {
  blocksMovement: boolean;
  isBuilding: boolean;
  h: number;
};

export type PlotSceneCallbacks = {
  onHoverCell?: (cell: Cell | null) => void;
  onSelectPlacement?: (p: ScenePlacement | null) => void;
  onPlaceAtFootprint?: (fp: { cell: Cell; w: number; d: number }) => void;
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
  footprintMeta: FootprintPreviewMeta | null = null;
  selectedFootprintCell: Cell | null = null;
  private footprintForcedIllegal = false;
  private dragging = false;
  private lastPan = { x: 0, y: 0 };
  private groundTex: Texture | null = null;
  private avatarTextures = new Map<Facing, Texture>();
  private pressedArrows = new Set<ArrowKey>();
  private lastArrow: ArrowKey | null = null;
  private stockLabels = new Map<string, Text>();
  /** Placement sprites in entityLayer (for depth reorder without texture reload). */
  private placementSprites = new Map<string, Sprite>();
  /** Screen inset fraction for camera edge-nudge (LTTP-lite follow). */
  private readonly viewMargin = 0.18;
  private lastScreenW = 0;
  private lastScreenH = 0;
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

  setFootprintPreview(size: { w: number; d: number } | null, meta?: FootprintPreviewMeta | null) {
    this.footprintPreview = size;
    this.footprintMeta = size ? meta ?? null : null;
    this.footprintForcedIllegal = false;
    if (!size) this.selectedFootprintCell = null;
    this.redrawOverlay();
  }

  /** Soft-fail flash when place API rejects the footprint. */
  flashIllegalFootprint() {
    this.footprintForcedIllegal = true;
    this.redrawOverlay();
    window.setTimeout(() => {
      this.footprintForcedIllegal = false;
      this.redrawOverlay();
    }, 350);
  }

  isCurrentFootprintLegal(): boolean {
    if (!this.footprintPreview || !this.selectedFootprintCell) return false;
    if (this.footprintForcedIllegal) return false;
    const meta = this.footprintMeta;
    const candidate: PlacementLike = {
      gx: this.selectedFootprintCell.gx,
      gy: this.selectedFootprintCell.gy,
      w: this.footprintPreview.w,
      d: this.footprintPreview.d,
      h: meta?.h ?? 1,
      blocksMovement: meta?.blocksMovement ?? true,
      isBuilding: meta?.isBuilding ?? false,
    };
    if (candidate.isBuilding) candidate.doorOutside = buildingDoorOutside(candidate);
    return placementLegal(candidate, this.placements, this.grid, this.entrance).ok;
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
      // Stand one cell further out than the door pad so walking back onto it re-enters.
      this.avatarCell = exitStandCell(building, this.grid);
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
    const avatar = this.avatar;
    this.entityLayer.removeChildren();
    this.stockLabels.clear();
    this.placementSprites.clear();

    const sorted = [...this.placements].sort(compareDepth);
    for (const p of sorted) {
      let tex: Texture;
      try {
        tex = await Assets.load<Texture>(assetUrl(p.imageUrl));
      } catch (err) {
        console.warn(`Placement texture failed: ${p.imageUrl}`, err);
        tex = Texture.WHITE;
      }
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
        // Place-mode wins over collect/remove.
        if (this.footprintPreview && this.isOwner) {
          const cell = this.pointerToCell(e);
          if (!cell) return;
          this.selectedFootprintCell = cell;
          this.redrawOverlay();
          const fp = this.getSelectedFootprint();
          if (fp) this.callbacks.onPlaceAtFootprint?.(fp);
          return;
        }
        this.callbacks.onSelectPlacement?.(p);
      });
      this.placementSprites.set(p.id, spr);

      if (p.collectible && p.editionSize) {
        const label = new Text({
          text: `${p.stockLeft ?? 0} of ${p.editionSize} left`,
          style: { fontSize: 12, fill: 0x1f2a24, fontFamily: "Nunito" },
        });
        // Parent under placement so labels follow entity depth (pilot cut).
        label.position.set(-30, -ah - 12);
        spr.addChild(label);
        this.stockLabels.set(p.id, label);
      }
      void origin;
    }

    for (const p of sorted) {
      const spr = this.placementSprites.get(p.id);
      if (spr) this.entityLayer.addChild(spr);
    }
    this.entityLayer.addChild(avatar);
    this.syncAvatarSprite();
  }

  private syncAvatarSprite() {
    const { sx, sy } = gridToScreen(this.avatarCell.gx + 0.5, this.avatarCell.gy + 0.5);
    this.avatar.texture = this.avatarTexture(this.facing);
    this.avatar.position.set(sx, sy + 8);
    this.applyAvatarDepth();
  }

  /** Re-insert avatar among placement sprites using brief compareDepth (1-cell footprint). */
  private applyAvatarDepth() {
    if (!this.avatar.parent) {
      this.entityLayer.addChild(this.avatar);
    }
    const sortedPlacements = [...this.placements].sort(compareDepth);
    const index = avatarDrawIndex(this.avatarCell, sortedPlacements);
    const max = Math.max(0, this.entityLayer.children.length - 1);
    this.entityLayer.setChildIndex(this.avatar, Math.min(index, max));
  }

  private currentWalkable() {
    const blockers = this.placements.filter((p) => p.space === (this.mode === "plot" ? "plot" : "interior"));
    return walkableCells(this.grid, blockers);
  }

  /** Feet + head bias in screen pixels (for edge-nudge). */
  private avatarScreenPosition(): { feetX: number; feetY: number; headY: number } {
    const { sx, sy } = gridToScreen(this.avatarCell.gx + 0.5, this.avatarCell.gy + 0.5);
    const feetX = sx * this.zoom + this.world.x;
    const feetY = (sy + 8) * this.zoom + this.world.y;
    const headY = feetY - 96 * this.zoom;
    return { feetX, feetY, headY };
  }

  private gridWorldBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    const corners: Cell[] = [
      { gx: 0, gy: 0 },
      { gx: this.grid.width - 1, gy: 0 },
      { gx: 0, gy: this.grid.depth - 1 },
      { gx: this.grid.width - 1, gy: this.grid.depth - 1 },
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      const { sx, sy } = gridToScreen(c.gx, c.gy);
      minX = Math.min(minX, sx - TILE_HALF_W);
      maxX = Math.max(maxX, sx + TILE_HALF_W);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy + TILE_HALF_H * 2);
    }
    return { minX, maxX, minY, maxY };
  }

  /** Keep some of the active grid visible; allow iso corner voids. */
  private clampWorldToBounds(): void {
    const { minX, maxX, minY, maxY } = this.gridWorldBounds();
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return;
    const pad = Math.min(sw, sh) * 0.25;

    const left = minX * this.zoom + this.world.x;
    const right = maxX * this.zoom + this.world.x;
    const top = minY * this.zoom + this.world.y;
    const bottom = maxY * this.zoom + this.world.y;

    if (right < pad) this.world.x += pad - right;
    if (left > sw - pad) this.world.x -= left - (sw - pad);
    if (bottom < pad) this.world.y += pad - bottom;
    if (top > sh - pad) this.world.y -= top - (sh - pad);
  }

  /** Nudge pan when the avatar hits the viewport margin; then clamp. */
  private ensureAvatarVisible(): void {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return;

    const mx = sw * this.viewMargin;
    const my = sh * this.viewMargin;
    const { feetX, feetY, headY } = this.avatarScreenPosition();

    let dx = 0;
    let dy = 0;
    if (feetX < mx) dx = mx - feetX;
    else if (feetX > sw - mx) dx = sw - mx - feetX;
    if (headY < my) dy = my - headY;
    else if (feetY > sh - my) dy = sh - my - feetY;

    if (dx !== 0 || dy !== 0) {
      this.world.x += dx;
      this.world.y += dy;
    }
    this.clampWorldToBounds();
  }

  /**
   * After arriving on a cell by walking: auto enter/exit portals.
   * Not called when enter/exit *places* the avatar (avoids instant bounce).
   */
  private afterArriveAtCell(): void {
    if (this.mode === "plot") {
      const building = buildingAtDoorOutside(this.placements, this.avatarCell);
      if (building) {
        void this.enterBuilding(building as ScenePlacement);
        return;
      }
    } else if (sameCell(this.avatarCell, this.entrance)) {
      this.exitInterior();
      return;
    }
    this.ensureAvatarVisible();
  }

  /** Standing on a door pad and stepping into that building's footprint enters. */
  private tryEnterFromDoorBump(next: Cell): boolean {
    if (this.mode !== "plot") return false;
    const building = buildingAtDoorOutside(this.placements, this.avatarCell);
    if (!building || !cellInFootprint(next, building)) return false;
    void this.enterBuilding(building as ScenePlacement);
    return true;
  }

  private bindInput() {
    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = this.app.screen;

    this.app.stage.on("pointerdown", (e: FederatedPointerEvent) => {
      if (e.button === 1 || e.button === 2 || e.shiftKey) {
        this.dragging = true;
        this.lastPan = { x: e.globalX, y: e.globalY };
        return;
      }
    });
    this.app.stage.on("pointerup", () => {
      this.dragging = false;
    });
    this.app.stage.on("pointerupoutside", () => {
      this.dragging = false;
    });
    this.app.stage.on("pointermove", (e: FederatedPointerEvent) => {
      if (this.dragging) {
        const dx = e.globalX - this.lastPan.x;
        const dy = e.globalY - this.lastPan.y;
        this.world.x += dx;
        this.world.y += dy;
        this.lastPan = { x: e.globalX, y: e.globalY };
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
      if (this.dragging) return;
      const cell = this.pointerToCell(e);
      if (!cell) return;

      // Place-mode: click commits footprint (no click-to-walk).
      if (this.footprintPreview && this.isOwner) {
        this.selectedFootprintCell = cell;
        this.redrawOverlay();
        const fp = this.getSelectedFootprint();
        if (fp) this.callbacks.onPlaceAtFootprint?.(fp);
        return;
      }

      // Click door / interior entry (walk-onto still works via tryStep).
      if (this.mode === "plot") {
        const building = buildingAtDoorOutside(this.placements, cell);
        if (building) {
          void this.enterBuilding(building as ScenePlacement);
          return;
        }
      } else if (sameCell(cell, this.entrance)) {
        this.exitInterior();
        return;
      }

      // Click-to-walk removed — arrows / keypad only.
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
    // Arrows stay usable during place-mode (ghost follows cursor independently).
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

  /**
   * One grid-axis step; clears click path. Returns whether the cell changed.
   * Solids bump in place (facing still updates). Walking onto a door/entry portals.
   */
  private tryStep(delta: Cell): boolean {
    this.path = [];
    const next = { gx: this.avatarCell.gx + delta.gx, gy: this.avatarCell.gy + delta.gy };
    this.facing = facingFromStep(this.avatarCell, next);
    const walkable = this.currentWalkable();
    const key = `${next.gx},${next.gy}`;
    if (!walkable.has(key)) {
      // On door pad, stepping into the building footprint enters (re-enter after exit).
      if (this.tryEnterFromDoorBump(next)) return true;
      this.syncAvatarSprite();
      this.ensureAvatarVisible();
      return false;
    }
    this.avatarCell = next;
    this.syncAvatarSprite();
    this.afterArriveAtCell();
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
    const legal = this.isCurrentFootprintLegal();
    const color = legal ? 0xc45c26 : 0xb33a2b;
    const g = new Graphics();
    for (let x = gx; x < gx + w; x++) {
      for (let y = gy; y < gy + d; y++) {
        const { sx, sy } = gridToScreen(x, y);
        g.moveTo(sx, sy)
          .lineTo(sx + 32, sy + 16)
          .lineTo(sx, sy + 32)
          .lineTo(sx - 32, sy + 16)
          .closePath()
          .fill({ color, alpha: legal ? 0.35 : 0.45 })
          .stroke({ width: legal ? 1 : 2, color });
      }
    }
    this.overlayLayer.addChild(g);
  }

  setZoom(z: number) {
    this.zoom = z;
    this.world.scale.set(z);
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
    if (sw !== this.lastScreenW || sh !== this.lastScreenH) {
      this.lastScreenW = sw;
      this.lastScreenH = sh;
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
    this.afterArriveAtCell();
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
