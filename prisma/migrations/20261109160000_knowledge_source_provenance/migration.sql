-- AlterTable
ALTER TABLE "KnowledgeSource" ADD COLUMN     "rightsConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sourceKind" TEXT,
ADD COLUMN     "sourceUrl" TEXT;

