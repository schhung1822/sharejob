-- Ví và rút tiền của cộng tác viên: tài khoản nhận hoa hồng (mã hoá, có đồng ý riêng) và yêu cầu rút.

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'PAID', 'REJECTED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'COLLABORATOR_PAYEE';

-- AlterTable
ALTER TABLE "PlacementMilestone" ADD COLUMN "withdrawalId" TEXT;

-- CreateTable
CREATE TABLE "CollaboratorPayee" (
    "userId" TEXT NOT NULL,
    "accountEnc" TEXT NOT NULL,
    "consentHash" TEXT NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CollaboratorPayee_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Withdrawal" (
    "id" TEXT NOT NULL,
    "collaboratorId" TEXT,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "grossVnd" INTEGER NOT NULL,
    "taxVnd" INTEGER NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "payeeHint" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "bankRef" TEXT,
    "rejectReason" TEXT,

    CONSTRAINT "Withdrawal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlacementMilestone_withdrawalId_idx" ON "PlacementMilestone"("withdrawalId");

-- CreateIndex
CREATE INDEX "Withdrawal_status_requestedAt_idx" ON "Withdrawal"("status", "requestedAt");

-- CreateIndex
CREATE INDEX "Withdrawal_collaboratorId_requestedAt_idx" ON "Withdrawal"("collaboratorId", "requestedAt");

-- Mỗi cộng tác viên chỉ có một yêu cầu đang chờ: chặn ở cấp cơ sở dữ liệu để hai lần bấm song song không tạo hai yêu cầu
CREATE UNIQUE INDEX "Withdrawal_one_pending_per_collaborator" ON "Withdrawal"("collaboratorId") WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "PlacementMilestone" ADD CONSTRAINT "PlacementMilestone_withdrawalId_fkey" FOREIGN KEY ("withdrawalId") REFERENCES "Withdrawal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollaboratorPayee" ADD CONSTRAINT "CollaboratorPayee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
