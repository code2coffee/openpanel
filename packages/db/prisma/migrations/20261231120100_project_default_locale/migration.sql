-- Optional project default UI language ('en' or 'zh-CN').
-- NULL means inherit the workspace (organization) default language.
-- Safe to run online (metadata-only nullable column) and safe to re-run.
-- Rollback: switch back to the previous image only; keep this nullable column and migration record.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "defaultLocale" TEXT;
