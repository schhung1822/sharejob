import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { AdminRole } from "@prisma/client";
import { verify as verifyTotp } from "otplib";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { decrypt, decryptOptional } from "@/lib/crypto";
import { can, type Permission } from "./rbac";
import { ActionError } from "@/lib/action";
import { needsReconsent } from "@/server/legal";

export type Viewer = {
  id: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
  admin: { role: AdminRole; totpEnabled: boolean } | null;
  hasProfile: boolean;
};

export const getAuthState = cache(async () => {
  const session = await auth();
  if (!session?.user?.email) return { state: "anonymous" as const };
  const s = session as unknown as { pending: boolean; locked: boolean; authSub: string };
  if (s.locked) return { state: "locked" as const, email: session.user.email };
  if (s.pending || !session.user.id)
    return {
      state: "pending" as const,
      email: session.user.email,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
      authSub: s.authSub,
    };
  return { state: "user" as const, userId: session.user.id };
});

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const st = await getAuthState();
  if (st.state !== "user") return null;
  const user = await db.user.findUnique({
    where: { id: st.userId },
    include: { admin: true, profile: { select: { id: true, isComplete: true } } },
  });
  if (!user || user.status !== "ACTIVE") return null;
  return {
    id: user.id,
    email: decrypt(user.emailEnc),
    name: decryptOptional(user.nameEnc),
    imageUrl: user.imageUrl,
    admin: user.admin ? { role: user.admin.role, totpEnabled: user.admin.totpEnabled } : null,
    hasProfile: Boolean(user.profile?.isComplete),
  };
});

/** Dùng trong layout/page ứng viên. */
export async function requireUser(opts: { skipReconsent?: boolean } = {}): Promise<Viewer> {
  const st = await getAuthState();
  if (st.state === "anonymous") redirect("/dang-nhap");
  if (st.state === "pending") redirect("/dang-ky/hoan-tat");
  if (st.state === "locked") redirect("/dang-nhap?error=locked");
  const viewer = await getViewer();
  if (!viewer) redirect("/dang-nhap");
  if (!opts.skipReconsent && (await needsReconsent(viewer.id)).length > 0) redirect("/dong-y-lai");
  return viewer;
}

/** Dùng trong layout/page admin. */
export async function requireAdmin(
  permission: Permission = "dashboard.view",
): Promise<Viewer & { admin: NonNullable<Viewer["admin"]> }> {
  // Chưa đăng nhập mà vào /admin → form đăng nhập quản trị (email + mật khẩu / Google), không qua trang ứng viên
  const st = await getAuthState();
  if (st.state === "anonymous") redirect("/dang-nhap/quan-tri");
  const viewer = await requireUser({ skipReconsent: true });
  if (!viewer.admin) redirect("/app");
  if (!can(viewer.admin.role, permission)) redirect("/admin/khong-co-quyen");
  return viewer as Viewer & { admin: NonNullable<Viewer["admin"]> };
}

/** Dùng trong server action: ném ActionError thay vì redirect. */
export async function assertUser(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new ActionError("Phiên đăng nhập đã hết hạn. Bạn đăng nhập lại nhé.");
  return viewer;
}

export async function assertAdmin(permission: Permission): Promise<Viewer & { admin: NonNullable<Viewer["admin"]> }> {
  const viewer = await assertUser();
  if (!viewer.admin || !can(viewer.admin.role, permission))
    throw new ActionError("Bạn không có quyền thực hiện thao tác này.");
  return viewer as Viewer & { admin: NonNullable<Viewer["admin"]> };
}

/**
 * Xác thực lại cho thao tác nhạy cảm: mã TOTP 6 số của admin.
 * Đăng nhập Google không có mật khẩu nên 2FA là bước "nhập lại mật khẩu".
 */
export async function assertReauth(userId: string, code: string | null | undefined) {
  const member = await db.adminMember.findUnique({ where: { userId } });
  if (!member?.totpEnabled || !member.totpSecretEnc)
    throw new ActionError("Bạn cần bật xác thực 2 bước tại Admin › Tài khoản của tôi trước khi làm thao tác này.");
  const token = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) throw new ActionError("Mã xác thực gồm 6 chữ số.");
  const result = await verifyTotp({ secret: decrypt(member.totpSecretEnc), token, epochTolerance: 30 });
  if (!result.valid) throw new ActionError("Mã xác thực không đúng hoặc đã hết hạn.");
}
