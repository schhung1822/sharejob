-- CreateEnum
CREATE TYPE "SurveyQuestionKind" AS ENUM ('SINGLE', 'MULTI', 'URL');

-- CreateEnum
CREATE TYPE "SurveyOptionSource" AS ENUM ('CUSTOM', 'FIELDS', 'PROVINCES', 'EXPERIENCE', 'SALARY');

-- CreateEnum
CREATE TYPE "SurveyStatus" AS ENUM ('COMPLETED', 'SKIPPED');

-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'SURVEY_RESPONSE';

-- CreateTable
CREATE TABLE "SurveyQuestion" (
    "id" TEXT NOT NULL,
    "role" "AccountRole" NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "hint" TEXT,
    "kind" "SurveyQuestionKind" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "maxSelect" INTEGER,
    "source" "SurveyOptionSource" NOT NULL DEFAULT 'CUSTOM',
    "options" JSONB NOT NULL DEFAULT '[]',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurveyQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyResponse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "AccountRole" NOT NULL,
    "status" "SurveyStatus" NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "linksEnc" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurveyResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SurveyQuestion_role_sortOrder_idx" ON "SurveyQuestion"("role", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "SurveyQuestion_role_key_key" ON "SurveyQuestion"("role", "key");

-- CreateIndex
CREATE INDEX "SurveyResponse_role_status_idx" ON "SurveyResponse"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SurveyResponse_userId_role_key" ON "SurveyResponse"("userId", "role");

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
