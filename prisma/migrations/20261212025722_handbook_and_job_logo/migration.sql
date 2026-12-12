-- CreateEnum
CREATE TYPE "HandbookStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- AlterTable
ALTER TABLE "JobPosting" ADD COLUMN     "logoAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "JobPostingLogo" (
    "postingId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobPostingLogo_pkey" PRIMARY KEY ("postingId")
);

-- CreateTable
CREATE TABLE "HandbookCategory" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HandbookCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HandbookArticle" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "tags" TEXT[],
    "body" TEXT NOT NULL,
    "coverIcon" TEXT NOT NULL DEFAULT 'cv',
    "coverTone" INTEGER NOT NULL DEFAULT 0,
    "coverImage" TEXT,
    "aiAssisted" BOOLEAN NOT NULL DEFAULT false,
    "status" "HandbookStatus" NOT NULL DEFAULT 'DRAFT',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HandbookArticle_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HandbookCategory_slug_key" ON "HandbookCategory"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "HandbookArticle_slug_key" ON "HandbookArticle"("slug");

-- CreateIndex
CREATE INDEX "HandbookArticle_status_sortOrder_idx" ON "HandbookArticle"("status", "sortOrder");

-- AddForeignKey
ALTER TABLE "JobPostingLogo" ADD CONSTRAINT "JobPostingLogo_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandbookArticle" ADD CONSTRAINT "HandbookArticle_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "HandbookCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
