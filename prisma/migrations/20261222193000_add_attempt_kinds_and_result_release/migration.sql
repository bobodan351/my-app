CREATE TYPE "AttemptKind" AS ENUM ('OFFICIAL', 'PRACTICE');
CREATE TYPE "ResultReleasePolicy" AS ENUM ('AFTER_WINDOW_CLOSE', 'IMMEDIATE');

ALTER TABLE "Test"
ADD COLUMN "resultReleasePolicy" "ResultReleasePolicy" NOT NULL DEFAULT 'AFTER_WINDOW_CLOSE';

ALTER TABLE "OfficialAttempt"
ADD COLUMN "kind" "AttemptKind" NOT NULL DEFAULT 'OFFICIAL';

ALTER TABLE "OfficialAttempt"
ADD COLUMN "officialKey" TEXT;

UPDATE "OfficialAttempt"
SET "officialKey" = "userId" || ':' || "testId";

DROP INDEX "OfficialAttempt_userId_testId_key";

CREATE UNIQUE INDEX "OfficialAttempt_officialKey_key"
ON "OfficialAttempt"("officialKey");

CREATE INDEX "OfficialAttempt_userId_testId_kind_status_idx"
ON "OfficialAttempt"("userId", "testId", "kind", "status");

CREATE INDEX "OfficialAttempt_testId_kind_status_score_idx"
ON "OfficialAttempt"("testId", "kind", "status", "score");
