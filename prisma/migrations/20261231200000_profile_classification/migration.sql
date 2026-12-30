-- Nhãn phân loại hồ sơ ứng viên bằng quy tắc (đặc tả F-401): cấp bậc, nhóm ứng viên. Không AI.
ALTER TABLE "CandidateProfile" ADD COLUMN "level" TEXT;
ALTER TABLE "CandidateProfile" ADD COLUMN "levelSelf" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CandidateProfile" ADD COLUMN "segment" TEXT;
ALTER TABLE "CandidateProfile" ADD COLUMN "classifiedAt" TIMESTAMP(3);
