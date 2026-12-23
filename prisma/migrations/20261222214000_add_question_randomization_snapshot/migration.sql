ALTER TABLE "Test"
ADD COLUMN "questionCount" INTEGER;

ALTER TABLE "OfficialAttempt"
ADD COLUMN "questionOrder" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "optionOrder" JSONB;
