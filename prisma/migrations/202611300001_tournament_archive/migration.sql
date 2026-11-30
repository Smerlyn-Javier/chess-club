ALTER TABLE "competitions"."tournaments"
  ADD COLUMN "archived_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "tournaments_archived_private"
    CHECK ("archived_at" IS NULL OR NOT "public");
