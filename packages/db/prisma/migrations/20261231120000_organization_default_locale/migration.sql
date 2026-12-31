-- Optional workspace default UI language ('en' or 'zh-CN').
-- NULL means unset, falling back to the application default ('en').
-- Safe to run online (metadata-only nullable column) and safe to re-run.
-- Rollback: switch back to the previous image only; keep this nullable column and migration record.
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "defaultLocale" TEXT;
