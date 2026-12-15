-- Migration trước gán nhãn ứng viên cho mọi tài khoản. Người chỉ có tin tuyển dụng (chưa có hồ sơ, CV hay hồ sơ ứng tuyển)
-- không phải ứng viên: bỏ nhãn đó và cho vào thẳng khu doanh nghiệp.
DELETE FROM "UserRole" r
WHERE r."role" = 'CANDIDATE'
  AND EXISTS (SELECT 1 FROM "UserRole" e WHERE e."userId" = r."userId" AND e."role" = 'EMPLOYER')
  AND NOT EXISTS (SELECT 1 FROM "CandidateProfile" p WHERE p."userId" = r."userId")
  AND NOT EXISTS (SELECT 1 FROM "CvDocument" c WHERE c."userId" = r."userId")
  AND NOT EXISTS (SELECT 1 FROM "JobApplication" a WHERE a."applicantId" = r."userId");

UPDATE "User" u
SET "activeRole" = 'EMPLOYER'::"AccountRole"
WHERE u."activeRole" = 'CANDIDATE'::"AccountRole"
  AND EXISTS (SELECT 1 FROM "UserRole" e WHERE e."userId" = u."id" AND e."role" = 'EMPLOYER')
  AND NOT EXISTS (SELECT 1 FROM "UserRole" c WHERE c."userId" = u."id" AND c."role" = 'CANDIDATE');
