-- Bằng chứng cam kết của cộng tác viên trên từng lời mời (mã băm câu đã tích và phiên bản Điều khoản lúc đó)
ALTER TABLE "CandidateInvite" ADD COLUMN "pledgeHash" TEXT;
ALTER TABLE "CandidateInvite" ADD COLUMN "termsVersion" TEXT;

-- Mã băm có khoá của tài khoản ứng viên đã đi làm: giữ quy tắc 12 tháng không giới thiệu lại kể cả khi tin đã bị xoá
ALTER TABLE "Placement" ADD COLUMN "candidateRef" TEXT;
