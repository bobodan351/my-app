ALTER TABLE "User"
ADD COLUMN "emailNotifications" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "resultNotifications" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "includeInLeaderboard" BOOLEAN NOT NULL DEFAULT false;
