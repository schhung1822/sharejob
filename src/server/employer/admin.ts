"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { EMPLOYER_METHODS, employerNoteSchema } from "@/lib/employer-verify";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { notifyEmployerOwner } from "./notify";

/**
 * Xử lý hồ sơ xác minh doanh nghiệp (quyền jobs.moderate). Quản trị viên đối chiếu thủ công rồi chọn một trong ba:
 * xác minh (kèm cách đã dùng để chắc người đăng là người của doanh nghiệp), yêu cầu bổ sung, hoặc từ chối - hai
 * lựa chọn sau bắt buộc ghi lời nhắn và đều thu hồi xác minh nếu doanh nghiệp đang được xác minh.
 *
 * `version` = thời điểm cập nhật của hồ sơ mà người duyệt đang nhìn: người đăng vừa sửa (kể cả đổi mã số thuế hay tên pháp
 * lý) thì thao tác không áp dụng, tránh xác minh nhầm thông tin chưa đối chiếu.
 */

const STALE = "Hồ sơ này vừa được thay đổi. Bạn tải lại trang để xem bản mới nhất.";

const base = z.object({ employerId: z.string().min(1).max(40), version: z.iso.datetime() });
const reviewSchema = z.discriminatedUnion("decision", [
  base.extend({
    decision: z.literal("verify"),
    method: z.enum(EMPLOYER_METHODS, "Chọn cách bạn đã xác nhận người đăng."),
  }),
  base.extend({ decision: z.literal("needs_info"), note: employerNoteSchema }),
  base.extend({ decision: z.literal("reject"), note: employerNoteSchema }),
]);

export type ReviewInput = z.input<typeof reviewSchema>;

function refresh(employerId: string) {
  revalidatePath("/admin/doanh-nghiep");
  revalidatePath("/admin/tin-tuyen-dung");
  revalidatePath("/app/doanh-nghiep");
  revalidatePath("/app/doanh-nghiep/xac-minh");
  revalidatePath(`/app/doanh-nghiep/xac-minh/${employerId}`);
}

export async function reviewEmployerAction(input: ReviewInput) {
  let message = "";
  const result = await runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const v = reviewSchema.parse(input);
    const before = await db.employer.findUnique({
      where: { id: v.employerId },
      select: {
        taxCode: true,
        legalName: true,
        verifyStatus: true,
        updatedAt: true,
        owner: { select: { status: true } },
      },
    });
    if (!before || before.updatedAt.toISOString() !== v.version) throw new ActionError(STALE);
    // Tài khoản đã yêu cầu xoá thì dữ liệu chỉ còn chờ job xoá cứng: không xác minh, không gửi lời nhắn nữa
    if (before.owner.status !== "ACTIVE")
      throw new ActionError(
        "Tài khoản của người đăng đã yêu cầu xoá hoặc không còn hoạt động nên chưa xử lý được hồ sơ này.",
      );
    if (before.verifyStatus === "DRAFT")
      throw new ActionError("Người đăng chưa gửi hồ sơ xác minh nên chưa xử lý được.");
    const now = new Date();
    const where = { id: v.employerId, updatedAt: new Date(v.version) };

    if (v.decision === "verify") {
      if (before.verifyStatus === "VERIFIED") throw new ActionError("Doanh nghiệp này đã được xác minh rồi.");
      // Xác minh luôn gắn với đúng mã số thuế và tên pháp lý đã đối chiếu: thiếu một trong hai thì chưa xác minh được
      if (!before.taxCode || !before.legalName)
        throw new ActionError(
          "Hồ sơ chưa có đủ mã số thuế và tên pháp lý nên chưa xác minh được. Bạn chọn Yêu cầu bổ sung.",
        );
      const res = await db.employer.updateMany({
        where,
        data: {
          verifyStatus: "VERIFIED",
          verifiedAt: now,
          verifiedById: admin.id,
          verifyMethod: v.method,
          verifyNote: null,
          reviewedAt: now,
        },
      });
      if (!res.count) throw new ActionError(STALE);
      // Nhật ký kiểm toán (giữ sau khi xoá tài khoản) chỉ ghi mã hồ sơ và cách xác nhận: không mã số thuế, không tên pháp
      // lý, không cả mã băm của chúng (mã số thuế có cấu trúc, tên tra được công khai nên băm trần dò ngược được). Thông
      // tin đã đối chiếu nằm ngay ở hồ sơ, và đổi chúng là mất xác minh nên không cần bản băm riêng.
      await audit({
        actorId: admin.id,
        action: "employer.verify",
        targetType: "employer",
        targetId: v.employerId,
        meta: { method: v.method },
      });
      await notifyEmployerOwner(v.employerId, { kind: "verified" });
      message = "Đã xác minh doanh nghiệp. Tin của họ được duyệt như bình thường.";
    } else {
      const status = v.decision === "needs_info" ? "NEEDS_INFO" : "REJECTED";
      const res = await db.employer.updateMany({
        where,
        data: {
          verifyStatus: status,
          verifiedAt: null,
          verifiedById: null,
          verifyMethod: null,
          verifyNote: v.note,
          reviewedAt: now,
        },
      });
      if (!res.count) throw new ActionError(STALE);
      // Lời nhắn nằm ở hồ sơ để người đăng đọc (và email); nhật ký kiểm toán chỉ ghi trạng thái từ → đến
      await audit({
        actorId: admin.id,
        action: `employer.${v.decision}`,
        targetType: "employer",
        targetId: v.employerId,
        meta: { from: before.verifyStatus, to: status },
      });
      await notifyEmployerOwner(v.employerId, {
        kind: v.decision === "needs_info" ? "needs_info" : "rejected",
        note: v.note,
      });
      message =
        v.decision === "needs_info" ? "Đã yêu cầu bổ sung và báo người đăng." : "Đã từ chối hồ sơ và báo người đăng.";
    }
    refresh(v.employerId);
  });
  if (result.ok) result.message = message;
  return result;
}
