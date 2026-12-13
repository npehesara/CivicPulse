-- Migration: Add resolution_images table for Department completion evidence photos
-- Safe, additive migration preserving all existing resolutions, issues, and issue_images.

CREATE TABLE IF NOT EXISTS resolution_images (
    image_id BIGSERIAL PRIMARY KEY,
    resolution_id BIGINT NOT NULL REFERENCES resolutions(resolution_id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    cloudinary_public_id VARCHAR(255),
    original_filename VARCHAR(255),
    file_size_bytes BIGINT,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_resolution_images_resolution_id
    ON resolution_images (resolution_id);
