import "server-only";
import { PLAN_IDS, dueDate, suggestedFeeMillion } from "@/lib/collaborator";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { buildFeeSchedule, type PlanId, type SchedulePlan } from "@/lib/fee-schedule";
import { formatDate } from "@/lib/format";
import { readSchedule, suggestPlan, type RequestStatus } from "@/lib/recruiting";
import { getSetting } from "@/server/settings";

/**
 * Đọc dữ liệu tuyển hộ. Mọi hàm nhận `ownerId` chỉ trả tin của chính người đó; hàm cho quản trị viên được gọi sau khi
 * trang đã kiểm tra quyền `referrals.view`.
 */

export type PlanOption = { plan: SchedulePlan; feeVnd: number };

/** Các nhóm phí và mức phí tạm tính theo mức lương của tin. */
export async function planOptions(salary: { min: number | null; max: number | null }): Promise<PlanOption[]> {
  const partner = await getSetting("partner");
  return buildFeeSchedule(partner)
    .filter((p) => (PLAN_IDS as readonly string[]).includes(p.id))
    .map((plan) => ({ plan, feeVnd: Math.round(suggestedFeeMillion(plan.id, salary, partner) * 1_000_000) }));
}

export type PlacementRow = {
  id: string;
  candidate: string;
  startDate: string;
  leftAt: string | null;
  milestones: Array<{ id: string; label: string; amountVnd: number; status: string }>;
};

/** Tin của người đăng kèm tình trạng tuyển hộ; tin của người khác → null. */
export async function loadServiceView(ownerId: string, postingId: string, now: Date = new Date()) {
  const posting = await db.jobPosting.findFirst({
    where: { id: postingId, employer: { ownerId } },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      deadline: true,
      acceptApplications: true,
      level: true,
      salaryMin: true,
      salaryMax: true,
      employer: { select: { name: true, verifiedAt: true } },
      referralJob: { select: { plan: true, schedule: true, feeVnd: true, openedAt: true, closedAt: true } },
      referralRequest: {
        select: {
          status: true,
          plan: true,
          schedule: true,
          agreedFeeVnd: true,
          quotedFeeVnd: true,
          note: true,
          requestedAt: true,
        },
      },
    },
  });
  if (!posting) return null;
  const options = await planOptions({ min: posting.salaryMin, max: posting.salaryMax });
  const planName = (id: string) => options.find((o) => o.plan.id === id)?.plan.name ?? id;

  // Phí phát sinh: chỉ người do cộng tác viên giới thiệu đã được sharejob.vn chốt đi làm trên tin này
  const placements = await db.placement.findMany({
    where: { referral: { application: { postingId } } },
    orderBy: { startDate: "desc" },
    take: 200,
    select: {
      id: true,
      startDate: true,
      leftAt: true,
      milestones: { orderBy: { seq: "asc" } },
      referral: {
        select: {
          application: { select: { applicantNameEnc: true, status: true, applicant: { select: { status: true } } } },
        },
      },
    },
  });
  const rows: PlacementRow[] = placements.map((p) => ({
    id: p.id,
    candidate:
      (posting.employer.verifiedAt &&
      p.referral?.application.status !== "WITHDRAWN" &&
      p.referral?.application.applicant.status === "ACTIVE"
        ? decryptOptional(p.referral.application.applicantNameEnc)
        : null) ?? "Ứng viên đã nhận việc",
    startDate: formatDate(p.startDate),
    leftAt: p.leftAt ? formatDate(p.leftAt) : null,
    milestones: p.milestones
      .filter((m) => m.collectVnd > 0)
      .map((m) => {
        // Phần chi hoa hồng không hiển thị cho doanh nghiệp
        const dueAt = dueDate(p.startDate, m.day);
        return {
          id: m.id,
          label: m.label,
          amountVnd: m.collectVnd,
          status: m.collectedAt
            ? `Đã trả ${formatDate(m.collectedAt)}`
            : m.cancelledAt
              ? "Không phải trả"
              : dueAt > now
                ? `Đến hạn ${formatDate(dueAt)}`
                : `Cần trả (từ ${formatDate(dueAt)})`,
        };
      }),
  }));

  const open = posting.referralJob && !posting.referralJob.closedAt ? posting.referralJob : null;
  const request = posting.referralRequest;
  return {
    posting: {
      id: posting.id,
      slug: posting.slug,
      title: posting.title,
      company: posting.employer.name,
      verified: posting.employer.verifiedAt !== null,
      eligible:
        posting.status === "PUBLISHED" &&
        posting.acceptApplications &&
        posting.employer.verifiedAt !== null &&
        (posting.deadline === null || posting.deadline > now),
    },
    options,
    suggested: suggestPlan(posting.level) as PlanId,
    open: open
      ? {
          planName: planName(open.plan),
          schedule: readSchedule(open.schedule) ?? options.find((o) => o.plan.id === open.plan)?.plan ?? null,
          feeVnd: open.feeVnd,
          openedAt: formatDate(open.openedAt),
        }
      : null,
    request: request
      ? {
          status: request.status as RequestStatus,
          plan: request.plan as PlanId,
          planName: planName(request.plan),
          schedule: readSchedule(request.schedule),
          agreedFeeVnd: request.agreedFeeVnd,
          quotedFeeVnd: request.quotedFeeVnd,
          note: request.note,
          requestedAt: formatDate(request.requestedAt),
        }
      : null,
    placements: rows,
  };
}
export type ServiceView = NonNullable<Awaited<ReturnType<typeof loadServiceView>>>;

export type ServiceState = "open" | "pending" | "confirm" | "none";

/** Tình trạng tuyển hộ của từng tin (nhãn ở danh sách tin của doanh nghiệp). */
export async function serviceStatesByPosting(ownerId: string): Promise<Map<string, ServiceState>> {
  const rows = await db.jobPosting.findMany({
    where: {
      employer: { ownerId },
      OR: [
        { referralJob: { closedAt: null } },
        { referralRequest: { status: { in: ["PENDING", "CONFIRM"] } } },
      ],
    },
    select: {
      id: true,
      referralJob: { select: { closedAt: true } },
      referralRequest: { select: { status: true } },
    },
    take: 200,
  });
  return new Map(
    rows.map((r) => [
      r.id,
      r.referralJob && !r.referralJob.closedAt
        ? "open"
        : r.referralRequest?.status === "CONFIRM"
          ? "confirm"
          : "pending",
    ]),
  );
}

export const countPendingRequests = () => db.referralRequest.count({ where: { status: "PENDING" } });

export async function adminServiceRequests() {
  const rows = await db.referralRequest.findMany({
    where: { status: { in: ["PENDING", "CONFIRM"] }, posting: { employer: { owner: { status: "ACTIVE" } } } },
    orderBy: [{ status: "asc" }, { requestedAt: "asc" }],
    take: 200,
    select: {
      postingId: true,
      status: true,
      plan: true,
      agreedFeeVnd: true,
      quotedFeeVnd: true,
      requestedAt: true,
      posting: {
        select: {
          slug: true,
          title: true,
          status: true,
          deadline: true,
          acceptApplications: true,
          salaryMin: true,
          salaryMax: true,
          employer: { select: { name: true, verifiedAt: true } },
        },
      },
    },
  });
  const now = new Date();
  const partner = await getSetting("partner");
  const names = new Map(buildFeeSchedule(partner).map((p) => [p.id as string, p.name]));
  return rows.map((r) => ({
    postingId: r.postingId,
    status: r.status as RequestStatus,
    planName: names.get(r.plan) ?? r.plan,
    /** Mức điền sẵn vào ô duyệt: mức doanh nghiệp đã đồng ý, không có thì số gợi ý theo lương */
    feeMillion:
      (r.quotedFeeVnd ?? r.agreedFeeVnd) / 1_000_000 ||
      ((PLAN_IDS as readonly string[]).includes(r.plan)
        ? suggestedFeeMillion(r.plan as (typeof PLAN_IDS)[number], { min: r.posting.salaryMin, max: r.posting.salaryMax }, partner)
        : 0),
    agreedFeeVnd: r.agreedFeeVnd,
    quotedFeeVnd: r.quotedFeeVnd,
    requestedAt: formatDate(r.requestedAt),
    slug: r.posting.slug,
    title: r.posting.title,
    company: r.posting.employer.name,
    // Cùng điều kiện với action duyệt, để không hiện nút bấm vào chắc chắn báo lỗi
    ready:
      r.posting.status === "PUBLISHED" &&
      r.posting.acceptApplications &&
      r.posting.employer.verifiedAt !== null &&
      (r.posting.deadline === null || r.posting.deadline > now),
  }));
}
