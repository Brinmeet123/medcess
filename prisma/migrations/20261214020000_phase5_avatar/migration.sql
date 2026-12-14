-- Chosen public mark. Reward amounts stay in lib/xp.ts.
ALTER TABLE "User" ADD COLUMN "avatarId" TEXT NOT NULL DEFAULT 'initials';
