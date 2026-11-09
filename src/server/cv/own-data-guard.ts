import "server-only";
import { normalizeVi } from "@/lib/crypto";
import { ActionError } from "@/lib/action";
import { getProfile } from "@/server/profile/repo";

/**
 * Chặn trường hợp ứng viên dán nhầm CV/hồ sơ của CHÍNH MÌNH vào ô JD.
 * redact() chỉ che liên hệ; họ tên, công ty, trường, câu mô tả kinh nghiệm sẽ lọt lên AI.
 * So khớp chạy LOCAL với hồ sơ của người dùng, trước khi lưu JD và gọi AI.
 */
export function ownDataHits(
  text: string,
  p: {
    fullName?: string;
    experience?: Array<{ company: string; bullets: string[] }>;
    education?: Array<{ schoolName: string }>;
    projects?: Array<{ name: string; bullets: string[] }>;
  },
): { name: boolean; orgs: number; sentences: number } {
  const hay = ` ${normalizeVi(text).replace(/\s+/g, " ")} `;
  const has = (needle: string) => {
    const n = normalizeVi(needle).replace(/\s+/g, " ").trim();
    return n.length > 0 && hay.includes(n.length < 12 ? ` ${n} ` : n);
  };
  const name = Boolean(p.fullName && p.fullName.trim().split(/\s+/).length >= 2 && has(p.fullName));
  const orgs = new Set(
    [
      ...(p.experience ?? []).map((e) => e.company),
      ...(p.education ?? []).map((e) => e.schoolName),
      ...(p.projects ?? []).map((x) => x.name),
    ].filter((x) => x && normalizeVi(x).length >= 5 && has(x)),
  ).size;
  const sentences = [
    ...(p.experience ?? []).flatMap((e) => e.bullets),
    ...(p.projects ?? []).flatMap((x) => x.bullets),
  ].filter((b) => normalizeVi(b).length >= 25 && has(b)).length;
  return { name, orgs, sentences };
}

export async function assertNotOwnProfile(userId: string, text: string) {
  const profile = await getProfile(userId);
  if (!profile) return;
  const h = ownDataHits(text, profile);
  if (h.name || h.sentences > 0 || h.orgs >= 3) {
    throw new ActionError(
      "Nội dung này có vẻ là CV hoặc hồ sơ của bạn (có họ tên, nơi làm việc hoặc mô tả kinh nghiệm của bạn), không phải JD. Để bảo vệ dữ liệu, hệ thống không gửi nội dung này tới AI. Bạn dán mô tả công việc của nhà tuyển dụng nhé.",
    );
  }
}
