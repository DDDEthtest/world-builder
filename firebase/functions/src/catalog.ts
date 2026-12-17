/** Static catalog for pilot Hosting cutover (mirrors SQLite seed presets/gallery). */

export type PresetRow = {
  id: string;
  name: string;
  kind: string;
  min_w: number;
  max_w: number;
  min_d: number;
  max_d: number;
  height: number;
  has_interior: number;
  interior_w: number | null;
  interior_d: number | null;
  blocks_movement: number;
  can_be_collectible: number;
  generation_fee_credits: number;
  guide_kind: string;
};

export type GalleryRow = {
  id: string;
  preset_id: string;
  image_hash: string;
  label: string;
  gallery_kind: string;
  url: string;
};

export const PRESETS: PresetRow[] = [
  {
    id: "preset_building",
    name: "Building",
    kind: "building",
    min_w: 10,
    max_w: 10,
    min_d: 10,
    max_d: 10,
    height: 10,
    has_interior: 1,
    interior_w: 8,
    interior_d: 8,
    blocks_movement: 1,
    can_be_collectible: 0,
    generation_fee_credits: 1,
    guide_kind: "building",
  },
  {
    id: "preset_solid",
    name: "Solid object",
    kind: "object",
    min_w: 1,
    max_w: 1,
    min_d: 1,
    max_d: 1,
    height: 1,
    has_interior: 0,
    interior_w: null,
    interior_d: null,
    blocks_movement: 1,
    can_be_collectible: 1,
    generation_fee_credits: 1,
    guide_kind: "object",
  },
  {
    id: "preset_small",
    name: "Small item",
    kind: "object",
    min_w: 1,
    max_w: 1,
    min_d: 1,
    max_d: 1,
    height: 1,
    has_interior: 0,
    interior_w: null,
    interior_d: null,
    blocks_movement: 0,
    can_be_collectible: 1,
    generation_fee_credits: 1,
    guide_kind: "object",
  },
];

export const GALLERY: GalleryRow[] = [
  {
    id: "gal_building_cottage_a",
    preset_id: "preset_building",
    image_hash: "cottage_a",
    label: "Cottage A",
    gallery_kind: "exterior",
    url: "/storage/gallery/preset_building_cottage_a.png",
  },
  {
    id: "gal_building_cottage_b",
    preset_id: "preset_building",
    image_hash: "cottage_b",
    label: "Cottage B",
    gallery_kind: "exterior",
    url: "/storage/gallery/preset_building_cottage_b.png",
  },
  {
    id: "gal_building_interior",
    preset_id: "preset_building",
    image_hash: "interior_cutaway",
    label: "Interior cutaway",
    gallery_kind: "interior",
    url: "/storage/gallery/preset_building_interior_cutaway.png",
  },
  {
    id: "gal_solid_tree",
    preset_id: "preset_solid",
    image_hash: "tree",
    label: "Tree",
    gallery_kind: "object",
    url: "/storage/gallery/preset_solid_tree.png",
  },
  {
    id: "gal_solid_statue",
    preset_id: "preset_solid",
    image_hash: "statue",
    label: "Statue",
    gallery_kind: "object",
    url: "/storage/gallery/preset_solid_statue.png",
  },
  {
    id: "gal_small_coin",
    preset_id: "preset_small",
    image_hash: "coin",
    label: "Coin",
    gallery_kind: "object",
    url: "/storage/gallery/preset_small_coin.png",
  },
  {
    id: "gal_small_flower",
    preset_id: "preset_small",
    image_hash: "flower",
    label: "Flower",
    gallery_kind: "object",
    url: "/storage/gallery/preset_small_flower.png",
  },
];
