export const PLOT_SIZE = 32;
export const TILE = 1;
export const SAVE_KEY = "cozy-world-v1";
export const WORLD_VERSION = 1;
export const DAY_LENGTH_MS = 10 * 60 * 1000;
export const AUTOSAVE_MS = 3000;

export const CAMERA = {
  pitch: 42 * (Math.PI / 180),
  fov: 30,
  distanceMin: 18,
  distanceMax: 48,
  distanceDefault: 34,
  followLerp: 0.08,
};

/** Sampled voxel-language targets. Painted atlas still uses these albedos. */
export const COLORS = {
  grassA: "#b5e767",
  grassB: "#a5df5e",
  grassFleck: "#86b44e",
  path: "#e1c68f",
  sand: "#e5cd98",
  water: "#7fd8f2",
  dirt: "#c4a06a",
  skyDay: "#8eddf7",
  skyNight: "#1a2744",
  fogDay: "#d8fcff",
  fogNight: "#1a2744",
  sunDay: "#fff6ea",
  sunNight: "#8aa0d0",
  hemiSky: "#e7f6ff",
  hemiGround: "#eef3c8",
};
