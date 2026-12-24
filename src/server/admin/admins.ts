"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { Prisma } from "@prisma/client";
import { generateSecret, generateURI } from "otplib";
import { db } from "@/lib/db";
import { decrypt, emailHash, encrypt } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { ADMIN_ROLES, ROLE_LABELS } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { revokeSessions } from "@/server/auth/revoke";
import { getSetting } from "@/server/settings";
import { sendTransactional } from "@/server/messaging/transactional";
import { failPasswordAttempt, reservePasswordAttempt, setAdminPassword, verifyPassword } from "@/server/auth/password";
import { checkTotp, TOTP_MESSAGES } from "@/server/auth/totp";
import { passwordProblem } from "@/server/auth/password-rules";

class LastOwnerError extends Error {}

/**
 * Đổi vai trò / gỡ quyền mà vẫn giữ ít nhất 1 Chủ sở hữu - kiểm tra và ghi trong cùng giao dịch SERIALIZABLE,
 * để hai chủ sở hữu gỡ nhau cùng lúc không làm hệ thống mất hết chủ sở hữu.
 */
async function changeMemberKeepingOwner(
  userId: string,
  newRole: (typeof ADMIN_ROLES)[number] | null,
  lastOwnerMsg: string,
) {
  try {
    await db.$transaction(
      async (tx) => {
        if (newRole) await tx.adminMember.update({ where: { userId }, data: { role: newRole } });
        else await tx.adminMember.delete({ where: { userId } });
        if ((await tx.adminMember.count({ where: { role: "OWNER" } })) < 1) throw new LastOwnerError();
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    // Quyền đổi → đăng xuất mọi phiên của người đó (quyền mới áp dụng từ lần đăng nhập sau)
    await revokeSessions(userId);
  } catch (e) {
    if (e instanceof LastOwnerError) throw new ActionError(lastOwnerMsg);
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034")
      throw new ActionError("Có thay đổi quản trị viên khác đang diễn ra. Bạn thử lại nhé.");
    throw e;
  }
}

export async function inviteAdmin(input: { email: string; role: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("admins.manage");
    await assertReauth(admin.id, input.code);
    const d = z
      .object({ email: z.string().trim().toLowerCase().email("Email chưa đúng định dạng"), role: z.enum(ADMIN_ROLES) })
      .parse(input);
    const user = await db.user.findUnique({ where: { emailHash: emailHash(d.email) }, include: { admin: true } });
    if (user && user.status !== "DELETED") {
      if (user.admin) throw new ActionError("Người này đã là quản trị viên.");
      await db.adminMember.create({ data: { userId: user.id, role: d.role, invitedBy: admin.id } });
      await sendTransactional(user.id, "admin_invite", {
        role: ROLE_LABELS[d.role],
        link: `${(await getSetting("site")).url}/admin`,
      });
      await audit({
        actorId: admin.id,
        action: "admin.grant",
        targetType: "user",
        targetId: user.id,
        meta: { role: d.role },
      });
      revalidatePath("/admin/quan-tri-vien");
      return { status: "granted" as const };
    }
    await db.adminInvite.upsert({
      where: { email: d.email },
      create: { email: d.email, role: d.role, invitedBy: admin.id },
      // Mời lại = gia hạn lời mời (hết hạn sau 7 ngày kể từ createdAt)
      update: { role: d.role, invitedBy: admin.id, createdAt: new Date() },
    });
    await audit({ actorId: admin.id, action: "admin.invite", targetType: "invite", meta: { role: d.role } });
    revalidatePath("/admin/quan-tri-vien");
    return { status: "invited" as const };
  }, "Đã cấp quyền. Người được mời đăng nhập bằng Google với email này để nhận quyền.");
}

export async function revokeInvite(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("admins.manage");
    const id = z.string().min(1).parse(input.id);
    await db.adminInvite.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "admin.invite.revoke", targetType: "invite", targetId: id });
    revalidatePath("/admin/quan-tri-vien");
  }, "Đã huỷ lời mời.");
}

export async function changeAdminRole(input: { userId: string; role: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("admins.manage");
    await assertReauth(admin.id, input.code);
    const d = z.object({ userId: z.string().min(1), role: z.enum(ADMIN_ROLES) }).parse(input);
    const member = await db.adminMember.findUnique({ where: { userId: d.userId } });
    if (!member) throw new ActionError("Không tìm thấy quản trị viên.");
    await changeMemberKeepingOwner(d.userId, d.role, "Hệ thống cần ít nhất một chủ sở hữu.");
    await audit({
      actorId: admin.id,
      action: "admin.role",
      targetType: "user",
      targetId: d.userId,
      meta: { from: member.role, to: d.role },
    });
    revalidatePath("/admin/quan-tri-vien");
  }, "Đã đổi vai trò.");
}

export async function removeAdmin(input: { userId: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("admins.manage");
    await assertReauth(admin.id, input.code);
    const userId = z.string().min(1).parse(input.userId);
    const member = await db.adminMember.findUnique({ where: { userId } });
    if (!member) throw new ActionError("Không tìm thấy quản trị viên.");
    await changeMemberKeepingOwner(userId, null, "Không thể gỡ chủ sở hữu cuối cùng.");
    await audit({
      actorId: admin.id,
      action: "admin.revoke",
      targetType: "user",
      targetId: userId,
      meta: { role: member.role },
    });
    revalidatePath("/admin/quan-tri-vien");
  }, "Đã gỡ quyền quản trị.");
}

/* ---------- 2FA của chính mình ---------- */

export async function startTotpSetup() {
  return runAction(async () => {
    const admin = await assertAdmin("dashboard.view");
    const member = await db.adminMember.findUnique({ where: { userId: admin.id } });
    if (!member) throw new ActionError("Không tìm thấy quyền quản trị.");
    if (member.totpEnabled) throw new ActionError("Xác thực 2 bước đã bật. Tắt trước khi thiết lập lại.");
    const secret = generateSecret();
    await db.adminMember.update({
      where: { userId: admin.id },
      data: { totpSecretEnc: encrypt(secret), totpEnabled: false },
    });
    const site = await getSetting("site");
    const uri = generateURI({ secret, label: admin.email, issuer: site.name });
    const qr = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
    return { secret, qr };
  });
}

export async function confirmTotpSetup(input: { code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("dashboard.view");
    const code = z
      .string()
      .regex(/^\d{6}$/, "Mã gồm 6 chữ số")
      .parse(String(input.code ?? "").replace(/\s/g, ""));
    const member = await db.adminMember.findUnique({ where: { userId: admin.id } });
    if (!member?.totpSecretEnc) throw new ActionError("Bạn bấm Bắt đầu thiết lập trước nhé.");
    if (member.totpEnabled) throw new ActionError("Xác thực 2 bước đã bật.");
    const r = await checkTotp(admin.id, decrypt(member.totpSecretEnc), code);
    if (r === "invalid") throw new ActionError("Mã không đúng. Bạn kiểm tra giờ trên điện thoại rồi thử lại.");
    if (r !== "ok") throw new ActionError(TOTP_MESSAGES[r]);
    await db.adminMember.update({ where: { userId: admin.id }, data: { totpEnabled: true } });
    await audit({ actorId: admin.id, action: "admin.2fa.enable", targetType: "user", targetId: admin.id });
    revalidatePath("/admin/tai-khoan");
  }, "Đã bật xác thực 2 bước.");
}

export async function disableTotp(input: { code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("dashboard.view");
    await assertReauth(admin.id, input.code);
    await db.adminMember.update({ where: { userId: admin.id }, data: { totpEnabled: false, totpSecretEnc: null } });
    await revokeSessions(admin.id);
    await audit({ actorId: admin.id, action: "admin.2fa.disable", targetType: "user", targetId: admin.id });
    revalidatePath("/admin/tai-khoan");
  }, "Đã tắt xác thực 2 bước và đăng xuất mọi thiết bị. Bạn đăng nhập lại nhé.");
}

/* ---------- Mật khẩu đăng nhập quản trị của chính mình ---------- */

export async function changeMyPassword(input: { password: string; confirm: string; current?: string; code?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("dashboard.view");
    const member = await db.adminMember.findUnique({ where: { userId: admin.id } });
    if (!member) throw new ActionError("Không tìm thấy quyền quản trị.");
    const password = String(input?.password ?? "");
    if (password !== String(input?.confirm ?? "")) throw new ActionError("Hai mật khẩu chưa khớp.");
    const weak = passwordProblem(password, admin.email ?? undefined);
    if (weak) throw new ActionError(weak);
    // Xác thực lại: đã bật 2FA → mã 6 số; chưa bật nhưng đã có mật khẩu → mật khẩu hiện tại
    if (member.totpEnabled) await assertReauth(admin.id, input?.code);
    else if (member.passwordHash) {
      // Dùng chung bộ đếm sai với đăng nhập mật khẩu: không cho dò mật khẩu hiện tại bằng phiên đã đăng nhập
      const slot = await reservePasswordAttempt(member.id);
      if (!slot.ok) throw new ActionError("Nhập sai quá nhiều lần. Bạn thử lại sau 15 phút.");
      if (!(await verifyPassword(String(input?.current ?? "").slice(0, 200), member.passwordHash))) {
        await failPasswordAttempt(member, slot.attempt);
        throw new ActionError("Mật khẩu hiện tại không đúng.");
      }
    }
    await setAdminPassword(admin.id, password);
    // Đổi mật khẩu → đăng xuất mọi thiết bị (kể cả phiên hiện tại)
    await revokeSessions(admin.id);
    await audit({
      actorId: admin.id,
      action: member.passwordHash ? "admin.password.change" : "admin.password.set",
      targetType: "user",
      targetId: admin.id,
    });
    revalidatePath("/admin/tai-khoan");
  }, "Đã lưu mật khẩu và đăng xuất mọi thiết bị. Bạn đăng nhập lại tại /dang-nhap/quan-tri.");
}
