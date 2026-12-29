import "server-only";
import { cache } from "react";
import type { AdminRole } from "@prisma/client";
import { db } from "@/lib/db";
import { WORK_QUEUES, type WorkQueue, type WorkQueueId } from "@/lib/work-queue";
import { can } from "@/server/auth/rbac";
import { pendingReviewCount } from "@/server/collaborator/headhunt-admin-data";
import { countPendingWithdrawals } from "@/server/collaborator/payout-admin-data";
import { OPEN_DSR } from "@/server/privacy/dsr";
import { countPendingRequests } from "@/server/recruiting/requests";

/** Cách đếm từng hàng chờ: cùng điều kiện với danh sách ở trang đích để con số khớp với thứ người xem thấy. */
const COUNTERS: Record<WorkQueueId, () => Promise<number>> = {
  dsr: () => db.dataSubjectRequest.count({ where: { status: { in: OPEN_DSR } } }),
  jobs: () => db.jobPosting.count({ where: { status: "PENDING" } }),
  employers: () => db.employer.count({ where: { verifyStatus: "PENDING", owner: { status: "ACTIVE" } } }),
  companyPages: () =>
    db.companyProfile.count({ where: { status: "PENDING", employer: { owner: { status: "ACTIVE" } } } }),
  orders: () => db.serviceOrder.count({ where: { status: "NEW" } }),
  serviceRequests: countPendingRequests,
  headhunt: pendingReviewCount,
  collaborators: () => db.collaborator.count({ where: { status: "PENDING", user: { status: "ACTIVE" } } }),
  placements: () =>
    db.referral.count({ where: { revokedAt: null, placement: null, application: { status: "HIRED" } } }),
  withdrawals: countPendingWithdrawals,
  catalog: async () => {
    const counts = await Promise.all([
      db.fieldCategory.count({ where: { status: "PENDING" } }),
      db.school.count({ where: { status: "PENDING" } }),
      db.skillCatalog.count({ where: { status: "PENDING" } }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  },
  knowledge: () => db.knowledgeDraft.count({ where: { status: "PENDING" } }),
  feedback: () => db.contentFeedback.count({ where: { status: "open" } }),
};

/**
 * Các hàng chờ mà vai trò này được xử lý, kèm số việc. Gọi sau khi đã kiểm tra phiên quản trị.
 * Khung trang và Tổng quan cùng gọi trong một lượt dựng nên được nhớ lại, không đếm hai lần.
 */
export const loadWorkQueues = cache(async (role: AdminRole): Promise<WorkQueue[]> => {
  const visible = WORK_QUEUES.filter((q) => can(role, q.permission));
  const counts = await Promise.all(visible.map((q) => COUNTERS[q.id]()));
  return visible.map((q, i) => ({ ...q, count: counts[i] ?? 0 }));
});
