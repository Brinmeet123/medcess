-- Phase 1 XP detail. Existing awards, users, and scores stay in place.
-- xpRulesVersion 0 means the next signed-in request may insert missing bonuses.
-- Those inserts use the unique (userId, activityKey) key, so a rerun cannot double-pay.

ALTER TABLE "User" ADD COLUMN "xpRulesVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "XpAward" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "XpAward" ADD COLUMN "refId" TEXT;

CREATE INDEX "XpAward_userId_awardedAt_idx" ON "XpAward"("userId", "awardedAt");

UPDATE "XpAward"
SET "source" = 'case_first',
    "refId" = substring("activityKey" from 6)
WHERE "source" = 'legacy'
  AND "activityKey" LIKE 'case:%'
  AND "activityKey" NOT LIKE 'case:%:%';

UPDATE "XpAward"
SET "source" = 'daily_case',
    "refId" = split_part("activityKey", ':', 2)
WHERE "source" = 'legacy'
  AND "activityKey" LIKE 'daily:%';
