"use server";

import { z } from "zod";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertUser } from "@/server/auth/session";
import { signOut } from "@/auth";
import { setMarketingConsent } from "@/server/messaging/consent";
import { audit } from "@/server/audit";
import { clearJobInterest, resumeJobInterest } from "@/server/candidates/interest";
import { createDsr, OPEN_DSR } from "./dsr";
import { EraseBlocked, scheduleErase } from "./erase";

const withdrawSchema = z.object({ channel: z.enum(["EMAIL", "ZNS", "ALL"]) });

/** Rút đồng ý nhận tin marketing - hiệu lực ngay. */
export async function withdrawMarketing(input: z.input<typeof withdrawSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { channel } = withdrawSchema.parse(input);
    // Dùng chung luồng với trang Thông báo: ghi ConsentRecord theo văn bản MARKETING hiện hành + thêm Suppression.
    await setMarketingConsent(
      viewer.id,
      {
        ...(channel !== "ZNS" ? { email: false } : {}),
        ...(channel !== "EMAIL" ? { zns: false } : {}),
      },
      "web",
    );
    await audit({
      actorId: viewer.id,
      action: "privacy.withdraw_marketing",
      targetType: "user",
      targetId: viewer.id,
      meta: { channel },
    });
    revalidatePath("/app/quyen-du-lieu");
  }, "Đã rút đồng ý nhận tin. Chúng tôi ngừng gửi tin giới thiệu cho bạn.");
}

/**
 * Nhu cầu tìm việc (từ Kết nối AI): tắt = xoá dữ liệu đã ghi nhận và ngừng ghi nhận (quyền phản đối xử lý - tạo
 * yêu cầu OBJECT đã hoàn tất, không gửi email); bật lại = tiếp tục ghi nhận.
 */
export async function setJobInterestTracking(input: { enabled: boolean }) {
  return runAction(
    async () => {
      const viewer = await assertUser();
      const { enabled } = z.object({ enabled: z.boolean() }).parse(input);
      if (enabled) {
        await resumeJobInterest(viewer.id);
        await audit({ actorId: viewer.id, action: "privacy.interest.resume", targetType: "user", targetId: viewer.id });
      } else {
        const removed = await clearJobInterest(viewer.id, { optOut: true });
        const req = await createDsr(viewer.id, "OBJECT", "Xoá và ngừng ghi nhận nhu cầu tìm việc (Kết nối AI)", {
          completed: true,
          notify: false,
        });
        await audit({
          actorId: viewer.id,
          action: "privacy.interest.optout",
          targetType: "user",
          targetId: viewer.id,
          meta: { removed, requestId: req.id },
        });
      }
      revalidatePath("/app/quyen-du-lieu");
      return { enabled };
    },
    input.enabled ? "Đã bật lại ghi nhận nhu cầu tìm việc." : "Đã xoá và ngừng ghi nhận nhu cầu tìm việc.",
  );
}

const requestSchema = z.object({
  type: z.enum(["ACCESS", "RECTIFY", "RESTRICT", "OBJECT", "WITHDRAW"]),
  details: z
    .string()
    .trim()
    .min(10, "Bạn mô tả yêu cầu ít nhất 10 ký tự")
    .max(2000)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE),
});

export async function submitDataRequest(input: z.input<typeof requestSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = requestSchema.parse(input);
    const open = await db.dataSubjectRequest.count({ where: { userId: viewer.id, status: { in: OPEN_DSR } } });
    if (open >= 5)
      throw new ActionError("Bạn đang có 5 yêu cầu chưa xử lý xong. Bạn chờ phản hồi trước khi gửi thêm nhé.");
    const req = await createDsr(viewer.id, data.type, data.details);
    await audit({
      actorId: viewer.id,
      action: "privacy.request",
      targetType: "dsr",
      targetId: req.id,
      meta: { type: data.type },
    });
    revalidatePath("/app/quyen-du-lieu");
    return { id: req.id };
  }, "Đã gửi yêu cầu. Chúng tôi phản hồi trong 2 ngày làm việc.");
}

const deleteSchema = z.object({
  confirm: z.literal("XOA TAI KHOAN", { error: "Bạn nhập đúng cụm từ xác nhận nhé." }),
  doNotContact: z.boolean().default(false),
});

export async function deleteMyAccount(input: z.input<typeof deleteSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = deleteSchema.parse(input);
    const req = await createDsr(viewer.id, "ERASE", "Người dùng tự xoá tài khoản trong ứng dụng", {
      status: "IN_PROGRESS",
      notify: false,
    });
    try {
      await scheduleErase(viewer.id, {
        requestId: req.id,
        doNotContact: data.doNotContact,
        actorId: viewer.id,
        reason: "self",
      });
    } catch (e) {
      if (e instanceof EraseBlocked) {
        await db.dataSubjectRequest.update({
          where: { id: req.id },
          data: { status: "REJECTED", resolutionNote: e.message },
        });
        throw new ActionError(e.message);
      }
      throw e;
    }
    // Huỷ phiên ngay trên server (xoá cookie phiên) - không phụ thuộc trình duyệt.
    await signOut({ redirect: false });
    return { redirectTo: "/" };
  }, "Đã xoá tài khoản. Cảm ơn bạn đã sử dụng AI-CV.");
}
