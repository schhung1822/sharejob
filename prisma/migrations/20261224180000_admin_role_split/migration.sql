-- Tách nhóm quản trị theo công việc: thêm Tuyển dụng, Kế toán, Nội dung (vai trò cũ giữ nguyên)
ALTER TYPE "AdminRole" ADD VALUE IF NOT EXISTS 'RECRUITER';
ALTER TYPE "AdminRole" ADD VALUE IF NOT EXISTS 'FINANCE';
ALTER TYPE "AdminRole" ADD VALUE IF NOT EXISTS 'CONTENT';
