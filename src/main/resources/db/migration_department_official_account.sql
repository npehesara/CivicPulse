-- CivicPulse Database Migration: Department Official User Account Link
-- Safe, idempotent migration for PostgreSQL (Render / Aiven / Local)
-- Preserves all existing data; existing departments remain valid with user_id = NULL
-- until provisioned by an Administrator.

-- 1. Add nullable user_id column to departments table
ALTER TABLE departments
    ADD COLUMN IF NOT EXISTS user_id BIGINT;

-- 2. Add foreign key constraint departments.user_id -> users.user_id if missing
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_schema = 'public'
          AND table_name = 'departments'
          AND constraint_name = 'fk_departments_official_user'
    ) THEN
        ALTER TABLE departments
            ADD CONSTRAINT fk_departments_official_user
            FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE SET NULL;
    END IF;
END $$;

-- 3. Add unique constraint on departments.user_id (allows multiple NULLs in PostgreSQL)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_schema = 'public'
          AND table_name = 'departments'
          AND constraint_name = 'uq_departments_user_id'
    ) THEN
        ALTER TABLE departments
            ADD CONSTRAINT uq_departments_user_id UNIQUE (user_id);
    END IF;
END $$;

-- 4. Enforce case-insensitive uniqueness on department_name if no duplicates exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM departments
        GROUP BY LOWER(TRIM(department_name))
        HAVING COUNT(*) > 1
    ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS uq_departments_name_lower
            ON departments (LOWER(TRIM(department_name)));
    ELSE
        RAISE NOTICE 'Duplicate department_name values exist; skipping uq_departments_name_lower index creation. Clean up duplicates before adding unique index.';
    END IF;
END $$;
