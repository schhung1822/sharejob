-- CreateEnum
CREATE TYPE "VerificationChannel" AS ENUM ('EMAIL', 'ZNS');

-- CreateEnum
CREATE TYPE "McpKeyStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');

-- CreateEnum
CREATE TYPE "KnowledgeStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CriteriaScope" AS ENUM ('FIELD', 'ROLE', 'COMPANY');

-- CreateEnum
CREATE TYPE "KnowledgeSourceStatus" AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "KnowledgeDraftStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedPhoneEnc" TEXT,
ADD COLUMN     "verifiedPhoneHash" TEXT;

-- CreateTable
CREATE TABLE "VerificationCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "VerificationChannel" NOT NULL,
    "targetHash" TEXT NOT NULL,
    "targetEnc" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Khoá MCP',
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyEnc" TEXT NOT NULL,
    "status" "McpKeyStatus" NOT NULL DEFAULT 'ACTIVE',
    "dailyLimit" INTEGER,
    "perMinuteLimit" INTEGER,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "lastClient" TEXT,
    "totalCalls" INTEGER NOT NULL DEFAULT 0,
    "statusReason" TEXT,
    "statusChangedBy" TEXT,
    "statusChangedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "McpKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpUsageLog" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "tool" TEXT,
    "client" TEXT,
    "ipHash" TEXT,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobRole" (
    "id" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "aliases" TEXT[],
    "summary" TEXT,
    "levels" TEXT[],
    "keywords" TEXT[],
    "status" "KnowledgeStatus" NOT NULL DEFAULT 'DRAFT',
    "order" INTEGER NOT NULL DEFAULT 0,
    "sourceId" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "aliases" TEXT[],
    "fieldId" TEXT,
    "website" TEXT,
    "size" TEXT,
    "overview" TEXT,
    "culture" TEXT,
    "hiringProcess" TEXT,
    "notes" TEXT,
    "sources" JSONB,
    "status" "KnowledgeStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceId" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HiringCriteria" (
    "id" TEXT NOT NULL,
    "scope" "CriteriaScope" NOT NULL,
    "fieldId" TEXT,
    "roleId" TEXT,
    "companyId" TEXT,
    "seniority" TEXT,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "items" JSONB NOT NULL,
    "keywords" TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "KnowledgeStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceId" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HiringCriteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CvGuideline" (
    "id" TEXT NOT NULL,
    "fieldId" TEXT,
    "roleId" TEXT,
    "seniority" TEXT,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "pages" INTEGER NOT NULL DEFAULT 1,
    "sections" JSONB NOT NULL,
    "tips" TEXT[],
    "pitfalls" TEXT[],
    "sampleLines" TEXT[],
    "templateSlugs" TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "KnowledgeStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceId" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CvGuideline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeSource" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT,
    "rawText" TEXT NOT NULL,
    "hint" JSONB,
    "status" "KnowledgeSourceStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeDraft" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetId" TEXT,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "status" "KnowledgeDraftStatus" NOT NULL DEFAULT 'PENDING',
    "resultId" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnowledgeDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VerificationCode_userId_channel_createdAt_idx" ON "VerificationCode"("userId", "channel", "createdAt");

-- CreateIndex
CREATE INDEX "VerificationCode_targetHash_createdAt_idx" ON "VerificationCode"("targetHash", "createdAt");

-- CreateIndex
CREATE INDEX "VerificationCode_createdAt_idx" ON "VerificationCode"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "McpKey_keyHash_key" ON "McpKey"("keyHash");

-- CreateIndex
CREATE INDEX "McpKey_userId_status_idx" ON "McpKey"("userId", "status");

-- CreateIndex
CREATE INDEX "McpKey_status_lastUsedAt_idx" ON "McpKey"("status", "lastUsedAt");

-- CreateIndex
CREATE INDEX "McpUsageLog_keyId_createdAt_idx" ON "McpUsageLog"("keyId", "createdAt");

-- CreateIndex
CREATE INDEX "McpUsageLog_userId_createdAt_idx" ON "McpUsageLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "McpUsageLog_createdAt_idx" ON "McpUsageLog"("createdAt");

-- CreateIndex
CREATE INDEX "McpUsageLog_tool_createdAt_idx" ON "McpUsageLog"("tool", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobRole_slug_key" ON "JobRole"("slug");

-- CreateIndex
CREATE INDEX "JobRole_fieldId_status_idx" ON "JobRole"("fieldId", "status");

-- CreateIndex
CREATE INDEX "JobRole_status_idx" ON "JobRole"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Company_slug_key" ON "Company"("slug");

-- CreateIndex
CREATE INDEX "Company_status_idx" ON "Company"("status");

-- CreateIndex
CREATE INDEX "Company_fieldId_idx" ON "Company"("fieldId");

-- CreateIndex
CREATE INDEX "HiringCriteria_scope_status_idx" ON "HiringCriteria"("scope", "status");

-- CreateIndex
CREATE INDEX "HiringCriteria_fieldId_status_idx" ON "HiringCriteria"("fieldId", "status");

-- CreateIndex
CREATE INDEX "HiringCriteria_roleId_status_idx" ON "HiringCriteria"("roleId", "status");

-- CreateIndex
CREATE INDEX "HiringCriteria_companyId_status_idx" ON "HiringCriteria"("companyId", "status");

-- CreateIndex
CREATE INDEX "CvGuideline_fieldId_status_idx" ON "CvGuideline"("fieldId", "status");

-- CreateIndex
CREATE INDEX "CvGuideline_roleId_status_idx" ON "CvGuideline"("roleId", "status");

-- CreateIndex
CREATE INDEX "KnowledgeSource_status_createdAt_idx" ON "KnowledgeSource"("status", "createdAt");

-- CreateIndex
CREATE INDEX "KnowledgeDraft_status_createdAt_idx" ON "KnowledgeDraft"("status", "createdAt");

-- CreateIndex
CREATE INDEX "KnowledgeDraft_sourceId_idx" ON "KnowledgeDraft"("sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "User_verifiedPhoneHash_key" ON "User"("verifiedPhoneHash");

-- AddForeignKey
ALTER TABLE "VerificationCode" ADD CONSTRAINT "VerificationCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpKey" ADD CONSTRAINT "McpKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpUsageLog" ADD CONSTRAINT "McpUsageLog_keyId_fkey" FOREIGN KEY ("keyId") REFERENCES "McpKey"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobRole" ADD CONSTRAINT "JobRole_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "FieldCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "FieldCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HiringCriteria" ADD CONSTRAINT "HiringCriteria_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "FieldCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HiringCriteria" ADD CONSTRAINT "HiringCriteria_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "JobRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HiringCriteria" ADD CONSTRAINT "HiringCriteria_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CvGuideline" ADD CONSTRAINT "CvGuideline_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "FieldCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CvGuideline" ADD CONSTRAINT "CvGuideline_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "JobRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeDraft" ADD CONSTRAINT "KnowledgeDraft_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "KnowledgeSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Người dùng đăng nhập bằng Google đã được Google xác minh email
UPDATE "User" SET "emailVerifiedAt" = "createdAt" WHERE "googleSub" IS NOT NULL AND "emailVerifiedAt" IS NULL;
