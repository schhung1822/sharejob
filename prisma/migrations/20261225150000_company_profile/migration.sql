-- Đồng ý hiển thị công khai trang giới thiệu công ty
ALTER TYPE "ConsentType" ADD VALUE 'COMPANY_PAGE_PUBLIC';

CREATE TYPE "CompanyProfileStatus" AS ENUM ('DRAFT', 'PENDING', 'PUBLISHED', 'REJECTED');
CREATE TYPE "CompanyImageKind" AS ENUM ('LOGO', 'COVER', 'PHOTO');

-- Trang giới thiệu công ty: bản đang soạn (draft) và bản đã duyệt (live)
CREATE TABLE "CompanyProfile" (
    "employerId" TEXT NOT NULL,
    "status" "CompanyProfileStatus" NOT NULL DEFAULT 'DRAFT',
    "draft" JSONB NOT NULL,
    "live" JSONB,
    "liveAt" TIMESTAMP(3),
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyProfile_pkey" PRIMARY KEY ("employerId")
);
CREATE INDEX "CompanyProfile_status_submittedAt_idx" ON "CompanyProfile"("status", "submittedAt");
ALTER TABLE "CompanyProfile" ADD CONSTRAINT "CompanyProfile_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "Employer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CompanyImage" (
    "id" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "kind" "CompanyImageKind" NOT NULL,
    "data" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyImage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CompanyImage_employerId_idx" ON "CompanyImage"("employerId");
ALTER TABLE "CompanyImage" ADD CONSTRAINT "CompanyImage_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "CompanyProfile"("employerId") ON DELETE CASCADE ON UPDATE CASCADE;
