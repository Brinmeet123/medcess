-- AlterTable
ALTER TABLE "Testimonial" ADD COLUMN IF NOT EXISTS "anonymous" BOOLEAN NOT NULL DEFAULT false;
