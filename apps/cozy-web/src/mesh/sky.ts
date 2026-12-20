import * as THREE from "three";
import { COLORS } from "../config";

export function paintSky(night: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  if (night > 0.5) {
    g.addColorStop(0, "#121a33");
    g.addColorStop(0.55, "#1c2a4a");
    g.addColorStop(1, "#2a3c5c");
  } else {
    g.addColorStop(0, COLORS.skyDay);
    g.addColorStop(0.45, "#89e0f3");
    g.addColorStop(1, COLORS.fogDay);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  if (night > 0.5) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 70; i++) {
      const x = (i * 97) % 1024;
      const y = (i * 53) % 280;
      ctx.globalAlpha = 0.35 + ((i * 13) % 10) / 20;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else {
    for (let i = 0; i < 7; i++) {
      const x = 80 + i * 140;
      const y = 70 + (i % 3) * 36;
      const cloud = ctx.createRadialGradient(x, y, 8, x, y, 70);
      cloud.addColorStop(0, "rgba(255,255,255,0.72)");
      cloud.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = cloud;
      ctx.beginPath();
      ctx.ellipse(x, y, 78, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
