import type { CatalogItem, TabId, Terrain } from "../types";

export interface HudCallbacks {
  onTab: (tab: TabId) => void;
  onSelectItem: (id: string) => void;
  onSelectTerrain: (t: Terrain) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRotate: () => void;
  onScreenshot: () => void;
  onHelp: () => void;
  onMute: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onNewPlot: () => void;
  onCamRotate: (dir: -1 | 1) => void;
}

const TABS: { id: TabId; label: string; glyph: string; disabled?: boolean }[] = [
  { id: "walk", label: "Walk", glyph: "🐇" },
  { id: "terrain", label: "Terrain", glyph: "🌿" },
  { id: "build", label: "Build", glyph: "🏠" },
  { id: "furniture", label: "Furniture", glyph: "🪑" },
  { id: "plants", label: "Plants", glyph: "🌸" },
  { id: "move", label: "Move", glyph: "↔️" },
  { id: "erase", label: "Erase", glyph: "🗑️" },
  { id: "workshop", label: "Workshop", glyph: "🧩", disabled: true },
];

const TERRAIN: { id: Terrain; label: string; color: string }[] = [
  { id: "grass", label: "Grass", color: "#7bc47f" },
  { id: "path", label: "Path", color: "#d4b483" },
  { id: "water", label: "Water", color: "#5eb3d4" },
  { id: "sand", label: "Sand", color: "#e8d5a8" },
];

export class Hud {
  readonly root: HTMLElement;
  private clockEl!: HTMLElement;
  private clockIcon!: HTMLElement;
  private paletteEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private helpEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private cb: HudCallbacks;
  private thumbCache = new Map<string, string>();

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    this.mount();
  }

  private mount(): void {
    this.root.innerHTML = `
      <div class="top-left">
        <div class="brand">Cozy World</div>
        <div class="clock"><span class="icon" id="clock-icon">☀️</span><span id="clock-text">Day 1 · 8:00</span></div>
      </div>
      <div class="top-right">
        <button class="tool-btn" id="btn-undo" title="Undo">Undo</button>
        <button class="tool-btn" id="btn-redo" title="Redo">Redo</button>
        <button class="tool-btn desktop-only" id="btn-export">Export</button>
        <button class="tool-btn desktop-only" id="btn-import">Import</button>
        <button class="tool-btn desktop-only" id="btn-new">New</button>
        <button class="icon-btn" id="btn-shot" title="Screenshot">📷</button>
        <button class="icon-btn" id="btn-help" title="Help">?</button>
        <button class="icon-btn" id="btn-mute" title="Mute">🔊</button>
      </div>
      <div class="fab-row">
        <button class="icon-btn" id="btn-rot-cam-l" title="Rotate view">⟲</button>
        <button class="icon-btn" id="btn-rotate" title="Rotate item">R</button>
        <button class="icon-btn" id="btn-rot-cam-r" title="Rotate view">⟳</button>
      </div>
      <div class="palette" id="palette"></div>
      <div class="bottom-bar" id="tabs">
        ${TABS.map(
          (t) =>
            `<button class="tab${t.id === "walk" ? " active" : ""}" data-tab="${t.id}" ${
              t.disabled ? "disabled" : ""
            }><span class="glyph">${t.glyph}</span>${t.label}</button>`,
        ).join("")}
      </div>
      <div class="toast" id="toast"></div>
      <div class="modal-backdrop" id="help-modal">
        <div class="modal">
          <h2>How to play</h2>
          <ul>
            <li><b>Walk</b> — WASD / arrows, or tap the ground to pathfind.</li>
            <li><b>Terrain</b> — paint grass, path, water, sand (drag on phone).</li>
            <li><b>Build / Furniture / Plants</b> — pick an item, tap to place. R rotates.</li>
            <li><b>Move / Erase</b> — relocate or remove objects.</li>
            <li><b>Q / E</b> or ⟲⟳ — rotate the camera 90°.</li>
            <li>Pinch or scroll to zoom. Undo / Redo in the top bar.</li>
            <li>Workshop comes later — custom voxels are deferred.</li>
          </ul>
          <div class="modal-actions">
            <button class="tool-btn" id="help-close">Got it</button>
          </div>
        </div>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" hidden />
    `;

    this.clockEl = this.root.querySelector("#clock-text")!;
    this.clockIcon = this.root.querySelector("#clock-icon")!;
    this.paletteEl = this.root.querySelector("#palette")!;
    this.toastEl = this.root.querySelector("#toast")!;
    this.helpEl = this.root.querySelector("#help-modal")!;
    this.muteBtn = this.root.querySelector("#btn-mute")!;

    this.root.querySelector("#tabs")!.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest("button.tab") as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      const tab = btn.dataset.tab as TabId;
      this.setActiveTab(tab);
      this.cb.onTab(tab);
    });

    this.root.querySelector("#btn-undo")!.addEventListener("click", () => this.cb.onUndo());
    this.root.querySelector("#btn-redo")!.addEventListener("click", () => this.cb.onRedo());
    this.root.querySelector("#btn-rotate")!.addEventListener("click", () => this.cb.onRotate());
    this.root.querySelector("#btn-rot-cam-l")!.addEventListener("click", () => this.cb.onCamRotate(-1));
    this.root.querySelector("#btn-rot-cam-r")!.addEventListener("click", () => this.cb.onCamRotate(1));
    this.root.querySelector("#btn-shot")!.addEventListener("click", () => this.cb.onScreenshot());
    this.root.querySelector("#btn-help")!.addEventListener("click", () => this.cb.onHelp());
    this.root.querySelector("#help-close")!.addEventListener("click", () => this.hideHelp());
    this.helpEl.addEventListener("click", (e) => {
      if (e.target === this.helpEl) this.hideHelp();
    });
    this.muteBtn.addEventListener("click", () => this.cb.onMute());
    this.root.querySelector("#btn-export")!.addEventListener("click", () => this.cb.onExport());
    this.root.querySelector("#btn-new")!.addEventListener("click", () => this.cb.onNewPlot());
    const fileInput = this.root.querySelector("#import-file") as HTMLInputElement;
    this.root.querySelector("#btn-import")!.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const f = fileInput.files?.[0];
      if (f) this.cb.onImport(f);
      fileInput.value = "";
    });
  }

  setActiveTab(tab: TabId): void {
    this.root.querySelectorAll(".tab").forEach((el) => {
      el.classList.toggle("active", (el as HTMLElement).dataset.tab === tab);
    });
  }

  showPaletteItems(
    kind: "terrain" | "items",
    items?: CatalogItem[],
    selectedId?: string,
    selectedTerrain?: Terrain,
  ): void {
    if (kind === "terrain") {
      this.paletteEl.classList.add("open");
      this.paletteEl.innerHTML = TERRAIN.map(
        (t) => `
        <button class="swatch${selectedTerrain === t.id ? " selected" : ""}" data-terrain="${t.id}">
          <div class="thumb" style="background:${t.color}"></div>
          ${t.label}
        </button>`,
      ).join("");
      this.paletteEl.onclick = (e) => {
        const btn = (e.target as HTMLElement).closest(".swatch") as HTMLElement | null;
        if (!btn?.dataset.terrain) return;
        this.cb.onSelectTerrain(btn.dataset.terrain as Terrain);
        this.paletteEl.querySelectorAll(".swatch").forEach((s) => {
          s.classList.toggle("selected", (s as HTMLElement).dataset.terrain === btn.dataset.terrain);
        });
      };
      return;
    }

    if (!items?.length) {
      this.paletteEl.classList.remove("open");
      this.paletteEl.innerHTML = "";
      return;
    }

    this.paletteEl.classList.add("open");
    this.paletteEl.innerHTML = items
      .map((it) => {
        const thumb = this.thumbCache.get(it.id) ?? "";
        return `
        <button class="swatch${selectedId === it.id ? " selected" : ""}" data-id="${it.id}">
          ${thumb ? `<img src="${thumb}" alt="" />` : `<div class="thumb"></div>`}
          ${it.name}
        </button>`;
      })
      .join("");
    this.paletteEl.onclick = (e) => {
      const btn = (e.target as HTMLElement).closest(".swatch") as HTMLElement | null;
      if (!btn?.dataset.id) return;
      this.cb.onSelectItem(btn.dataset.id);
      this.paletteEl.querySelectorAll(".swatch").forEach((s) => {
        s.classList.toggle("selected", (s as HTMLElement).dataset.id === btn.dataset.id);
      });
    };
  }

  hidePalette(): void {
    this.paletteEl.classList.remove("open");
  }

  setThumb(id: string, dataUrl: string): void {
    this.thumbCache.set(id, dataUrl);
    const img = this.paletteEl.querySelector(`.swatch[data-id="${id}"] img, .swatch[data-id="${id}"] .thumb`);
    if (img && img instanceof HTMLImageElement) img.src = dataUrl;
    else if (img) {
      const el = document.createElement("img");
      el.src = dataUrl;
      el.alt = "";
      img.replaceWith(el);
    }
  }

  updateClock(label: string, night: boolean): void {
    this.clockEl.textContent = label;
    this.clockIcon.textContent = night ? "🌙" : "☀️";
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? "🔇" : "🔊";
  }

  showHelp(): void {
    this.helpEl.classList.add("open");
  }

  hideHelp(): void {
    this.helpEl.classList.remove("open");
  }

  toast(msg: string, ms = 2200): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add("show");
    window.setTimeout(() => this.toastEl.classList.remove("show"), ms);
  }
}
