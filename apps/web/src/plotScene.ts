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
  buildingCoveringCell,
  buildingDoorOutside,
  cellInFootprint,
  cellsCovered,
  compareDepth,
  exitStandCell,
  facingFromStep,
  gridToScreen,
  inContactWithBuilding,
  interiorCanvasSize,
  interiorEntryCell,
  placementLegal,
  screenToGrid,
  sameCell,
  spriteAnchor,
  spriteGroundCenter,
  walkableCells,
  type ArrowKey,
  type Cell,
  type PlacementLike,
} from "@iso/shared";
import { assetUrl } from "./api";

/** Slate pad under blocking footprints (not green / place-ghost terracotta). */
const BLOCK_TINT = 0x5a6b82;
const BLOCK_TINT_ALPHA = 0.3;
/** Soft-blue portal clue on door-outside (and optional interior entry). */
const PORTAL_CUE = 0x6ba3c9;
const PORTAL_CUE_ALPHA = 0.45;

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

export type EnterContactReason = "door" | "bump" | "click";

export type PlotSceneCallbacks = {
  onHoverCell?: (cell: Cell | null) => void;
  onSelectPlacement?: (p: ScenePlacement | null) => void;
  onPlaceAtFootprint?: (fp: { cell: Cell; w: number; d: number }) => void;
  onEnterBuilding?: (building: ScenePlacement) => void;
  onExitInterior?: () => void;
  /** First-contact enter gate — UI shows Enter/Cancel. */
  onRequestEnter?: (building: ScenePlacement, reason: EnterContactReason) => void;
};

type Facing = "down-left" | "down-right" | "up-left" | "up-right";

const ALL_FACINGS: Facing[] = ["down-left", "down-right", "up-left", "up-right"];

export class PlotScene {
  app: Application;
  world = new Container();
  groundLayer = new Container();
  /** Slate pads under blocking footprints (between ground and entities). */
  blockTintLayer = new Container();
  /** Soft portal clues (door-outside / interior entry). */
  portalCueLayer = new Container();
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
  /** True after a pan armed this pointer gesture — suppress place/door/collect taps. */
  private didPan = false;
  /** Primary-button press tracking until threshold arms drag. */
  private primaryPress: { x: number; y: number } | null = null;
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
  /** Thin inset so free pan cannot hide the avatar (tighter than walk dead-zone). */
  private readonly panAvatarMargin = 0.06;
  /** CSS px before primary press becomes a pan (keeps click-to-place / door). */
  private readonly panDragThresholdPx = 8;
  private lastScreenW = 0;
  private lastScreenH = 0;
  /** Per-building enter memory for this plot visit. */
  private enterMemory = new Map<string, "accepted" | "declined-in-contact">();
  /** True while Enter/Cancel modal is open — blocks locomotion / re-prompts. */
  enterPromptOpen = false;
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

    this.world.addChild(
      this.groundLayer,
      this.blockTintLayer,
      this.portalCueLayer,
      this.entityLayer,
      this.overlayLayer,
    );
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
    await this.drawGround();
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
    this.redrawBlockTints();
    this.redrawPortalCues();
    await this.redrawEntities();
  }

  async enterBuilding(building: ScenePlacement) {
    this.enterPromptOpen = false;
    this.enterMemory.set(building.id, "accepted");
    this.mode = "interior";
    this.activeBuilding = building;
    this.grid = {
      width: building.interiorW || 8,
      depth: building.interiorD || 8,
    };
    this.entrance = interiorEntryCell(this.grid.width, this.grid.depth);
    this.avatarCell = { ...this.entrance };
    this.path = [];
    await this.drawGround();
    this.redrawBlockTints();
    this.redrawPortalCues();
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
    void this.drawGround();
    this.redrawBlockTints();
    this.redrawPortalCues();
    this.centerOnCell(this.avatarCell);
    this.callbacks.onExitInterior?.();
  }

  /** Confirm Enter from the first-contact modal. */
  confirmEnter(building: ScenePlacement) {
    this.enterPromptOpen = false;
    this.enterMemory.set(building.id, "accepted");
    void this.enterBuilding(building);
  }

  /** Cancel from the first-contact modal — suppress while still in contact. */
  declineEnter(building: ScenePlacement) {
    this.enterPromptOpen = false;
    this.enterMemory.set(building.id, "declined-in-contact");
  }

  private fillCellDiamond(
    g: Graphics,
    cell: Cell,
    color: number,
    alpha: number,
    strokeWidth = 1,
  ) {
    const { sx, sy } = gridToScreen(cell.gx, cell.gy);
    g.moveTo(sx, sy)
      .lineTo(sx + 32, sy + 16)
      .lineTo(sx, sy + 32)
      .lineTo(sx - 32, sy + 16)
      .closePath()
      .fill({ color, alpha })
      .stroke({ width: strokeWidth, color, alpha: Math.min(1, alpha + 0.2) });
  }

  /** Slate pads for blocking footprints (skip door-outside portal pads). */
  private redrawBlockTints() {
    this.blockTintLayer.removeChildren();
    const g = new Graphics();
    const doorKeys = new Set<string>();
    for (const p of this.placements) {
      if (!p.isBuilding) continue;
      const door = p.doorOutside ?? buildingDoorOutside(p);
      doorKeys.add(`${door.gx},${door.gy}`);
    }
    if (this.mode === "interior") {
      doorKeys.add(`${this.entrance.gx},${this.entrance.gy}`);
    }
    for (const p of this.placements) {
      if (!p.blocksMovement) continue;
      for (const c of cellsCovered(p)) {
        if (doorKeys.has(`${c.gx},${c.gy}`)) continue;
        this.fillCellDiamond(g, c, BLOCK_TINT, BLOCK_TINT_ALPHA);
      }
    }
    this.blockTintLayer.addChild(g);
  }

  /** Soft-blue cue on plot/interior entrance only (no per-building door-outside). */
  private redrawPortalCues() {
    this.portalCueLayer.removeChildren();
    const g = new Graphics();
    this.fillCellDiamond(g, this.entrance, PORTAL_CUE, PORTAL_CUE_ALPHA, 2);
    this.portalCueLayer.addChild(g);
  }

  private clearStaleEnterDeclines() {
    for (const [id, state] of [...this.enterMemory.entries()]) {
      if (state !== "declined-in-contact") continue;
      const building = this.placements.find((p) => p.id === id);
      if (!building || !inContactWithBuilding(this.avatarCell, building)) {
        this.enterMemory.delete(id);
      }
    }
  }

  /**
   * Gate enter behind first-contact popup. Door paths auto-enter after Accept;
   * wall bumps only prompt (never phase through walls after Accept).
   */
  private requestEnter(building: ScenePlacement, reason: EnterContactReason): boolean {
    if (!building.isBuilding) return false;
    this.clearStaleEnterDeclines();
    const state = this.enterMemory.get(building.id);
    if (state === "accepted") {
      if (reason === "bump") return false;
      void this.enterBuilding(building);
      return true;
    }
    if (this.enterPromptOpen) return false;
    if (state === "declined-in-contact" && inContactWithBuilding(this.avatarCell, building)) {
      return false;
    }
    this.enterPromptOpen = true;
    this.path = [];
    this.callbacks.onRequestEnter?.(building, reason);
    return true;
  }

  private async drawGround() {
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

    // Interior cutaway: pin formula canvas to the 8×8 floor diamond (not a magic offset).
    if (this.mode === "interior" && this.activeBuilding?.interiorImageUrl) {
      const wallH = 4;
      const { height: canvasH } = interiorCanvasSize(this.grid.width, this.grid.depth, wallH);
      const back = gridToScreen(0, 0);
      const front = gridToScreen(this.grid.width, this.grid.depth);
      const floorH = (this.grid.width + this.grid.depth) * TILE_HALF_H;
      const wallPx = canvasH - floorH;
      const url = assetUrl(this.activeBuilding.interiorImageUrl);
      let tex: Texture;
      try {
        tex = await Assets.load<Texture>(url);
      } catch (err) {
        console.warn(`Interior texture failed: ${url}`, err);
        return;
      }
      const bg = new Sprite(tex);
      bg.alpha = 0.92;
      bg.anchor.set(0.5, 0);
      bg.position.set((back.sx + front.sx) / 2, back.sy - wallPx);
      // Under tiles so furniture/pathing diamonds stay readable; cutaway still shows through gaps.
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
      const h = p.h || 1;
      const canvasW = Math.max((p.w + p.d) * 32, 1);
      const canvasH = Math.max((p.w + p.d) * 16 + h * 32, 1);
      // Buildings: ground-center pin (equiv. for full cuboids; required for padded hand art).
      // Objects: keep brief front-corner pin.
      if (p.isBuilding) {
        const ground = spriteGroundCenter(p.w, p.d, h);
        const center = gridToScreen(p.gx + p.w / 2, p.gy + p.d / 2);
        spr.anchor.set(ground.ax / canvasW, ground.ay / canvasH);
        spr.position.set(center.sx, center.sy);
      } else {
        const front = gridToScreen(p.gx + p.w, p.gy + p.d);
        const anchor = spriteAnchor(p.w, p.d, h);
        spr.anchor.set(anchor.ax / canvasW, anchor.ay / canvasH);
        spr.position.set(front.sx, front.sy);
      }
      const ah = canvasH;
      spr.eventMode = "static";
      spr.cursor = "pointer";
      spr.on("pointertap", (e: FederatedPointerEvent) => {
        e.stopPropagation();
        if (this.didPan) return;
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

  /**
   * Pull world pan so avatar feet/head stay inside an inset rect.
   * Used by walk edge-nudge (wide margin) and manual pan (thin margin).
   */
  private keepAvatarInsideMargin(marginFrac: number): void {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    if (sw <= 0 || sh <= 0) return;

    const mx = sw * marginFrac;
    const my = sh * marginFrac;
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
  }

  /** Nudge pan when the avatar hits the viewport margin; then clamp. */
  private ensureAvatarVisible(): void {
    this.keepAvatarInsideMargin(this.viewMargin);
    this.clampWorldToBounds();
  }

  /** After manual pan: avatar stays on-screen (thin inset), then plot AABB clamp. */
  private clampPanKeepAvatarOnScreen(): void {
    this.keepAvatarInsideMargin(this.panAvatarMargin);
    this.clampWorldToBounds();
  }

  private applyPanDelta(dx: number, dy: number): void {
    this.world.x += dx;
    this.world.y += dy;
    this.clampPanKeepAvatarOnScreen();
  }

  /**
   * After arriving on a cell by walking: auto enter/exit portals (gated by first-contact).
   * Not called when enter/exit *places* the avatar (avoids instant bounce).
   */
  private afterArriveAtCell(): void {
    this.clearStaleEnterDeclines();
    if (this.mode === "plot") {
      const building = buildingAtDoorOutside(this.placements, this.avatarCell);
      if (building) {
        this.requestEnter(building as ScenePlacement, "door");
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
    return this.requestEnter(building as ScenePlacement, "door");
  }

  private endPointerGesture(): void {
    this.dragging = false;
    this.primaryPress = null;
    // didPan cleared on next pointerdown so a late pointertap still sees it.
  }

  private bindInput() {
    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = this.app.screen;

    this.app.stage.on("pointerdown", (e: FederatedPointerEvent) => {
      this.didPan = false;
      this.primaryPress = null;
      if (e.button === 1 || e.button === 2 || e.shiftKey) {
        this.dragging = true;
        this.didPan = true;
        this.lastPan = { x: e.globalX, y: e.globalY };
        return;
      }
      if (e.button === 0) {
        this.primaryPress = { x: e.globalX, y: e.globalY };
        this.lastPan = { x: e.globalX, y: e.globalY };
      }
    });
    this.app.stage.on("pointerup", () => {
      this.endPointerGesture();
    });
    this.app.stage.on("pointerupoutside", () => {
      this.endPointerGesture();
    });
    this.app.stage.on("pointermove", (e: FederatedPointerEvent) => {
      if (!this.dragging && this.primaryPress) {
        const ox = e.globalX - this.primaryPress.x;
        const oy = e.globalY - this.primaryPress.y;
        if (ox * ox + oy * oy >= this.panDragThresholdPx * this.panDragThresholdPx) {
          this.dragging = true;
          this.didPan = true;
          this.primaryPress = null;
          this.lastPan = { x: e.globalX, y: e.globalY };
        }
      }
      if (this.dragging) {
        const dx = e.globalX - this.lastPan.x;
        const dy = e.globalY - this.lastPan.y;
        this.lastPan = { x: e.globalX, y: e.globalY };
        this.applyPanDelta(dx, dy);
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
      if (this.dragging || this.didPan) return;
      if (this.enterPromptOpen) return;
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

      // Click door / interior entry (first-contact gate on enter; auto-exit indoors).
      if (this.mode === "plot") {
        const building = buildingAtDoorOutside(this.placements, cell);
        if (building) {
          this.requestEnter(building as ScenePlacement, "click");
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
    if (this.enterPromptOpen) return;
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
   * Solids bump in place (facing still updates). First building touch → enter popup.
   */
  private tryStep(delta: Cell): boolean {
    if (this.enterPromptOpen) return false;
    this.path = [];
    const next = { gx: this.avatarCell.gx + delta.gx, gy: this.avatarCell.gy + delta.gy };
    this.facing = facingFromStep(this.avatarCell, next);
    const walkable = this.currentWalkable();
    const key = `${next.gx},${next.gy}`;
    if (!walkable.has(key)) {
      // On door pad, stepping into the building footprint enters (re-enter after exit).
      if (this.tryEnterFromDoorBump(next)) {
        this.syncAvatarSprite();
        this.ensureAvatarVisible();
        // true only if we actually entered (popup still leaves us on the plot).
        return this.mode === "interior";
      }
      // First wall bump against a building → Enter/Cancel (does not walk into solids).
      if (this.mode === "plot") {
        const building = buildingCoveringCell(this.placements, next);
        if (building) {
          this.requestEnter(building as ScenePlacement, "bump");
        }
      }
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

    if (this.enterPromptOpen) return;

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
