import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { AdminRole } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { decrypt, decryptOptional } from "@/lib/crypto";
import { can, type Permission } from "./rbac";
import { ActionError } from "@/lib/action";
import { needsReconsent } from "@/server/legal";
import { chooseRoleHref, pendingGrants, type AccountRole } from "@/lib/account-role";
import { checkTotp, TOTP_MESSAGES } from "./totp";
import { avatarKind, avatarSrc, googleImageUrl, type AvatarKind } from "@/lib/avatar";

export type Viewer = {
  id: string;
  email: string;
  name: string | null;
  /** Địa chỉ ảnh đại diện để hiển thị (ảnh riêng, hoặc ảnh Google); null thì hiện chữ cái đầu tên */
  imageUrl: string | null;
  /** Ảnh đang dùng: ảnh riêng tải lên, ảnh của tài khoản Google, hay không hiện ảnh */
  avatarKind: AvatarKind;
  /** Tài khoản có ảnh Google để quay về hay không */
  hasGoogleImage: boolean;
  admin: { role: AdminRole; totpEnabled: boolean } | null;
  hasProfile: boolean;
  /** Vai trò đã đăng ký, theo thứ tự thêm */
  roles: AccountRole[];
  /** Khu dùng gần nhất */
  activeRole: AccountRole | null;
  /** Vai trò sharejob.vn đã mở thêm, chờ người dùng xác nhận ở trang chọn vai trò (không gồm vai trò đã có) */
  pendingRoles: AccountRole[];
};

/** Bản ghi người dùng của phiên - đọc 1 lần mỗi yêu cầu (dùng chung cho getAuthState và getViewer). */
const loadSessionUser = cache((id: string) =>
  db.user.findUnique({
    where: { id },
    include: {
      admin: true,
      profile: { select: { id: true, isComplete: true } },
      roles: { select: { role: true }, orderBy: { createdAt: "asc" } },
    },
  }),
);

export const getAuthState = cache(async () => {
  if (!hasDatabase()) {
    // Chế độ xem giao diện (chưa có cơ sở dữ liệu): ai cũng là khách. Vẫn đánh dấu trang là động như khi gọi auth(),
    // để bản build trong Docker (lúc build chưa có DATABASE_URL) không đóng băng trang thành tĩnh với trạng thái khách.
    await connection();
    return { state: "anonymous" as const };
  }
  const session = await auth();
  if (!session?.user?.email) return { state: "anonymous" as const };
  const s = session as unknown as { pending: boolean; locked: boolean; authSub: string; sv?: number };
  if (s.locked) return { state: "locked" as const, email: session.user.email };
  if (s.pending || !session.user.id)
    return {
      state: "pending" as const,
      email: session.user.email,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
      authSub: s.authSub,
    };
  // JWT chỉ làm mới trạng thái mỗi 60 giây: kiểm tra lại DB để tài khoản vừa bị khoá/xoá không còn là "user"
  // (tránh vòng chuyển hướng /dang-nhap ↔ /bat-dau và để khoá tài khoản có hiệu lực ngay).
  const user = await loadSessionUser(session.user.id);
  if (user?.status === "LOCKED") return { state: "locked" as const, email: session.user.email };
  if (!user || user.status !== "ACTIVE") return { state: "anonymous" as const };
  // Phiên đã bị thu hồi (đổi mật khẩu, tắt 2FA, đổi quyền, khoá...) → coi như chưa đăng nhập
  if (user.sessionVersion !== Number(s.sv ?? 0)) return { state: "anonymous" as const };
  return { state: "user" as const, userId: session.user.id };
});

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const st = await getAuthState();
  if (st.state !== "user") return null;
  const user = await loadSessionUser(st.userId);
  if (!user || user.status !== "ACTIVE") return null;
  return {
    id: user.id,
    email: decrypt(user.emailEnc),
    name: decryptOptional(user.nameEnc),
    imageUrl: avatarSrc(user),
    avatarKind: avatarKind(user),
    hasGoogleImage: Boolean(googleImageUrl(user.imageUrl)),
    admin: user.admin ? { role: user.admin.role, totpEnabled: user.admin.totpEnabled } : null,
    hasProfile: Boolean(user.profile?.isComplete),
    roles: user.roles.map((r) => r.role),
    activeRole: user.activeRole,
    pendingRoles: pendingGrants(
      user.roles.map((r) => r.role),
      user.grantedRoles,
    ),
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

/**
 * Dùng trong layout của một khu: chưa có vai trò đó thì chuyển sang trang chọn vai trò. Trang đó cho chọn nếu tài khoản
 * chưa có vai trò nào hoặc vai trò này đã được sharejob.vn mở thêm; còn lại chỉ giải thích (tự đăng ký một vai trò, muốn
 * mở thêm hoặc đổi thì liên hệ hỗ trợ).
 * Quản trị viên xem được mọi khu. Đây là điều hướng, không thay cho kiểm tra quyền sở hữu dữ liệu.
 */
export async function requireRole(role: AccountRole): Promise<Viewer> {
  const viewer = await requireUser();
  if (viewer.admin || viewer.roles.includes(role)) return viewer;
  redirect(chooseRoleHref(role));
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
  // Có giới hạn số lần sai và chống dùng lại cùng một mã (xem ./totp.ts)
  const result = await checkTotp(userId, decrypt(member.totpSecretEnc), code);
  if (result !== "ok") throw new ActionError(TOTP_MESSAGES[result]);
}
