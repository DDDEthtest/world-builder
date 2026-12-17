-- Pilot schema (Supabase-shaped). Applied by apps/api SQLite bootstrap with type adaptations.

-- users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  avatar_preset TEXT NOT NULL DEFAULT 'villager',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- plots: one per user
CREATE TABLE IF NOT EXISTS plots (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  width INTEGER NOT NULL DEFAULT 50,
  depth INTEGER NOT NULL DEFAULT 50,
  entrance_gx INTEGER NOT NULL,
  entrance_gy INTEGER NOT NULL,
  share_slug TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- presets: admin-managed element types
CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('building', 'object')),
  min_w INTEGER NOT NULL,
  max_w INTEGER NOT NULL,
  min_d INTEGER NOT NULL,
  max_d INTEGER NOT NULL,
  height INTEGER NOT NULL,
  has_interior INTEGER NOT NULL DEFAULT 0,
  interior_w INTEGER,
  interior_d INTEGER,
  blocks_movement INTEGER NOT NULL DEFAULT 1,
  can_be_collectible INTEGER NOT NULL DEFAULT 0,
  generation_fee_credits INTEGER NOT NULL DEFAULT 1,
  prompt_template TEXT NOT NULL,
  interior_prompt_template TEXT,
  guide_kind TEXT NOT NULL DEFAULT 'object'
);

-- content-addressed images
CREATE TABLE IF NOT EXISTS images (
  hash TEXT PRIMARY KEY,
  storage_path TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('original', 'game', 'guide', 'style'))
);

-- gallery images attached to presets
CREATE TABLE IF NOT EXISTS preset_gallery (
  id TEXT PRIMARY KEY,
  preset_id TEXT NOT NULL REFERENCES presets(id),
  image_hash TEXT NOT NULL REFERENCES images(hash),
  label TEXT NOT NULL,
  gallery_kind TEXT NOT NULL CHECK (gallery_kind IN ('exterior', 'interior', 'object')) DEFAULT 'object'
);

-- designs: immutable after insert (core columns)
CREATE TABLE IF NOT EXISTS designs (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(id),
  preset_id TEXT NOT NULL REFERENCES presets(id),
  w INTEGER NOT NULL,
  d INTEGER NOT NULL,
  h INTEGER NOT NULL,
  image_hash TEXT NOT NULL REFERENCES images(hash),
  interior_image_hash TEXT REFERENCES images(hash),
  collectible INTEGER NOT NULL DEFAULT 0,
  edition_size INTEGER,
  source TEXT NOT NULL CHECK (source IN ('prompt', 'gallery')),
  prompt_text TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (
    (collectible = 0 AND edition_size IS NULL)
    OR (collectible = 1 AND edition_size BETWEEN 1 AND 10)
  )
);

-- admin hide flag separate from immutable design row
CREATE TABLE IF NOT EXISTS design_flags (
  design_id TEXT PRIMARY KEY REFERENCES designs(id),
  hidden INTEGER NOT NULL DEFAULT 0
);

-- placements
CREATE TABLE IF NOT EXISTS placements (
  id TEXT PRIMARY KEY,
  design_id TEXT NOT NULL REFERENCES designs(id),
  plot_id TEXT NOT NULL REFERENCES plots(id),
  space TEXT NOT NULL CHECK (space IN ('plot', 'interior')),
  building_placement_id TEXT REFERENCES placements(id),
  gx INTEGER NOT NULL,
  gy INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- numbered copies of collectible designs
CREATE TABLE IF NOT EXISTS copies (
  id TEXT PRIMARY KEY,
  design_id TEXT NOT NULL REFERENCES designs(id),
  serial INTEGER NOT NULL,
  owner_id TEXT REFERENCES users(id),
  collected_at TEXT,
  cancelled INTEGER NOT NULL DEFAULT 0,
  UNIQUE (design_id, serial)
);

CREATE UNIQUE INDEX IF NOT EXISTS copies_one_per_owner
  ON copies(design_id, owner_id)
  WHERE owner_id IS NOT NULL AND cancelled = 0;

-- ownership history
CREATE TABLE IF NOT EXISTS transfers (
  id TEXT PRIMARY KEY,
  copy_id TEXT NOT NULL REFERENCES copies(id),
  from_user_id TEXT,
  to_user_id TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  reason TEXT NOT NULL
);

-- generation attempts
CREATE TABLE IF NOT EXISTS generations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  preset_id TEXT NOT NULL REFERENCES presets(id),
  plot_id TEXT NOT NULL REFERENCES plots(id),
  space TEXT NOT NULL DEFAULT 'plot',
  building_placement_id TEXT,
  gx INTEGER NOT NULL,
  gy INTEGER NOT NULL,
  w INTEGER NOT NULL,
  d INTEGER NOT NULL,
  h INTEGER NOT NULL,
  prompt TEXT,
  status TEXT NOT NULL,
  image_hash TEXT,
  original_hash TEXT,
  credits_charged INTEGER NOT NULL DEFAULT 0,
  accepted INTEGER NOT NULL DEFAULT 0,
  validation_ok INTEGER,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- append-only credit ledger
CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('grant', 'generation_fee', 'edition_fee', 'refund')),
  reference_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS credit_ledger_user ON credit_ledger(user_id);
CREATE INDEX IF NOT EXISTS placements_plot ON placements(plot_id);
CREATE INDEX IF NOT EXISTS copies_design ON copies(design_id);
