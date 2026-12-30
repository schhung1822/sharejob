-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'COLLABORATOR_JOB_ALERT';

-- CreateTable
CREATE TABLE "CollaboratorJobAlert" (
    "collaboratorId" TEXT NOT NULL,
    "fieldSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "provinceSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "minCommission" INTEGER NOT NULL DEFAULT 0,
    "minSalary" INTEGER NOT NULL DEFAULT 0,
    "headhunt" BOOLEAN NOT NULL DEFAULT true,
    "affiliate" BOOLEAN NOT NULL DEFAULT true,
    "email" BOOLEAN NOT NULL DEFAULT false,
    "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CollaboratorJobAlert_pkey" PRIMARY KEY ("collaboratorId")
);

-- CreateIndex
CREATE INDEX "CollaboratorJobAlert_email_notifiedAt_idx" ON "CollaboratorJobAlert"("email", "notifiedAt");

-- AddForeignKey
ALTER TABLE "CollaboratorJobAlert" ADD CONSTRAINT "CollaboratorJobAlert_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
