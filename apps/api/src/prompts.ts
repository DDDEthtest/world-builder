import { PROMPT_MAX_CHARS } from "@iso/shared";

export const STYLE_BLOCK = `STYLE: cute chibi proportions (large heads, small rounded bodies, simplified
features). Hand-painted watercolor look: soft washes, gentle gradients, subtle
paper grain inside the shapes, thin warm-brown ink outlines. Pastel palette
with a few saturated accents. Soft light from the top left. Clean, crisp
silhouette: no paint bleeding, splatter or paper texture outside the subject.
Match the style of the attached style reference.`;

export const CAMERA_BLOCK = `CAMERA: isometric game asset. Orthographic projection, no perspective, no
vanishing points. 2:1 dimetric angle: camera looking down at about 30 degrees,
rotated 45 degrees so one corner of the subject points toward the viewer.
Single isolated subject, centered. No ground, no scenery, no cast shadow, no
text, no border.`;

export const GUIDE_BLOCK = `GUIDE: the first attached image is a layout guide showing a box. The subject
must fill that box and stay entirely inside it, with its base resting on the
box's ground face. Do not draw the guide's lines, tints or markers.`;

export function clampPrompt(user: string): string {
  return user.trim().slice(0, PROMPT_MAX_CHARS);
}

export function buildFullPrompt(template: string, vars: Record<string, string>): string {
  let body = template;
  for (const [k, v] of Object.entries(vars)) {
    body = body.replaceAll(`{${k}}`, v);
  }
  return `${body}\n\n${STYLE_BLOCK}\n\n${CAMERA_BLOCK}\n\n${GUIDE_BLOCK}`;
}

export const BUILDING_TEMPLATE = `A building for a cozy isometric game: {user_prompt}. It stands on a footprint
of {w} by {d} units and is at most {h} units tall. The front door is on the
lower-left wall, where the guide marks it. Show only the roof and the two
walls facing the viewer.`;

export const INTERIOR_TEMPLATE = `Cutaway interior of the attached building: {user_prompt}. A floor of {w} by
{d} units and only the two back walls, with no ceiling and no front walls. No
furniture and no people. A doorway gap on the lower-left edge of the floor,
where the guide marks it.`;

export const OBJECT_TEMPLATE = `{user_prompt}. A single object that sits on a square footprint. Simple bold
shapes that stay readable when shrunk to 64 pixels wide.`;
