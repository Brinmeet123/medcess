-- AlterTable
ALTER TABLE "Testimonial" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE "Testimonial" ADD COLUMN IF NOT EXISTS "userId" TEXT;

-- Backfill: existing rows stay public (approved + current visibility).
UPDATE "Testimonial" SET "status" = 'approved' WHERE "status" IS NULL OR "status" = '';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Testimonial_status_idx" ON "Testimonial"("status");
CREATE INDEX IF NOT EXISTS "Testimonial_userId_idx" ON "Testimonial"("userId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "Testimonial" ADD CONSTRAINT "Testimonial_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
