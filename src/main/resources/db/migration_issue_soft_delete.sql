-- Incremental migration for soft deletion of citizen issues.
-- Preserves all existing issues, assignments, resolutions, moderation, and evidence records.

ALTER TABLE issues ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL;

CREATE INDEX IF NOT EXISTS idx_issues_is_deleted ON issues(is_deleted);
