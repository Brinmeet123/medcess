-- Practice XP, daily case attempts, and optional vocabulary case context.
-- Additive only: existing users, attempts, scores, and vocabulary rows stay in place.

ALTER TABLE "Vocab" ADD COLUMN "scenarioId" TEXT;

CREATE TABLE "XpAward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityKey" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "earnedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "XpAward_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DailyCaseAttempt" (
    "id" TEXT NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "puzzleDate" TEXT NOT NULL,
    "guesses" JSONB NOT NULL,
    "revealedClues" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'in_progress',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "claimedAt" TIMESTAMP(3),
    "claimedByUserId" TEXT,

    CONSTRAINT "DailyCaseAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GuestCaseCompletion" (
    "id" TEXT NOT NULL,
    "guestKey" TEXT NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "feedback" TEXT,
    "rubric" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "claimedByUserId" TEXT,

    CONSTRAINT "GuestCaseCompletion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "XpAward_userId_activityKey_key" ON "XpAward"("userId", "activityKey");
CREATE INDEX "XpAward_userId_earnedAt_idx" ON "XpAward"("userId", "earnedAt");

CREATE UNIQUE INDEX "DailyCaseAttempt_ownerKey_puzzleDate_key" ON "DailyCaseAttempt"("ownerKey", "puzzleDate");
CREATE INDEX "DailyCaseAttempt_ownerKey_status_idx" ON "DailyCaseAttempt"("ownerKey", "status");
CREATE INDEX "DailyCaseAttempt_puzzleDate_idx" ON "DailyCaseAttempt"("puzzleDate");

CREATE UNIQUE INDEX "GuestCaseCompletion_guestKey_scenarioId_key" ON "GuestCaseCompletion"("guestKey", "scenarioId");
CREATE INDEX "GuestCaseCompletion_guestKey_idx" ON "GuestCaseCompletion"("guestKey");

ALTER TABLE "XpAward" ADD CONSTRAINT "XpAward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- First completed account attempt per learner and case.
-- Stored scores are 0–100. Bonus XP is round(score / 5), capped at 20,
-- which is 1 XP per 10 points on the equivalent 200-point scale (40 base + up to 20).
-- Idempotent: a later deploy or a replay cannot insert a second award.
INSERT INTO "XpAward" ("id", "userId", "activityKey", "amount", "awardedAt", "earnedAt")
SELECT
    'xp_backfill_' || a."userId" || '_' || a."scenarioId",
    a."userId",
    'case:' || a."scenarioId",
    40 + LEAST(
        20,
        ROUND(
            LEAST(100, GREATEST(0, COALESCE(a."score", 0)))::numeric / 5
        )::int
    ),
    a."updatedAt",
    a."updatedAt"
FROM (
    SELECT DISTINCT ON ("userId", "scenarioId")
        "userId",
        "scenarioId",
        "score",
        "updatedAt"
    FROM "ScenarioAttempt"
    WHERE "status" = 'completed'
    ORDER BY "userId", "scenarioId", "updatedAt" ASC
) AS a
ON CONFLICT ("userId", "activityKey") DO NOTHING;
