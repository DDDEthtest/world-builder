export type Cell = { x: number; z: number };

function key(c: Cell): string {
  return `${c.x},${c.z}`;
}

const DIRS: Cell[] = [
  { x: 1, z: 0 },
  { x: -1, z: 0 },
  { x: 0, z: 1 },
  { x: 0, z: -1 },
];

export function astar(
  start: Cell,
  goal: Cell,
  walkable: Set<string>,
): Cell[] | null {
  const sk = key(start);
  const gk = key(goal);
  if (!walkable.has(sk) || !walkable.has(gk)) return null;

  const open = new Set<string>([sk]);
  const came = new Map<string, string>();
  const gScore = new Map<string, number>([[sk, 0]]);
  const fScore = new Map<string, number>([[sk, heuristic(start, goal)]]);

  while (open.size) {
    let current = "";
    let best = Infinity;
    for (const k of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < best) {
        best = f;
        current = k;
      }
    }
    if (current === gk) return reconstruct(came, current);

    open.delete(current);
    const [cx, cz] = current.split(",").map(Number);
    for (const d of DIRS) {
      const n = { x: cx + d.x, z: cz + d.z };
      const nk = key(n);
      if (!walkable.has(nk)) continue;
      const tentative = (gScore.get(current) ?? Infinity) + 1;
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        came.set(nk, current);
        gScore.set(nk, tentative);
        fScore.set(nk, tentative + heuristic(n, goal));
        open.add(nk);
      }
    }
  }
  return null;
}

function heuristic(a: Cell, b: Cell): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

function reconstruct(came: Map<string, string>, current: string): Cell[] {
  const path: Cell[] = [];
  let cur: string | undefined = current;
  while (cur) {
    const [x, z] = cur.split(",").map(Number);
    path.push({ x, z });
    cur = came.get(cur);
  }
  return path.reverse();
}

export { key as cellKey };
