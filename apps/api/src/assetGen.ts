import sharp from "sharp";
import { spriteCanvasSize, spriteAnchor, boxGeometry } from "@iso/shared";

/** Procedural watercolor-ish gallery / avatar / ground sprites for the pilot. */
export async function makeObjectSprite(
  label: string,
  color: string,
  w = 1,
  d = 1,
  h = 1,
): Promise<Buffer> {
  const { width, height } = spriteCanvasSize(w, d, h);
  const g = boxGeometry(w, d, h);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0.7"/>
    </linearGradient>
  </defs>
  <polygon points="${g.top.back.x},${g.top.back.y} ${g.top.right.x},${g.top.right.y} ${g.top.front.x},${g.top.front.y} ${g.top.left.x},${g.top.left.y}" fill="url(#g)" stroke="#5b4636" stroke-width="1.5"/>
  <polygon points="${g.top.left.x},${g.top.left.y} ${g.top.front.x},${g.top.front.y} ${g.ground.front.x},${g.ground.front.y} ${g.ground.left.x},${g.ground.left.y}" fill="${color}" stroke="#5b4636" stroke-width="1.5" opacity="0.9"/>
  <polygon points="${g.top.front.x},${g.top.front.y} ${g.top.right.x},${g.top.right.y} ${g.ground.right.x},${g.ground.right.y} ${g.ground.front.x},${g.ground.front.y}" fill="${shade(color, -20)}" stroke="#5b4636" stroke-width="1.5" opacity="0.85"/>
</svg>`;
  void label;
  void spriteAnchor;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function makeBuildingSprite(color = "#c4a484"): Promise<Buffer> {
  return makeObjectSprite("building", color, 10, 10, 10);
}

export async function makeInteriorSprite(): Promise<Buffer> {
  const width = 512;
  const height = 384;
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <polygon points="256,40 480,152 256,264 32,152" fill="#e8dcc8" stroke="#5b4636" stroke-width="2"/>
  <polygon points="256,40 32,152 32,280 256,168" fill="#d4e4f7" stroke="#5b4636" stroke-width="2"/>
  <polygon points="256,40 480,152 480,280 256,168" fill="#c8c8c8" stroke="#5b4636" stroke-width="2"/>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function makeGroundTile(): Promise<Buffer> {
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32">
  <polygon points="32,0 64,16 32,32 0,16" fill="#8fbc8f" stroke="#6a9a6a" stroke-width="1"/>
  <polygon points="32,0 64,16 32,32 0,16" fill="none" stroke="#ffffff" stroke-opacity="0.15" stroke-width="1"/>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function makeAvatarFrame(
  facing: "down-left" | "down-right" | "up-left" | "up-right",
): Promise<Buffer> {
  const lean =
    facing === "down-right" || facing === "up-right" ? 1 : -1;
  const back = facing.startsWith("up");
  const body = back ? "#7aa2c4" : "#f0c987";
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="96">
  <ellipse cx="${32 + lean * 2}" cy="88" rx="14" ry="5" fill="#000" opacity="0.2"/>
  <circle cx="${32 + lean}" cy="28" r="16" fill="${body}" stroke="#5b4636" stroke-width="1.5"/>
  <rect x="${24 + lean}" y="42" width="16" height="28" rx="6" fill="${body}" stroke="#5b4636" stroke-width="1.5"/>
  <rect x="${20 + lean * 2}" y="70" width="8" height="16" rx="3" fill="#6b5344"/>
  <rect x="${36 + lean * 2}" y="70" width="8" height="16" rx="3" fill="#6b5344"/>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function makeStyleAnchor(): Promise<Buffer> {
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="100%" height="100%" fill="#f7f2ea"/>
  <text x="256" y="40" text-anchor="middle" font-size="20" fill="#5b4636">Style anchor — chibi watercolor</text>
  <polygon points="180,220 260,180 340,220 260,260" fill="#c4a484" stroke="#5b4636"/>
  <circle cx="120" cy="300" r="28" fill="#8fbc8f" stroke="#5b4636"/>
  <rect x="360" y="280" width="40" height="40" fill="#b08968" stroke="#5b4636"/>
  <circle cx="256" cy="360" r="22" fill="#f0c987" stroke="#5b4636"/>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function shade(hex: string, amount: number): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return hex;
  const clamp = (n: number) => Math.max(0, Math.min(255, n));
  const r = clamp(parseInt(m[1], 16) + amount);
  const g = clamp(parseInt(m[2], 16) + amount);
  const b = clamp(parseInt(m[3], 16) + amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}
