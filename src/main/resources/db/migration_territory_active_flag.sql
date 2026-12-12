-- Stage 2A Territory Migration Proposal: Add explicit active/inactive boundary flag
-- Safe and idempotent for PostgreSQL (Aiven / Render).
-- IMPORTANT: Do NOT auto-activate existing territories. Existing and new rows default to FALSE
-- until an Admin explicitly reviews and activates a valid GeoJSON Polygon/MultiPolygon boundary.

ALTER TABLE territories
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE;
