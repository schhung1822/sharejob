-- CreateEnum
CREATE TYPE "JobPostingStatus" AS ENUM ('PENDING', 'PUBLISHED', 'REJECTED', 'CLOSED');

-- CreateTable
CREATE TABLE "Employer" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Employer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobPosting" (
    "id" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "JobPostingStatus" NOT NULL DEFAULT 'PENDING',
    "title" TEXT NOT NULL,
    "companyWebsite" TEXT NOT NULL,
    "headcount" INTEGER NOT NULL DEFAULT 1,
    "salaryMin" DOUBLE PRECISION,
    "salaryMax" DOUBLE PRECISION,
    "fieldSlug" TEXT NOT NULL,
    "provinceSlugs" TEXT[],
    "address" TEXT NOT NULL DEFAULT '',
    "level" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "experienceYears" INTEGER NOT NULL DEFAULT 0,
    "requirements" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "benefits" TEXT NOT NULL DEFAULT '',
    "workingTime" TEXT NOT NULL DEFAULT '',
    "skills" TEXT[],
    "sourceUrl" TEXT NOT NULL DEFAULT '',
    "applyEmailEnc" TEXT,
    "applyUrl" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "confirmedAt" TIMESTAMP(3) NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "publishedAt" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobPosting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Employer_slug_key" ON "Employer"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Employer_ownerId_name_key" ON "Employer"("ownerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "JobPosting_slug_key" ON "JobPosting"("slug");

-- CreateIndex
CREATE INDEX "JobPosting_status_deadline_idx" ON "JobPosting"("status", "deadline");

-- CreateIndex
CREATE INDEX "JobPosting_employerId_idx" ON "JobPosting"("employerId");

-- AddForeignKey
ALTER TABLE "Employer" ADD CONSTRAINT "Employer_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "Employer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

