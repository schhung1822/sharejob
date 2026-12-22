import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { DRAFT_LINK_MIN_DOC_VERSION, DRAFT_MIN_DOC_VERSION } from "@/lib/job-draft";
import { db } from "@/lib/db";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

/** Chính sách bảo mật đang công bố đã nói về việc gửi ý chính của người đăng tin cho nhà cung cấp AI. */
export async function draftPolicyPublished(): Promise<boolean> {
  const privacy = await getPublishedDoc("PRIVACY");
  return Boolean(privacy && isDocVersionAtLeast(privacy.version, DRAFT_MIN_DOC_VERSION));
}

/** Chính sách bảo mật đang công bố đã nói về việc máy chủ đọc đường dẫn người đăng dán và gửi chữ của trang cho AI. */
export async function draftLinkPolicyPublished(): Promise<boolean> {
  const privacy = await getPublishedDoc("PRIVACY");
  return Boolean(privacy && isDocVersionAtLeast(privacy.version, DRAFT_LINK_MIN_DOC_VERSION));
}

/** Nút "AI viết nháp" chỉ hiện khi đang bật, chính sách đủ mới và có ít nhất một nhà cung cấp AI đang dùng được. */
export async function canDraftJobContent(): Promise<boolean> {
  const cfg = await getSetting("jobs");
  if (!cfg.aiDraftEnabled || !(await draftPolicyPublished())) return false;
  return (await db.aiProvider.count({ where: { enabled: true } })) > 0;
}

/** Ô "Dán link website hoặc tin cũ" chỉ hiện khi viết nháp mở, công tắc đọc link bật và Chính sách bảo mật đã nói về việc đó. */
export async function canDraftFromLink(): Promise<boolean> {
  if (!(await canDraftJobContent())) return false;
  const cfg = await getSetting("jobs");
  return cfg.aiDraftLinkEnabled && (await draftLinkPolicyPublished());
}
