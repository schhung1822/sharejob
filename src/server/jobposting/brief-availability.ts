import "server-only";
import { db } from "@/lib/db";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { BRIEF_MIN_DOC_VERSIONS } from "@/lib/job-brief";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

/** Nút "AI viết nháp" ghi chú tuyển: phần AI viết nháp đang bật, ba văn bản nói về việc này đã công bố và có nhà cung cấp AI dùng được. */
export async function canDraftBrief(): Promise<boolean> {
  if (!(await getSetting("jobs")).aiDraftEnabled) return false;
  for (const [type, min] of BRIEF_MIN_DOC_VERSIONS) {
    const doc = await getPublishedDoc(type);
    if (!doc || !isDocVersionAtLeast(doc.version, min)) return false;
  }
  return (await db.aiProvider.count({ where: { enabled: true } })) > 0;
}
