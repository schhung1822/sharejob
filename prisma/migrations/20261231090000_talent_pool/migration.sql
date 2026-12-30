-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'TALENT_POOL';

-- CreateEnum
CREATE TYPE "TalentSeeking" AS ENUM ('ACTIVE', 'OPEN');

-- CreateTable
CREATE TABLE "TalentPoolEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seeking" "TalentSeeking" NOT NULL,
    "fieldSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "provinceSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "consentHash" TEXT NOT NULL,
    "termsVersion" TEXT NOT NULL,
    "privacyVersion" TEXT NOT NULL,
    "scope" INTEGER NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TalentPoolEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TalentPoolAccess" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TalentPoolAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TalentPoolEntry_userId_key" ON "TalentPoolEntry"("userId");

-- CreateIndex
CREATE INDEX "TalentPoolEntry_expiresAt_idx" ON "TalentPoolEntry"("expiresAt");

-- CreateIndex
CREATE INDEX "TalentPoolEntry_seeking_confirmedAt_idx" ON "TalentPoolEntry"("seeking", "confirmedAt");

-- CreateIndex
CREATE INDEX "TalentPoolAccess_entryId_createdAt_idx" ON "TalentPoolAccess"("entryId", "createdAt");

-- CreateIndex
CREATE INDEX "TalentPoolAccess_viewerId_createdAt_idx" ON "TalentPoolAccess"("viewerId", "createdAt");

-- AddForeignKey
ALTER TABLE "TalentPoolEntry" ADD CONSTRAINT "TalentPoolEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TalentPoolAccess" ADD CONSTRAINT "TalentPoolAccess_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TalentPoolEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
