"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { EMPLOYER_METHODS, HOUSEHOLD_METHOD, employerNoteSchema } from "@/lib/employer-verify";
import { can } from "@/server/auth/rbac";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { revealIdNumber } from "@/server/identity/reveal";
import { notifyEmployerOwner } from "./notify";

/**
 * Xử lý hồ sơ xác minh doanh nghiệp (quyền jobs.moderate). Quản trị viên đối chiếu thủ công rồi chọn một trong ba:
 * xác minh (kèm cách đã dùng để chắc người đăng là người của doanh nghiệp), yêu cầu bổ sung, hoặc từ chối - hai
 * lựa chọn sau bắt buộc ghi lời nhắn và đều thu hồi xác minh nếu doanh nghiệp đang được xác minh.
 *
 * Hồ sơ hộ kinh doanh (xác minh bằng số CCCD của chủ hộ) chỉ Chủ sở hữu (quyền `identity.view`) xử lý được, và MỌI quyết
 * định (xác minh, yêu cầu bổ sung, từ chối) đều xoá số CCCD đang lưu, chỉ giữ dấu vết "đã đối chiếu" và mã băm một chiều.
 *
 * `version` = thời điểm cập nhật của hồ sơ mà người duyệt đang nhìn: người đăng vừa sửa (kể cả đổi mã số thuế hay tên pháp
 * lý) thì thao tác không áp dụng, tránh xác minh nhầm thông tin chưa đối chiếu.
 */

const STALE = "Hồ sơ này vừa được thay đổi. Bạn tải lại trang để xem bản mới nhất.";

const base = z.object({ employerId: z.string().min(1).max(40), version: z.iso.datetime() });
const reviewSchema = z.discriminatedUnion("decision", [
  base.extend({
    decision: z.literal("verify"),
    method: z.enum([...EMPLOYER_METHODS, HOUSEHOLD_METHOD], "Chọn cách bạn đã xác nhận người đăng."),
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
        ownerId: true,
        businessType: true,
        taxCode: true,
        legalName: true,
        idHash: true,
        idNumberEnc: true,
        verifyStatus: true,
        updatedAt: true,
        owner: { select: { status: true } },
      },
    });
    if (!before || before.updatedAt.toISOString() !== v.version) throw new ActionError(STALE);
    const household = before.businessType === "HOUSEHOLD";
    if (household && !can(admin.admin.role, "identity.view"))
      throw new ActionError("Hồ sơ hộ kinh doanh có số CCCD nên chỉ Chủ sở hữu xử lý được.");
    // Số CCCD đang lưu (nếu có) xoá ngay trong cùng lần cập nhật, dù quyết định là gì. Xác minh: giữ dấu vết "đã đối chiếu"
    // (idCheckedAt) và mã băm (phát hiện trùng). Yêu cầu bổ sung / từ chối: chưa đối chiếu xong nên xoá sạch, không giữ mã băm
    const idClear = household
      ? v.decision === "verify"
        ? { idNumberEnc: null, idExpiresAt: null, idCheckedAt: new Date() }
        : { idNumberEnc: null, idHash: null, idSubmittedAt: null, idExpiresAt: null, idCheckedAt: null }
      : {};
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
      if (household !== (v.method === HOUSEHOLD_METHOD))
        throw new ActionError(
          household
            ? "Hộ kinh doanh được xác minh bằng cách đối chiếu số CCCD của chủ hộ."
            : "Cách xác nhận này chỉ dùng cho hộ kinh doanh.",
        );
      if (household) {
        // Xác minh gắn với đúng tên hộ và số CCCD đã đối chiếu: số đã hết hạn lưu / đã xoá thì không còn gì để đối chiếu
        if (!before.legalName || !before.idHash || !before.idNumberEnc)
          throw new ActionError(
            "Hồ sơ không còn số CCCD để đối chiếu (đã hết hạn lưu hoặc chưa nhập) nên chưa xác minh được. Bạn chọn Yêu cầu bổ sung để người đăng nhập lại.",
          );
        // Một số CCCD chỉ gắn với một hộ kinh doanh đã xác minh của một tài khoản: trùng thì phải xem lại, không tự xác minh
        const dup = await db.employer.count({
          where: {
            idHash: before.idHash,
            id: { not: v.employerId },
            ownerId: { not: before.ownerId },
            verifyStatus: "VERIFIED",
          },
        });
        if (dup > 0)
          throw new ActionError(
            "Số CCCD này đã gắn với một hộ kinh doanh khác đã được xác minh ở tài khoản khác. Bạn kiểm tra lại trước khi xác minh.",
          );
      } else if (!before.taxCode || !before.legalName) {
        // Xác minh luôn gắn với đúng mã số thuế và tên pháp lý đã đối chiếu: thiếu một trong hai thì chưa xác minh được
        throw new ActionError(
          "Hồ sơ chưa có đủ mã số thuế và tên pháp lý nên chưa xác minh được. Bạn chọn Yêu cầu bổ sung.",
        );
      }
      const res = await db.employer.updateMany({
        where,
        data: {
          verifyStatus: "VERIFIED",
          verifiedAt: now,
          verifiedById: admin.id,
          verifyMethod: v.method,
          verifyNote: null,
          reviewedAt: now,
          ...idClear,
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
          ...idClear,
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

const revealSchema = z.object({
  employerId: z.string().min(1).max(40),
  code: z.string().regex(/^\d{6}$/, "Nhập mã 6 số từ ứng dụng xác thực."),
});

/**
 * Xem số CCCD của chủ hộ kinh doanh để đối chiếu (chỉ Chủ sở hữu, bắt mã 2FA). Số chỉ có trong kết quả trả về của lần gọi
 * này (hộp xem hiện rồi bỏ), không nằm trong dữ liệu trang. Mỗi lần xem ghi nhật ký TRƯỚC khi trả số (xem `revealIdNumber`);
 * nhật ký không chứa số.
 */
export async function revealEmployerIdAction(input: { employerId: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("identity.view");
    const v = revealSchema.parse(input);
    await assertReauth(admin.id, v.code);
    const e = await db.employer.findUnique({
      where: { id: v.employerId },
      select: { businessType: true, idNumberEnc: true, owner: { select: { status: true } } },
    });
    if (!e || e.businessType !== "HOUSEHOLD" || !e.idNumberEnc || e.owner.status !== "ACTIVE")
      throw new ActionError("Hồ sơ này không còn số CCCD được lưu (đã xử lý, đã hết hạn lưu hoặc người đăng đã xoá).");
    const number = await revealIdNumber({
      actorId: admin.id,
      action: "employer.id.view",
      targetType: "employer",
      targetId: v.employerId,
      enc: e.idNumberEnc,
    });
    return { number };
  });
}

const responseSchema = z.object({ employerId: z.string().min(1).max(40), hidden: z.boolean() });

/**
 * Ẩn hoặc hiện lại số liệu phản hồi hồ sơ ("Thường phản hồi trong X ngày") của MỘT nhà tuyển dụng (quyền jobs.moderate).
 * Dùng khi doanh nghiệp cho rằng số liệu sai hoặc yêu cầu không hiển thị: ẩn ngay trong lúc xem xét. Chỉ đổi việc hiển
 * thị ra ngoài; doanh nghiệp vẫn xem số của mình ở trang Thống kê. Nhật ký chỉ ghi mã doanh nghiệp và trạng thái mới.
 */
export async function setEmployerResponseHiddenAction(input: z.input<typeof responseSchema>) {
  let hidden = false;
  const result = await runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const v = responseSchema.parse(input);
    hidden = v.hidden;
    const row = await db.employer.findUnique({
      where: { id: v.employerId },
      select: { responseHiddenAt: true, updatedAt: true },
    });
    if (!row) throw new ActionError("Không tìm thấy doanh nghiệp này.");
    if ((row.responseHiddenAt !== null) !== v.hidden) {
      await db.employer.update({
        where: { id: v.employerId },
        // Giữ nguyên `updatedAt`: cột này là "phiên bản" hồ sơ mà người duyệt đối chiếu khi xác minh
        data: { responseHiddenAt: v.hidden ? new Date() : null, updatedAt: row.updatedAt },
      });
      await audit({
        actorId: admin.id,
        action: v.hidden ? "employer.response.hide" : "employer.response.show",
        targetType: "employer",
        targetId: v.employerId,
      });
    }
    revalidatePath("/admin/doanh-nghiep");
  });
  if (result.ok)
    result.message = hidden ? "Đã ẩn số liệu phản hồi của doanh nghiệp này." : "Đã hiện lại số liệu phản hồi.";
  return result;
}
