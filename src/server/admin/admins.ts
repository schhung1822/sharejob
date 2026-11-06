"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { generateSecret, generateURI, verify as verifyTotp } from "otplib";
import { db } from "@/lib/db";
import { decrypt, emailHash, encrypt } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { sendTransactional } from "@/server/messaging/transactional";
import { setAdminPassword, verifyPassword } from "@/server/auth/password";
import { passwordProblem } from "@/server/auth/password-rules";

const ROLES = ["OWNER", "ADMIN", "SUPPORT", "VIEWER"] as const;

async function ownersLeftAfter(change: { userId: string; newRole: (typeof ROLES)[number] | null }) {
  const owners = await db.adminMember.findMany({ where: { role: "OWNER" }, select: { userId: true } });
  const remaining = owners.filter((o) => o.userId !== change.userId).length + (change.newRole === "OWNER" ? 1 : 0);
  return remaining;
}

export async function inviteAdmin(input: { email: string; role: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("admins.manage");
    await assertReauth(admin.id, input.code);
    const d = z
      .object({ email: z.string().trim().toLowerCase().email("Email chưa đúng định dạng"), role: z.enum(ROLES) })
      .parse(input);
    const user = await db.user.findUnique({ where: { emailHash: emailHash(d.email) }, include: { admin: true } });
    if (user && user.status !== "DELETED") {
      if (user.admin) throw new ActionError("Người này đã là quản trị viên.");
      await db.adminMember.create({ data: { userId: user.id, role: d.role, invitedBy: admin.id } });
      await sendTransactional(user.id, "admin_invite", {
        role: d.role,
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
      update: { role: d.role, invitedBy: admin.id },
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
    const d = z.object({ userId: z.string().min(1), role: z.enum(ROLES) }).parse(input);
    const member = await db.adminMember.findUnique({ where: { userId: d.userId } });
    if (!member) throw new ActionError("Không tìm thấy quản trị viên.");
    if ((await ownersLeftAfter({ userId: d.userId, newRole: d.role })) < 1)
      throw new ActionError("Hệ thống cần ít nhất một chủ sở hữu.");
    await db.adminMember.update({ where: { userId: d.userId }, data: { role: d.role } });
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
    if ((await ownersLeftAfter({ userId, newRole: null })) < 1)
      throw new ActionError("Không thể gỡ chủ sở hữu cuối cùng.");
    await db.adminMember.delete({ where: { userId } });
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
    const r = await verifyTotp({ secret: decrypt(member.totpSecretEnc), token: code, epochTolerance: 30 });
    if (!r.valid) throw new ActionError("Mã không đúng. Bạn kiểm tra giờ trên điện thoại rồi thử lại.");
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
    await audit({ actorId: admin.id, action: "admin.2fa.disable", targetType: "user", targetId: admin.id });
    revalidatePath("/admin/tai-khoan");
  }, "Đã tắt xác thực 2 bước.");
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
    else if (member.passwordHash && !(await verifyPassword(String(input?.current ?? ""), member.passwordHash)))
      throw new ActionError("Mật khẩu hiện tại không đúng.");
    await setAdminPassword(admin.id, password);
    await audit({
      actorId: admin.id,
      action: member.passwordHash ? "admin.password.change" : "admin.password.set",
      targetType: "user",
      targetId: admin.id,
    });
    revalidatePath("/admin/tai-khoan");
  }, "Đã lưu mật khẩu. Lần sau bạn đăng nhập tại /dang-nhap/quan-tri.");
}
