import "server-only";
import type { Prisma } from "@prisma/client";
import { subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import { jobRetentionCutoff } from "@/server/jobposting/retention";

/** Ảnh vừa tải có thể thuộc form đang mở dở, nên chỉ dọn ảnh đã quá một ngày. */
const KEEP_MS = 24 * 3_600_000;

/** Xoá ảnh không nằm trong bản nháp lẫn bản đang hiển thị của công ty. Trả về số ảnh đã xoá. */
export async function purgeUnusedCompanyImages(now: Date): Promise<number> {
  return db.$executeRaw`
    DELETE FROM "CompanyImage" i
    USING "CompanyProfile" p
    WHERE p."employerId" = i."employerId"
      AND i."createdAt" < ${new Date(now.getTime() - KEEP_MS)}
      AND position(i."id" IN p."draft"::text) = 0
      AND position(i."id" IN coalesce(p."live"::text, '')) = 0`;
}

/**
 * Trang KHÔNG hiển thị của doanh nghiệp không còn tin nào và người đăng không lưu lại từ trước `cutoff`. Trang đã duyệt mà
 * doanh nghiệp mất xác minh cũng là không hiển thị (xem `LIVE_PROFILE`), dù `liveAt` còn giá trị.
 */
export function hiddenPageWhere(cutoff: Date): Prisma.CompanyProfileWhereInput {
  return {
    savedAt: { lt: cutoff },
    employer: { postings: { none: {} } },
    OR: [{ liveAt: null }, { employer: { verifiedAt: null } }],
  };
}

/** Xoá trang quá hạn (chữ và ảnh). Trang từng gửi duyệt thì ghi bản rút đồng ý kênh "system". Trả về số trang đã xoá. */
export async function purgeHiddenCompanyPages(now: Date, retentionDays: number): Promise<number> {
  const cutoff = jobRetentionCutoff(now, retentionDays);
  if (!cutoff) return 0;
  const where = hiddenPageWhere(cutoff);
  const rows = await db.companyProfile.findMany({
    where,
    select: { employerId: true, submittedAt: true, employer: { select: { ownerId: true } } },
    take: 500,
  });
  let deleted = 0;
  for (const r of rows)
    await db.$transaction(async (tx) => {
      // Lặp lại điều kiện: người đăng có thể vừa lưu
      const res = await tx.companyProfile.deleteMany({ where: { ...where, employerId: r.employerId } });
      if (!res.count) return;
      deleted++;
      if (r.submittedAt)
        await tx.consentRecord.create({
          data: {
            userId: r.employer.ownerId,
            subjectRef: subjectRef(r.employer.ownerId),
            type: "COMPANY_PAGE_PUBLIC",
            granted: false,
            channel: "system",
            refId: r.employerId,
          },
        });
    });
  return deleted;
}
