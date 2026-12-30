-- Phân loại hồ sơ (F-401): ứng viên tự chọn nhóm ứng viên, hoặc chọn không phân loại hồ sơ của mình.
ALTER TABLE "CandidateProfile" ADD COLUMN "segmentSelf" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CandidateProfile" ADD COLUMN "classifyOff" BOOLEAN NOT NULL DEFAULT false;
