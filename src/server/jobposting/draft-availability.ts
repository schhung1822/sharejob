import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { DRAFT_MIN_DOC_VERSION } from "@/lib/job-draft";
import { db } from "@/lib/db";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

/** Chính sách bảo mật đang công bố đã nói về việc gửi ý chính của người đăng tin cho nhà cung cấp AI. */
export async function draftPolicyPublished(): Promise<boolean> {
  const privacy = await getPublishedDoc("PRIVACY");
  return Boolean(privacy && isDocVersionAtLeast(privacy.version, DRAFT_MIN_DOC_VERSION));
}

/** Nút "AI viết nháp" chỉ hiện khi đang bật, chính sách đủ mới và có ít nhất một nhà cung cấp AI đang dùng được. */
export async function canDraftJobContent(): Promise<boolean> {
  const cfg = await getSetting("jobs");
  if (!cfg.aiDraftEnabled || !(await draftPolicyPublished())) return false;
  return (await db.aiProvider.count({ where: { enabled: true } })) > 0;
}
