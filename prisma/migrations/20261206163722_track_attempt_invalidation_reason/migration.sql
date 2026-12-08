-- CreateEnum
CREATE TYPE "AttemptInvalidationReason" AS ENUM ('UNPUBLISHED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "OfficialAttempt" ADD COLUMN     "invalidationReason" "AttemptInvalidationReason";
