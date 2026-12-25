"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { companyReviewNoteSchema, imageIdsOf, readCompanyContent, withoutImage } from "@/lib/company-page";
import { db } from "@/lib/db";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { notifyCompanyPage } from "./notify";

/**
 * Duyệt trang giới thiệu công ty (quyền jobs.moderate). `version` = lần lưu mà người duyệt đang xem: người đăng vừa sửa
 * thì thao tác không áp dụng, để không duyệt nhầm nội dung chưa đọc.
 */

const STALE = "Trang này vừa được người đăng thay đổi. Bạn tải lại để xem bản mới nhất.";
const base = z.object({ employerId: z.string().min(1).max(40), version: z.iso.datetime() });
const reviewSchema = z.discriminatedUnion("decision", [
  base.extend({ decision: z.literal("approve") }),
  /** Trả về để sửa; bản đã duyệt trước đó (nếu có) vẫn hiển thị */
  base.extend({ decision: z.literal("reject"), note: companyReviewNoteSchema }),
  /** Gỡ bản đang hiển thị */
  base.extend({ decision: z.literal("remove"), note: companyReviewNoteSchema }),
]);

const DONE = {
  approve: "Đã duyệt trang công ty.",
  reject: "Đã trả trang về cho người đăng sửa.",
  remove: "Đã gỡ trang công ty.",
} as const;

export async function reviewCompanyPageAction(input: z.input<typeof reviewSchema>) {
  let message = "";
  const result = await runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const v = reviewSchema.parse(input);
    const before = await db.companyProfile.findUnique({
      where: { employerId: v.employerId },
      select: {
        status: true,
        draft: true,
        liveAt: true,
        savedAt: true,
        employer: { select: { slug: true, verifiedAt: true, owner: { select: { status: true } } } },
      },
    });
    if (!before || before.savedAt.toISOString() !== v.version) throw new ActionError(STALE);
    if (before.employer.owner.status !== "ACTIVE")
      throw new ActionError("Tài khoản của người đăng không còn hoạt động nên không xử lý được trang này.");
    const now = new Date();
    const where = { employerId: v.employerId, savedAt: before.savedAt, status: before.status };
    const reviewed = { reviewedAt: now, reviewedById: admin.id };

    if (v.decision === "approve") {
      if (before.status !== "PENDING") throw new ActionError("Trang này không còn chờ duyệt.");
      if (!before.employer.verifiedAt)
        throw new ActionError("Doanh nghiệp chưa được xác minh. Bạn xác minh doanh nghiệp trước rồi duyệt trang.");
      const content = readCompanyContent(before.draft);
      if (!content) throw new ActionError("Nội dung trang bị lỗi nên chưa duyệt được. Bạn trả về cho người đăng sửa.");
      await db.$transaction(async (tx) => {
        const res = await tx.companyProfile.updateMany({
          where,
          data: { status: "PUBLISHED", live: content, liveAt: now, reviewNote: null, ...reviewed },
        });
        if (!res.count) throw new ActionError(STALE);
        // Ảnh của bản cũ không còn dùng thì xoá luôn
        await tx.companyImage.deleteMany({ where: { employerId: v.employerId, id: { notIn: imageIdsOf(content) } } });
      });
    } else {
      if (v.decision === "reject" && before.status !== "PENDING")
        throw new ActionError("Trang này không còn chờ duyệt.");
      if (v.decision === "remove" && !before.liveAt) throw new ActionError("Trang này đang không hiển thị.");
      const res = await db.companyProfile.updateMany({
        where,
        data: {
          status: "REJECTED",
          reviewNote: v.note,
          ...reviewed,
          ...(v.decision === "remove" ? { live: Prisma.DbNull, liveAt: null } : {}),
        },
      });
      if (!res.count) throw new ActionError(STALE);
    }
    // Nhật ký không ghi lời nhắn hay nội dung trang
    await audit({
      actorId: admin.id,
      action: `companypage.${v.decision}`,
      targetType: "employer",
      targetId: v.employerId,
    });
    await notifyCompanyPage(
      v.employerId,
      v.decision === "approve"
        ? { kind: "approved" }
        : { kind: v.decision === "remove" ? "removed" : "rejected", note: v.note },
    );
    revalidatePath("/admin/trang-cong-ty");
    revalidatePath(`/admin/trang-cong-ty/${v.employerId}`);
    revalidatePath("/app/doanh-nghiep/trang-cong-ty");
    revalidatePath(`/app/doanh-nghiep/trang-cong-ty/${v.employerId}`);
    revalidatePath(`/cong-ty/${before.employer.slug}`);
    message = DONE[v.decision];
  });
  return result.ok ? { ...result, message } : result;
}

const removeImageSchema = z.object({
  employerId: z.string().min(1).max(40),
  imageId: z.string().regex(/^[a-z0-9]{10,40}$/),
});

/**
 * Xoá hẳn một ảnh khỏi cả bản đang hiển thị lẫn bản đang soạn (người trong ảnh yêu cầu gỡ, ảnh vi phạm). Phần còn lại của
 * trang giữ nguyên. Không đổi `savedAt` để không kéo dài thời hạn lưu của người đăng.
 */
export async function removeCompanyImageAction(input: z.input<typeof removeImageSchema>) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const { employerId, imageId } = removeImageSchema.parse(input);
    const slug = await db.$transaction(async (tx) => {
      const p = await tx.companyProfile.findUnique({
        where: { employerId },
        select: { draft: true, live: true, employer: { select: { slug: true } } },
      });
      const gone = await tx.companyImage.deleteMany({ where: { id: imageId, employerId } });
      if (!p || !gone.count) throw new ActionError("Ảnh này không còn trên hệ thống.");
      const draft = readCompanyContent(p.draft);
      const live = readCompanyContent(p.live);
      await tx.companyProfile.update({
        where: { employerId },
        data: {
          ...(draft ? { draft: withoutImage(draft, imageId) } : {}),
          ...(live ? { live: withoutImage(live, imageId) } : {}),
        },
      });
      return p.employer.slug;
    });
    await audit({
      actorId: admin.id,
      action: "companypage.image_remove",
      targetType: "employer",
      targetId: employerId,
    });
    await notifyCompanyPage(employerId, {
      kind: "image",
      note: "Ảnh này có người yêu cầu gỡ hoặc không phù hợp để hiển thị. Phần còn lại của trang giữ nguyên.",
    });
    revalidatePath(`/admin/trang-cong-ty/${employerId}`);
    revalidatePath(`/app/doanh-nghiep/trang-cong-ty/${employerId}`);
    revalidatePath(`/cong-ty/${slug}`);
  }, "Đã xoá ảnh.");
}
