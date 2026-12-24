"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import type { AdminRole } from "@prisma/client";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { invalidateKeyCache } from "@/server/mcp/keys";
import { buildCandidateWhere, candidateFilterSchema, hasInterestFilter } from "@/server/candidates/filter";
import { EraseBlocked, scheduleErase } from "@/server/privacy/erase";
import { formatDate } from "@/lib/format";
import { ACCOUNT_ROLES, ROLE_INFO, ROLE_RESET_METHODS } from "@/lib/account-role";
import { grantRole, revokeRoleGrant } from "@/server/account/role-grant";
import { resetRoles } from "@/server/account/role-reset";

const ids = z.array(z.string().min(1)).min(1, "Chọn ít nhất 1 người dùng").max(500);

/**
 * Tài khoản quản trị viên chỉ được khoá/xoá bởi người có quyền quản lý quản trị viên (chủ sở hữu) -
 * tránh "Chăm sóc người dùng" khoá "Quản lý vận hành" hay "Quản lý vận hành" xoá chủ sở hữu thứ hai qua màn hình Người dùng.
 */
async function assertCanManageAdminTargets(role: AdminRole, userIds: string[], verb: string) {
  if (can(role, "admins.manage") || userIds.length === 0) return;
  const admins = await db.adminMember.count({ where: { userId: { in: userIds } } });
  if (admins > 0)
    throw new ActionError(
      `Danh sách có tài khoản quản trị viên. Chỉ chủ sở hữu được ${verb} tài khoản quản trị tại Admin › Quản trị viên.`,
    );
}

export async function tagCandidates(input: { userIds: string[]; tagId: string; remove?: boolean }) {
  return runAction(
    async () => {
      const admin = await assertAdmin("candidates.edit");
      const data = z
        .object({ userIds: ids, tagId: z.string().min(1), remove: z.boolean().default(false) })
        .parse(input);
      const tag = await db.tag.findUnique({ where: { id: data.tagId } });
      if (!tag) throw new ActionError("Không tìm thấy thẻ.");
      if (data.remove) {
        await db.candidateTag.deleteMany({ where: { tagId: data.tagId, userId: { in: data.userIds } } });
      } else {
        await db.candidateTag.createMany({
          data: data.userIds.map((userId) => ({ userId, tagId: data.tagId })),
          skipDuplicates: true,
        });
      }
      await audit({
        actorId: admin.id,
        action: data.remove ? "candidate.untag" : "candidate.tag",
        targetType: "tag",
        targetId: data.tagId,
        meta: { count: data.userIds.length },
      });
      revalidatePath("/admin/nguoi-dung");
      return { count: data.userIds.length };
    },
    input.remove ? "Đã bỏ thẻ." : "Đã gắn thẻ.",
  );
}

export async function setCandidatesLocked(input: { userIds: string[]; locked: boolean }) {
  return runAction(
    async () => {
      const admin = await assertAdmin("candidates.edit");
      const data = z.object({ userIds: ids, locked: z.boolean() }).parse(input);
      const targets = data.userIds.filter((id) => id !== admin.id);
      await assertCanManageAdminTargets(admin.admin.role, targets, "khoá/mở khoá");
      const owners = await db.adminMember.findMany({
        where: { userId: { in: targets }, role: "OWNER" },
        select: { userId: true },
      });
      if (data.locked && owners.length) throw new ActionError("Không thể khoá tài khoản chủ sở hữu.");
      const r = await db.user.updateMany({
        where: { id: { in: targets }, status: { not: "DELETED" } },
        // Khoá → thu hồi mọi phiên: mở khoá lại cũng không làm phiên cũ "sống lại"
        data: data.locked ? { status: "LOCKED", sessionVersion: { increment: 1 } } : { status: "ACTIVE" },
      });
      // Khoá MCP của các tài khoản này có hiệu lực ngay (cache xác thực key 60 giây)
      for (const id of targets) await invalidateKeyCache({ userId: id });
      await audit({
        actorId: admin.id,
        action: data.locked ? "candidate.lock" : "candidate.unlock",
        targetType: "user",
        meta: { count: r.count, ids: targets.slice(0, 50) },
      });
      revalidatePath("/admin/nguoi-dung");
      return { count: r.count };
    },
    input.locked ? "Đã khoá tài khoản." : "Đã mở khoá tài khoản.",
  );
}

export async function deleteCandidates(input: { userIds: string[]; code: string; reason?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.delete");
    await assertReauth(admin.id, input.code);
    const data = z
      .object({ userIds: ids, reason: z.string().trim().max(300).optional() })
      .parse({ userIds: input.userIds, reason: input.reason });
    if (data.userIds.includes(admin.id)) throw new ActionError("Bạn không thể tự xoá tài khoản của mình ở đây.");
    await assertCanManageAdminTargets(admin.admin.role, data.userIds, "xoá");
    let done = 0;
    const blocked: string[] = [];
    for (const userId of data.userIds) {
      try {
        await scheduleErase(userId, { actorId: admin.id, reason: data.reason ?? "admin" });
        done++;
      } catch (e) {
        if (e instanceof EraseBlocked) blocked.push(userId);
        else throw e;
      }
    }
    await audit({
      actorId: admin.id,
      action: "candidate.delete",
      targetType: "user",
      meta: { count: done, ids: data.userIds.slice(0, 50) },
    });
    revalidatePath("/admin/nguoi-dung");
    if (blocked.length && !done) throw new ActionError("Không thể xoá chủ sở hữu duy nhất của hệ thống.");
    return { count: done, blocked: blocked.length };
  }, "Đã xoá người dùng. Dữ liệu sẽ được xoá vĩnh viễn trong ít phút.");
}

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // chống CSV injection
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Xuất CSV theo bộ lọc hoặc danh sách id. Bắt buộc 2FA, chỉ các cột cần thiết. */
export async function exportCandidatesCsv(input: { filter?: unknown; userIds?: string[]; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.export");
    const filter = input.userIds?.length ? null : candidateFilterSchema.parse(input.filter ?? {});
    // Lọc theo nhu cầu tìm việc (dữ liệu hành vi từ Kết nối AI) chỉ dành cho người có quyền xem MCP
    if (filter && hasInterestFilter(filter) && !can(admin.admin.role, "mcp.view"))
      throw new ActionError("Bạn không có quyền lọc theo nhu cầu tìm việc.");
    await assertReauth(admin.id, input.code);
    const where = filter
      ? await buildCandidateWhere(filter)
      : { id: { in: ids.parse(input.userIds) }, status: { not: "DELETED" as const } };
    const rows = await db.user.findMany({
      where,
      take: 10000,
      orderBy: { createdAt: "desc" },
      include: {
        profile: { include: { fields: { include: { field: true } }, schools: { include: { school: true } } } },
        roles: { select: { role: true }, orderBy: { createdAt: "asc" } },
        admin: { select: { role: true } },
        tags: { include: { tag: true } },
        _count: { select: { cvs: true } },
      },
    });
    const header = [
      "Mã",
      "Họ và tên",
      "Email",
      "Số điện thoại",
      "Vai trò",
      "Tỉnh/thành",
      "Lĩnh vực",
      "Trường",
      "Số CV",
      "Nhận email",
      "Nhận ZNS",
      "Thẻ",
      "Ngày đăng ký",
      "Trạng thái",
    ];
    const lines = [header.map(csvCell).join(",")];
    for (const u of rows) {
      lines.push(
        [
          u.id,
          decryptOptional(u.profile?.fullNameEnc) ?? decryptOptional(u.nameEnc),
          decryptOptional(u.profile?.workEmailEnc) ?? decryptOptional(u.emailEnc),
          decryptOptional(u.profile?.phoneEnc),
          [...u.roles.map((r) => ROLE_INFO[r.role].label), ...(u.admin ? ["Quản trị viên"] : [])].join("; "),
          u.profile?.city,
          u.profile?.fields.map((f) => f.field.name).join("; "),
          u.profile?.schools.map((s) => s.school.name).join("; "),
          u._count.cvs,
          u.marketingEmail ? "Có" : "Không",
          u.marketingZns ? "Có" : "Không",
          u.tags.map((t) => t.tag.name).join("; "),
          formatDate(u.createdAt),
          u.status === "ACTIVE" ? "Hoạt động" : "Đã khoá",
        ]
          .map(csvCell)
          .join(","),
      );
    }
    await audit({ actorId: admin.id, action: "candidate.export", targetType: "user", meta: { count: rows.length } });
    return {
      csv: `﻿${lines.join("\r\n")}`,
      count: rows.length,
      filename: `nguoi-dung-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  }, "Đã xuất dữ liệu.");
}

/**
 * Cho phép tài khoản đổi vai trò: gỡ vai trò hiện có, người dùng tự chọn lại (người dùng liên hệ sharejob.vn; muốn GIỮ
 * vai trò cũ và có thêm vai trò khác thì dùng `grantCandidateRole`). Quản trị viên không chọn thay vai trò mới và không
 * ghi được xác nhận đủ 18 tuổi của cộng tác viên.
 */
export async function resetCandidateRoles(input: { userId: string; method: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const data = z.object({ userId: z.string().min(1), method: z.enum(ROLE_RESET_METHODS) }).parse(input);
    if (data.userId === admin.id) throw new ActionError("Bạn không tự gỡ vai trò của chính mình được.");
    await assertCanManageAdminTargets(admin.admin.role, [data.userId], "đổi vai trò của");
    const r = await resetRoles({ userId: data.userId, actorId: admin.id, method: data.method });
    revalidatePath(`/admin/nguoi-dung/${data.userId}`);
    return { removed: r.removed };
  }, "Đã gỡ vai trò. Người dùng chọn lại vai trò khi đăng nhập lần tới.");
}

/**
 * Mở thêm một vai trò cho tài khoản đã có vai trò (người dùng tự đăng ký chỉ được một vai trò, muốn thêm thì liên hệ
 * sharejob.vn). Chỉ ghi "được phép thêm"; chính người dùng xác nhận ở trang chọn vai trò thì vai trò mới có hiệu lực.
 */
export async function grantCandidateRole(input: { userId: string; role: string; method: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const data = z
      .object({ userId: z.string().min(1), role: z.enum(ACCOUNT_ROLES), method: z.enum(ROLE_RESET_METHODS) })
      .parse(input);
    // Quản trị viên vốn vào được mọi khu; không tự mở vai trò cho chính mình và không đụng tới tài khoản quản trị cấp trên
    if (data.userId === admin.id) throw new ActionError("Bạn không tự mở vai trò cho chính mình được.");
    await assertCanManageAdminTargets(admin.admin.role, [data.userId], "mở thêm vai trò cho");
    await grantRole({ userId: data.userId, actorId: admin.id, role: data.role, method: data.method });
    revalidatePath(`/admin/nguoi-dung/${data.userId}`);
    return { role: data.role };
  }, "Đã mở thêm vai trò. Người dùng xác nhận ở trang chọn vai trò thì vai trò mới có hiệu lực.");
}

/** Thu hồi vai trò đã mở mà người dùng chưa xác nhận. */
export async function revokeCandidateRoleGrant(input: { userId: string; role: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const data = z.object({ userId: z.string().min(1), role: z.enum(ACCOUNT_ROLES) }).parse(input);
    await assertCanManageAdminTargets(admin.admin.role, [data.userId], "thu hồi vai trò đã mở của");
    await revokeRoleGrant({ userId: data.userId, actorId: admin.id, role: data.role });
    revalidatePath(`/admin/nguoi-dung/${data.userId}`);
    return { role: data.role };
  }, "Đã thu hồi vai trò đã mở.");
}
