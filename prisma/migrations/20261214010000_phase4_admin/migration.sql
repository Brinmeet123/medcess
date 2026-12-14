-- Admin audit trail and switches for achievements and missions.
-- XP amounts and rank thresholds stay in application code.

CREATE TABLE "GamificationSetting" (
    "id" TEXT NOT NULL,
    "disabledAchievementIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "disabledMissionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GamificationSetting_pkey" PRIMARY KEY ("id")
);

INSERT INTO "GamificationSetting" ("id", "disabledAchievementIds", "disabledMissionIds", "updatedAt")
VALUES ('default', ARRAY[]::TEXT[], ARRAY[]::TEXT[], CURRENT_TIMESTAMP);

CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetUserId" TEXT,
    "reason" TEXT NOT NULL,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");
CREATE INDEX "AdminAuditLog_targetUserId_idx" ON "AdminAuditLog"("targetUserId");

ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
