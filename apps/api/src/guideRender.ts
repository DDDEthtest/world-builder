import sharp from "sharp";
import { boxGeometry, guideSpecFor, type GuideVolume } from "@iso/shared";

function scalePt(
  p: { x: number; y: number },
  scale: number,
  ox: number,
  oy: number,
): { x: number; y: number } {
  return { x: ox + p.x * scale, y: oy + p.y * scale };
}

/** Programmatic Appendix A guide image (PNG buffer at guide canvas size). */
export async function renderGuideImage(volume: GuideVolume): Promise<{
  png: Buffer;
  width: number;
  height: number;
  spec: ReturnType<typeof guideSpecFor>;
}> {
  const spec = guideSpecFor(volume);
  const { width, height } = spec.guideCanvas;
  const { offsetX: ox, offsetY: oy } = spec.boxArea;
  const scale = spec.scale;

  let svg: string;
  if (volume.kind === "interior") {
    svg = interiorSvg(volume.w, volume.d, volume.wallH, width, height, ox, oy, scale);
  } else {
    svg = objectBuildingSvg(volume.w, volume.d, volume.h, volume.kind === "building", width, height, ox, oy, scale);
  }

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return { png, width, height, spec };
}

function objectBuildingSvg(
  w: number,
  d: number,
  h: number,
  isBuilding: boolean,
  canvasW: number,
  canvasH: number,
  ox: number,
  oy: number,
  scale: number,
): string {
  const g = boxGeometry(w, d, h);
  const S = (p: { x: number; y: number }) => scalePt(p, scale, ox, oy);
  const top = {
    back: S(g.top.back),
    right: S(g.top.right),
    front: S(g.top.front),
    left: S(g.top.left),
  };
  const ground = {
    back: S(g.ground.back),
    right: S(g.ground.right),
    front: S(g.ground.front),
    left: S(g.ground.left),
  };

  const poly = (pts: { x: number; y: number }[], fill: string) =>
    `<polygon points="${pts.map((p) => `${p.x},${p.y}`).join(" ")}" fill="${fill}" stroke="none"/>`;

  const line = (a: { x: number; y: number }, b: { x: number; y: number }, dashed = false) =>
    `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${dashed ? "#cccccc" : "#888888"}" stroke-width="3" ${
      dashed ? 'stroke-dasharray="8 6"' : ""
    }/>`;

  // lower-left face (max gy) pale blue; lower-right pale grey
  const lowerLeft = [top.front, top.left, ground.left, ground.front];
  const lowerRight = [top.front, top.right, ground.right, ground.front];

  let door = "";
  if (isBuilding) {
    // door marker 1 block wide × 2 tall, centred on lower-left face ground edge
    const doorW = 32 * scale;
    const doorH = 64 * scale;
    const midX = (ground.front.x + ground.left.x) / 2;
    const midY = (ground.front.y + ground.left.y) / 2;
    // approximate upright door on face
    const faceVecX = (ground.left.x - ground.front.x) / 2;
    const faceVecY = (ground.left.y - ground.front.y) / 2;
    const upX = (top.front.x - ground.front.x) / (h || 1);
    const upY = (top.front.y - ground.front.y) / (h || 1);
    const bl = { x: midX - faceVecX * 0.15, y: midY - faceVecY * 0.15 };
    const br = { x: midX + faceVecX * 0.15, y: midY + faceVecY * 0.15 };
    const tl = { x: bl.x + upX * 2, y: bl.y + upY * 2 };
    const tr = { x: br.x + upX * 2, y: br.y + upY * 2 };
    void doorW;
    void doorH;
    door = `<polygon points="${bl.x},${bl.y} ${br.x},${br.y} ${tr.x},${tr.y} ${tl.x},${tl.y}" fill="none" stroke="#3b82f6" stroke-width="3"/>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${poly(lowerLeft, "rgba(147,197,253,0.35)")}
  ${poly(lowerRight, "rgba(200,200,200,0.35)")}
  ${line(top.back, top.right)}
  ${line(top.right, top.front)}
  ${line(top.front, top.left)}
  ${line(top.left, top.back)}
  ${line(top.left, ground.left)}
  ${line(top.front, ground.front)}
  ${line(top.right, ground.right)}
  ${line(ground.front, ground.left)}
  ${line(ground.front, ground.right)}
  ${line(top.back, ground.back, true)}
  ${line(ground.back, ground.left, true)}
  ${line(ground.back, ground.right, true)}
  ${door}
</svg>`;
}

function interiorSvg(
  w: number,
  d: number,
  wallH: number,
  canvasW: number,
  canvasH: number,
  ox: number,
  oy: number,
  scale: number,
): string {
  const g = boxGeometry(w, d, 0);
  const S = (p: { x: number; y: number }) => scalePt(p, scale, ox, oy);
  const floor = {
    back: S(g.top.back),
    right: S(g.top.right),
    front: S(g.top.front),
    left: S(g.top.left),
  };
  const wallPx = wallH * 32 * scale;
  const backTop = { x: floor.back.x, y: floor.back.y - wallPx };
  const leftTop = { x: floor.left.x, y: floor.left.y - wallPx };
  const rightTop = { x: floor.right.x, y: floor.right.y - wallPx };

  const entry = {
    x: (floor.front.x + floor.left.x) / 2,
    y: (floor.front.y + floor.left.y) / 2,
  };

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <polygon points="${floor.back.x},${floor.back.y} ${floor.right.x},${floor.right.y} ${floor.front.x},${floor.front.y} ${floor.left.x},${floor.left.y}" fill="#f5f0e6" stroke="#888" stroke-width="3"/>
  <polygon points="${floor.back.x},${floor.back.y} ${floor.left.x},${floor.left.y} ${leftTop.x},${leftTop.y} ${backTop.x},${backTop.y}" fill="rgba(147,197,253,0.25)" stroke="#888" stroke-width="3"/>
  <polygon points="${floor.back.x},${floor.back.y} ${floor.right.x},${floor.right.y} ${rightTop.x},${rightTop.y} ${backTop.x},${backTop.y}" fill="rgba(200,200,200,0.25)" stroke="#888" stroke-width="3"/>
  <circle cx="${entry.x}" cy="${entry.y}" r="12" fill="none" stroke="#3b82f6" stroke-width="3"/>
</svg>`;
}
