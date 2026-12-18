import { cloneState } from "./world";
import type { WorldState } from "./types";

const MAX = 60;

export class HistoryStack {
  private undoStack: WorldState[] = [];
  private redoStack: WorldState[] = [];

  push(before: WorldState): void {
    this.undoStack.push(cloneState(before));
    if (this.undoStack.length > MAX) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo(current: WorldState): WorldState | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(cloneState(current));
    return prev;
  }

  redo(current: WorldState): WorldState | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(cloneState(current));
    return next;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
}
