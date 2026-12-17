import sharp from "sharp";
import { boxGeometry, guideSpecFor, type GuideVolume } from "@iso/shared";

/**
 * Deterministic mock sprite that fills the silhouette so validation passes.
 * Used when GEMINI_API_KEY is absent — keeps the pilot playable and measurable.
 */
export async function mockGenerateSprite(volume: GuideVolume, seedLabel: string): Promise<Buffer> {
  const spec = guideSpecFor(volume);
  const { width, height } = spec.guideCanvas;
  const { offsetX: ox, offsetY: oy, width: bw, height: bh } = spec.boxArea;

  let w: number, d: number, h: number;
  if (volume.kind === "interior") {
    w = volume.w;
    d = volume.d;
    h = 0;
  } else {
    w = volume.w;
    d = volume.d;
    h = volume.h;
  }
  const g = boxGeometry(w, d, volume.kind === "interior" ? 0 : h);
  const scale = spec.scale;
  const S = (p: { x: number; y: number }) => ({ x: ox + p.x * scale, y: oy + p.y * scale });

  const hue = hashHue(seedLabel);
  const fill = `hsl(${hue} 55% 62%)`;
  const stroke = `hsl(${hue} 40% 35%)`;

  let shapes = "";
  if (volume.kind === "interior") {
    const floor = {
      back: S(g.top.back),
      right: S(g.top.right),
      front: S(g.top.front),
      left: S(g.top.left),
    };
    const wallPx = (volume.wallH || 4) * 32 * scale;
    shapes = `
      <polygon points="${floor.back.x},${floor.back.y} ${floor.right.x},${floor.right.y} ${floor.front.x},${floor.front.y} ${floor.left.x},${floor.left.y}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
      <polygon points="${floor.back.x},${floor.back.y} ${floor.left.x},${floor.left.y} ${floor.left.x},${floor.left.y - wallPx} ${floor.back.x},${floor.back.y - wallPx}" fill="hsl(${(hue + 20) % 360} 50% 70%)" stroke="${stroke}" stroke-width="2"/>
      <polygon points="${floor.back.x},${floor.back.y} ${floor.right.x},${floor.right.y} ${floor.right.x},${floor.right.y - wallPx} ${floor.back.x},${floor.back.y - wallPx}" fill="hsl(${(hue + 40) % 360} 45% 65%)" stroke="${stroke}" stroke-width="2"/>
    `;
  } else {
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
    shapes = `
      <polygon points="${top.back.x},${top.back.y} ${top.right.x},${top.right.y} ${top.front.x},${top.front.y} ${top.left.x},${top.left.y}" fill="hsl(${(hue + 30) % 360} 60% 72%)" stroke="${stroke}" stroke-width="2"/>
      <polygon points="${top.left.x},${top.left.y} ${top.front.x},${top.front.y} ${ground.front.x},${ground.front.y} ${ground.left.x},${ground.left.y}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
      <polygon points="${top.front.x},${top.front.y} ${top.right.x},${top.right.y} ${ground.right.x},${ground.right.y} ${ground.front.x},${ground.front.y}" fill="hsl(${(hue + 15) % 360} 50% 55%)" stroke="${stroke}" stroke-width="2"/>
    `;
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="none"/>
  ${shapes}
  <text x="${ox + bw / 2}" y="${oy + 24}" text-anchor="middle" font-size="18" fill="${stroke}" opacity="0.5">${escapeXml(
    seedLabel.slice(0, 24),
  )}</text>
</svg>`;

  void bh;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function hashHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}
