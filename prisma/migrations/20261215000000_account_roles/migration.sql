-- CreateEnum
CREATE TYPE "AccountRole" AS ENUM ('CANDIDATE', 'EMPLOYER', 'COLLABORATOR');

-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'AGE_18';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activeRole" "AccountRole";

-- CreateTable
CREATE TABLE "UserRole" (
    "userId" TEXT NOT NULL,
    "role" "AccountRole" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("userId","role")
);

-- CreateIndex
CREATE INDEX "UserRole_role_idx" ON "UserRole"("role");

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tài khoản đã có: giữ là ứng viên; ai đã đăng tin thì thêm vai trò doanh nghiệp
INSERT INTO "UserRole" ("userId", "role")
SELECT "id", 'CANDIDATE'::"AccountRole" FROM "User" WHERE "status" <> 'DELETED';

INSERT INTO "UserRole" ("userId", "role")
SELECT DISTINCT e."ownerId", 'EMPLOYER'::"AccountRole"
FROM "Employer" e
JOIN "User" u ON u."id" = e."ownerId"
WHERE u."status" <> 'DELETED';

UPDATE "User" SET "activeRole" = 'CANDIDATE'::"AccountRole" WHERE "status" <> 'DELETED';
