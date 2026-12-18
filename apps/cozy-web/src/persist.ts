import { SAVE_KEY, WORLD_VERSION } from "./config";
import { createSeedWorld, syncObjIdCounter } from "./world";
import type { WorldState } from "./types";

export function loadWorld(): WorldState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createSeedWorld();
    const parsed = JSON.parse(raw) as WorldState;
    if (!parsed || parsed.version !== WORLD_VERSION || !Array.isArray(parsed.tiles)) {
      return createSeedWorld();
    }
    syncObjIdCounter(parsed.objects ?? []);
    return {
      ...createSeedWorld(),
      ...parsed,
      objects: parsed.objects ?? [],
      customDefs: parsed.customDefs ?? [],
      player: parsed.player ?? { x: 16, z: 20 },
      dayOffsetMs: parsed.dayOffsetMs ?? 0,
    };
  } catch {
    return createSeedWorld();
  }
}

export function saveWorld(state: WorldState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    /* quota / private mode */
  }
}

export function exportWorld(state: WorldState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cozy-world-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importWorldFile(file: File): Promise<WorldState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as WorldState;
        if (!parsed?.tiles || !parsed.objects) throw new Error("Invalid world file");
        syncObjIdCounter(parsed.objects);
        resolve(parsed);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
