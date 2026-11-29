-- When set, the 3D standup's camera holds steady instead of bobbing (idle breathing and walking footsteps).
ALTER TABLE standups ADD COLUMN reduce_motion INTEGER NOT NULL DEFAULT 0
  CHECK (reduce_motion IN (0, 1));
