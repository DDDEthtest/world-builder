import type { CatalogItem, Category } from "./types";

export const CATALOG: CatalogItem[] = [
  // —— Build ——
  {
    id: "house",
    name: "House",
    category: "build",
    footprint: [3, 3],
    blocksMovement: true,
    glowsAtNight: true,
    parts: [
      { shape: "box", size: [2.8, 1.4, 2.8], pos: [0, 0.7, 0], color: "#f5e6d3" },
      { shape: "cone", size: [2.2, 1.2, 2.2], pos: [0, 2.1, 0], color: "#e07070" },
      { shape: "box", size: [0.55, 0.9, 0.12], pos: [0, 0.45, 1.41], color: "#8b5a2b" },
      {
        shape: "box",
        size: [0.45, 0.45, 0.08],
        pos: [-0.75, 0.95, 1.42],
        color: "#7ec8e3",
        emissive: "#ffe9a8",
        glow: true,
      },
      {
        shape: "box",
        size: [0.45, 0.45, 0.08],
        pos: [0.75, 0.95, 1.42],
        color: "#7ec8e3",
        emissive: "#ffe9a8",
        glow: true,
      },
      { shape: "cylinder", size: [0.12, 0.7, 0.12], pos: [0.9, 2.4, -0.6], color: "#c9b8a6" },
    ],
  },
  {
    id: "shed",
    name: "Shed",
    category: "build",
    footprint: [2, 2],
    blocksMovement: true,
    parts: [
      { shape: "box", size: [1.8, 1.1, 1.8], pos: [0, 0.55, 0], color: "#c9a66b" },
      { shape: "box", size: [2.0, 0.55, 2.0], pos: [0, 1.35, 0], color: "#6b8f71" },
      { shape: "box", size: [0.45, 0.75, 0.1], pos: [0, 0.38, 0.91], color: "#6b4423" },
    ],
  },
  {
    id: "windmill",
    name: "Windmill",
    category: "build",
    footprint: [2, 2],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.55, 2.2, 0.55], pos: [0, 1.1, 0], color: "#f0e6d8" },
      { shape: "cone", size: [0.75, 0.7, 0.75], pos: [0, 2.5, 0], color: "#d45d5d" },
      { shape: "box", size: [1.6, 0.12, 0.18], pos: [0, 2.0, 0.35], color: "#e8dcc8" },
      { shape: "box", size: [0.18, 1.6, 0.12], pos: [0, 2.0, 0.35], color: "#e8dcc8" },
    ],
  },
  {
    id: "bridge",
    name: "Bridge",
    category: "build",
    footprint: [3, 1],
    blocksMovement: false,
    parts: [
      { shape: "box", size: [2.8, 0.12, 0.9], pos: [0, 0.2, 0], color: "#c98a4b" },
      { shape: "box", size: [0.1, 0.55, 0.9], pos: [-1.35, 0.4, 0], color: "#8a5a2b" },
      { shape: "box", size: [0.1, 0.55, 0.9], pos: [1.35, 0.4, 0], color: "#8a5a2b" },
      { shape: "box", size: [2.8, 0.08, 0.08], pos: [0, 0.7, -0.4], color: "#8a5a2b" },
      { shape: "box", size: [2.8, 0.08, 0.08], pos: [0, 0.7, 0.4], color: "#8a5a2b" },
    ],
  },
  {
    id: "well",
    name: "Well",
    category: "build",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.45, 0.55, 0.45], pos: [0, 0.28, 0], color: "#9aa3ad" },
      { shape: "cylinder", size: [0.35, 0.2, 0.35], pos: [0, 0.45, 0], color: "#5a8fbf" },
      { shape: "box", size: [0.08, 0.7, 0.08], pos: [-0.35, 0.7, 0], color: "#8a5a2b" },
      { shape: "box", size: [0.08, 0.7, 0.08], pos: [0.35, 0.7, 0], color: "#8a5a2b" },
      { shape: "box", size: [0.9, 0.08, 0.08], pos: [0, 1.05, 0], color: "#8a5a2b" },
      { shape: "cone", size: [0.55, 0.35, 0.55], pos: [0, 1.25, 0], color: "#c45c5c" },
    ],
  },

  // —— Furniture ——
  {
    id: "bench",
    name: "Bench",
    category: "furniture",
    footprint: [2, 1],
    blocksMovement: true,
    parts: [
      { shape: "box", size: [1.8, 0.12, 0.5], pos: [0, 0.45, 0], color: "#c98a4b" },
      { shape: "box", size: [0.12, 0.45, 0.42], pos: [-0.8, 0.22, 0], color: "#8a5a2b" },
      { shape: "box", size: [0.12, 0.45, 0.42], pos: [0.8, 0.22, 0], color: "#8a5a2b" },
      { shape: "box", size: [1.8, 0.35, 0.1], pos: [0, 0.7, -0.2], color: "#c98a4b" },
    ],
  },
  {
    id: "table",
    name: "Table",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "box", size: [0.9, 0.08, 0.9], pos: [0, 0.55, 0], color: "#d4a574" },
      { shape: "cylinder", size: [0.1, 0.5, 0.1], pos: [0, 0.25, 0], color: "#8a5a2b" },
    ],
  },
  {
    id: "round-table",
    name: "Round table",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.5, 0.08, 0.5], pos: [0, 0.55, 0], color: "#e0b888" },
      { shape: "cylinder", size: [0.1, 0.5, 0.1], pos: [0, 0.25, 0], color: "#8a5a2b" },
    ],
  },
  {
    id: "chair",
    name: "Chair",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "box", size: [0.45, 0.08, 0.45], pos: [0, 0.35, 0], color: "#c98a4b" },
      { shape: "box", size: [0.08, 0.35, 0.08], pos: [-0.16, 0.17, -0.16], color: "#8a5a2b" },
      { shape: "box", size: [0.08, 0.35, 0.08], pos: [0.16, 0.17, -0.16], color: "#8a5a2b" },
      { shape: "box", size: [0.08, 0.35, 0.08], pos: [-0.16, 0.17, 0.16], color: "#8a5a2b" },
      { shape: "box", size: [0.08, 0.35, 0.08], pos: [0.16, 0.17, 0.16], color: "#8a5a2b" },
      { shape: "box", size: [0.45, 0.4, 0.08], pos: [0, 0.58, -0.18], color: "#c98a4b" },
    ],
  },
  {
    id: "streetlamp",
    name: "Streetlamp",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    glowsAtNight: true,
    parts: [
      { shape: "cylinder", size: [0.08, 1.4, 0.08], pos: [0, 0.7, 0], color: "#6b6b6b" },
      { shape: "box", size: [0.35, 0.08, 0.08], pos: [0.15, 1.35, 0], color: "#6b6b6b" },
      {
        shape: "sphere",
        size: [0.18, 0.18, 0.18],
        pos: [0.32, 1.28, 0],
        color: "#fff4c2",
        emissive: "#ffd88a",
        glow: true,
      },
    ],
  },
  {
    id: "mailbox",
    name: "Mailbox",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.06, 0.7, 0.06], pos: [0, 0.35, 0], color: "#8a5a2b" },
      { shape: "box", size: [0.4, 0.28, 0.25], pos: [0, 0.85, 0], color: "#5b8fd9" },
      { shape: "box", size: [0.42, 0.08, 0.28], pos: [0, 1.02, 0], color: "#4a7bc0" },
    ],
  },
  {
    id: "signpost",
    name: "Signpost",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.06, 1.0, 0.06], pos: [0, 0.5, 0], color: "#8a5a2b" },
      { shape: "box", size: [0.7, 0.28, 0.08], pos: [0.2, 0.95, 0], color: "#e8d5a8" },
    ],
  },
  {
    id: "fence",
    name: "Fence",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "box", size: [0.1, 0.7, 0.1], pos: [-0.35, 0.35, 0], color: "#d4b483" },
      { shape: "box", size: [0.1, 0.7, 0.1], pos: [0.35, 0.35, 0], color: "#d4b483" },
      { shape: "box", size: [0.9, 0.1, 0.08], pos: [0, 0.45, 0], color: "#c9a66b" },
      { shape: "box", size: [0.9, 0.1, 0.08], pos: [0, 0.25, 0], color: "#c9a66b" },
    ],
  },
  {
    id: "flower-pot",
    name: "Flower pot",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.28, 0.35, 0.28], pos: [0, 0.18, 0], color: "#c45c4a" },
      { shape: "sphere", size: [0.12, 0.12, 0.12], pos: [0, 0.48, 0], color: "#f2a0c0" },
      { shape: "sphere", size: [0.1, 0.1, 0.1], pos: [0.1, 0.42, 0.05], color: "#f7c948" },
      { shape: "sphere", size: [0.1, 0.1, 0.1], pos: [-0.08, 0.44, -0.05], color: "#9ad0f5" },
    ],
  },
  {
    id: "rock",
    name: "Rock",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "sphere", size: [0.4, 0.28, 0.35], pos: [0, 0.18, 0], color: "#9aa3ad" },
      { shape: "sphere", size: [0.22, 0.18, 0.2], pos: [0.2, 0.12, 0.1], color: "#8a9299" },
    ],
  },
  {
    id: "stump",
    name: "Stump",
    category: "furniture",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.35, 0.4, 0.35], pos: [0, 0.2, 0], color: "#8a5a2b" },
      { shape: "cylinder", size: [0.32, 0.05, 0.32], pos: [0, 0.4, 0], color: "#d4b483" },
    ],
  },

  // —— Plants ——
  {
    id: "fruit-tree",
    name: "Fruit tree",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.12, 0.9, 0.12], pos: [0, 0.45, 0], color: "#8a5a2b" },
      { shape: "sphere", size: [0.7, 0.65, 0.7], pos: [0, 1.25, 0], color: "#5faf6a" },
      { shape: "sphere", size: [0.12, 0.12, 0.12], pos: [0.35, 1.15, 0.2], color: "#e85d5d" },
      { shape: "sphere", size: [0.12, 0.12, 0.12], pos: [-0.25, 1.3, -0.15], color: "#e85d5d" },
      { shape: "sphere", size: [0.12, 0.12, 0.12], pos: [0.1, 1.0, -0.35], color: "#f0a020" },
    ],
  },
  {
    id: "cherry-tree",
    name: "Cherry tree",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.1, 0.85, 0.1], pos: [0, 0.42, 0], color: "#8a5a2b" },
      { shape: "sphere", size: [0.75, 0.6, 0.75], pos: [0, 1.2, 0], color: "#f2a0c0" },
      { shape: "sphere", size: [0.45, 0.4, 0.45], pos: [0.35, 1.35, 0.1], color: "#f7b8d0" },
    ],
  },
  {
    id: "pine",
    name: "Pine",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "cylinder", size: [0.1, 0.7, 0.1], pos: [0, 0.35, 0], color: "#6b4423" },
      { shape: "cone", size: [0.7, 0.9, 0.7], pos: [0, 1.0, 0], color: "#3d8b55" },
      { shape: "cone", size: [0.55, 0.75, 0.55], pos: [0, 1.45, 0], color: "#4a9e62" },
      { shape: "cone", size: [0.35, 0.55, 0.35], pos: [0, 1.85, 0], color: "#57b070" },
    ],
  },
  {
    id: "bush",
    name: "Bush",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: true,
    parts: [
      { shape: "sphere", size: [0.45, 0.35, 0.4], pos: [0, 0.28, 0], color: "#5faf6a" },
      { shape: "sphere", size: [0.3, 0.28, 0.3], pos: [0.25, 0.25, 0.1], color: "#6db872" },
      { shape: "sphere", size: [0.28, 0.25, 0.28], pos: [-0.2, 0.22, -0.1], color: "#4a9e62" },
    ],
  },
  {
    id: "flowers-pink",
    name: "Pink flowers",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: false,
    parts: [
      { shape: "cylinder", size: [0.03, 0.25, 0.03], pos: [-0.15, 0.12, 0.1], color: "#4a9e62" },
      { shape: "sphere", size: [0.1, 0.08, 0.1], pos: [-0.15, 0.28, 0.1], color: "#f2a0c0" },
      { shape: "cylinder", size: [0.03, 0.22, 0.03], pos: [0.12, 0.11, -0.08], color: "#4a9e62" },
      { shape: "sphere", size: [0.09, 0.07, 0.09], pos: [0.12, 0.25, -0.08], color: "#f7b8d0" },
      { shape: "cylinder", size: [0.03, 0.2, 0.03], pos: [0.05, 0.1, 0.15], color: "#4a9e62" },
      { shape: "sphere", size: [0.08, 0.07, 0.08], pos: [0.05, 0.22, 0.15], color: "#e878a0" },
    ],
  },
  {
    id: "flowers-yellow",
    name: "Yellow flowers",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: false,
    parts: [
      { shape: "cylinder", size: [0.03, 0.25, 0.03], pos: [-0.12, 0.12, 0.08], color: "#4a9e62" },
      { shape: "sphere", size: [0.1, 0.08, 0.1], pos: [-0.12, 0.28, 0.08], color: "#f7c948" },
      { shape: "cylinder", size: [0.03, 0.22, 0.03], pos: [0.14, 0.11, -0.1], color: "#4a9e62" },
      { shape: "sphere", size: [0.09, 0.07, 0.09], pos: [0.14, 0.25, -0.1], color: "#ffe066" },
      { shape: "cylinder", size: [0.03, 0.2, 0.03], pos: [0, 0.1, 0.12], color: "#4a9e62" },
      { shape: "sphere", size: [0.08, 0.07, 0.08], pos: [0, 0.22, 0.12], color: "#f0a020" },
    ],
  },
  {
    id: "flowers-blue",
    name: "Blue flowers",
    category: "plants",
    footprint: [1, 1],
    blocksMovement: false,
    parts: [
      { shape: "cylinder", size: [0.03, 0.25, 0.03], pos: [-0.1, 0.12, 0.1], color: "#4a9e62" },
      { shape: "sphere", size: [0.1, 0.08, 0.1], pos: [-0.1, 0.28, 0.1], color: "#7ec8e3" },
      { shape: "cylinder", size: [0.03, 0.22, 0.03], pos: [0.15, 0.11, -0.05], color: "#4a9e62" },
      { shape: "sphere", size: [0.09, 0.07, 0.09], pos: [0.15, 0.25, -0.05], color: "#9ad0f5" },
      { shape: "cylinder", size: [0.03, 0.2, 0.03], pos: [0.02, 0.1, 0.14], color: "#4a9e62" },
      { shape: "sphere", size: [0.08, 0.07, 0.08], pos: [0.02, 0.22, 0.14], color: "#5b8fd9" },
    ],
  },
];

const byId = new Map(CATALOG.map((c) => [c.id, c]));

export function getCatalogItem(
  id: string,
  custom: CatalogItem[] = [],
): CatalogItem | undefined {
  return byId.get(id) ?? custom.find((c) => c.id === id);
}

export function catalogByCategory(category: Category): CatalogItem[] {
  return CATALOG.filter((c) => c.category === category);
}
