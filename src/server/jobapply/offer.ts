import "server-only";
import { canApply } from "@/lib/job-application";
import { loadApplicationDocs } from "./docs";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { getApplyTarget, getOwnApplicationFor } from "./repo";

export type ApplyOffer = { slug: string; title: string; company: string; state: "open" | "applied" };

/**
 * Với một CV tạo từ tin tuyển dụng: người này còn nộp được cho tin đó không, hay đã nộp rồi? Dùng đúng luật của trang
 * nộp hồ sơ (`canApply` + cổng phiên bản văn bản). Tin không còn nhận hồ sơ → null (không hiện gì).
 */
export async function loadApplyOffer(userId: string, slug: string): Promise<ApplyOffer | null> {
  const target = await getApplyTarget(slug);
  if (!target) return null;
  const base = { slug, title: target.title, company: target.companyName };
  const existing = await getOwnApplicationFor(userId, target.id);
  if (existing && existing.status !== "WITHDRAWN") return { ...base, state: "applied" };
  const check = canApply({
    posting: target,
    employerVerified: target.employerVerified,
    ownerStatus: target.ownerStatus,
    ownerId: target.ownerId,
    applicantId: userId,
  });
  if (!check.ok || !(await loadApplicationDocs()).ok) return null;
  if (target.managed && !(await loadRecruitingGate()).onBehalfOpen) return null;
  return { ...base, state: "open" };
}
