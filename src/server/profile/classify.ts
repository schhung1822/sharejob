import "server-only";
import { classifyProfile } from "@/lib/cv-classify";
import { CV_IMPORT_MIN_TERMS_VERSION } from "@/lib/cv-import";
import { decryptJson } from "@/lib/crypto";
import { db } from "@/lib/db";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { loadCvImportGate } from "@/server/cv/import-gate";
import type { ProfileData } from "./schema";

/**
 * Ghi nhãn phân loại (cấp bậc, nhóm ứng viên) cho hồ sơ đầy đủ chưa có nhãn - hồ sơ lưu từ trước khi có việc phân loại.
 * Cùng quy tắc với lúc ứng viên lưu hồ sơ (src/lib/cv-classify.ts), không AI, không ghi log nội dung hồ sơ. Chỉ chạy khi
 * việc phân loại đang mở (công tắc + văn bản đã công bố) và CHỈ cho người đã đồng ý một bản Điều khoản có nêu việc phân
 * loại (mục 1.7): căn cứ xử lý là thoả thuận đó, người chưa đồng ý bản mới thì chờ tới khi họ đồng ý. Bỏ qua tài khoản
 * không hoạt động hoặc không còn vai trò ứng viên. Ghi bằng SQL thô để KHÔNG đổi `updatedAt` của hồ sơ: mốc đó là "ứng
 * viên cập nhật lần cuối", không phải lúc hệ thống ghi nhãn.
 */
export async function classifyPendingProfiles(limit = 200): Promise<number> {
  const gate = await loadCvImportGate();
  if (!gate.classify) return 0;
  const terms = await db.legalDocument.findMany({ where: { type: "TERMS" }, select: { version: true } });
  const versions = terms.map((t) => t.version).filter((v) => isDocVersionAtLeast(v, CV_IMPORT_MIN_TERMS_VERSION));
  if (!versions.length) return 0;
  const rows = await db.candidateProfile.findMany({
    where: {
      isComplete: true,
      classifiedAt: null,
      classifyOff: false,
      user: {
        status: "ACTIVE",
        roles: { some: { role: "CANDIDATE" } },
        consents: { some: { type: "TERMS", granted: true, documentVersion: { in: versions } } },
      },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true, dataEnc: true, yearsExperience: true },
  });
  let done = 0;
  for (const row of rows) {
    let data: Partial<ProfileData> | null;
    try {
      data = decryptJson<Partial<ProfileData>>(row.dataEnc);
    } catch {
      // Một dòng không giải mã được không được chặn các dòng sau (và không đưa nội dung lỗi vào log)
      continue;
    }
    const k = classifyProfile(
      { targetTitle: data?.targetTitle ?? "", experience: data?.experience ?? [] },
      row.yearsExperience,
      gate.rules,
    );
    done += await db.$executeRaw`
      UPDATE "CandidateProfile"
      SET "level" = ${k.level}, "levelSelf" = false, "segment" = ${k.segment}, "segmentSelf" = false, "classifiedAt" = NOW()
      WHERE "id" = ${row.id} AND "classifiedAt" IS NULL AND "classifyOff" = false`;
  }
  return done;
}
