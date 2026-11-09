"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { generateKey, invalidateKeyCache, keyEligibility, revealKey } from "./keys";
import { mcpConnectionUrl, mcpEndpointUrl } from "./url";

/**
 * Ứng viên tự quản lý khoá MCP. Mọi action tự kiểm tra đăng nhập + quyền sở hữu khoá.
 * KHÔNG log key hay URL chứa key. URL chỉ trả về cho chính chủ tài khoản.
 */

const PAGE = "/app/ket-noi-ai";
const keyIdSchema = z.object({ keyId: z.string().min(1).max(64) });

async function assertEligible(userId: string) {
  const e = await keyEligibility(userId);
  if (!e.enabled) throw new ActionError("Tính năng Kết nối AI đang tạm tắt.");
  if (e.requireEmail && !e.emailVerified) throw new ActionError("Bạn cần xác minh email trước khi tạo khoá.");
  if (e.requirePhone && !e.phoneVerified) throw new ActionError("Bạn cần xác minh số điện thoại trước khi tạo khoá.");
  if (!e.eligible) throw new ActionError("Tài khoản của bạn chưa đủ điều kiện tạo khoá.");
}

function expiryFrom(days: number): Date | null {
  return days > 0 ? new Date(Date.now() + days * 86_400_000) : null;
}

/** Advisory lock theo user cho mọi thao tác tạo khoá (giữ tới hết transaction). */
async function lockUserKeys(tx: Prisma.TransactionClient, userId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mcp-keys:${userId}`}))`;
}

async function connectionUrl(key: string) {
  return mcpConnectionUrl(await mcpEndpointUrl(), key);
}

export async function createMyKey() {
  return runAction(async () => {
    const viewer = await assertUser();
    await assertEligible(viewer.id);
    const cfg = await getSetting("mcp");
    const g = generateKey();
    // Khoá theo user: 2 lần bấm "Tạo khoá" song song không thể vượt maxKeysPerUser / lách kiểm tra tạm khoá.
    const row = await db.$transaction(async (tx) => {
      await lockUserKeys(tx, viewer.id);
      const [suspended, active] = await Promise.all([
        tx.mcpKey.count({ where: { userId: viewer.id, status: "SUSPENDED" } }),
        tx.mcpKey.count({ where: { userId: viewer.id, status: "ACTIVE" } }),
      ]);
      if (suspended > 0) throw new ActionError("Khoá của bạn đang bị tạm khoá. Liên hệ hỗ trợ.");
      if (active >= cfg.maxKeysPerUser)
        throw new ActionError(
          cfg.maxKeysPerUser === 1
            ? "Bạn đã có khoá MCP. Dùng Tạo lại khoá nếu muốn đổi khoá mới."
            : `Bạn đã có đủ ${cfg.maxKeysPerUser} khoá MCP. Thu hồi bớt khoá cũ trước khi tạo thêm.`,
        );
      return tx.mcpKey.create({
        data: {
          userId: viewer.id,
          prefix: g.prefix,
          keyHash: g.keyHash,
          keyEnc: g.keyEnc,
          expiresAt: expiryFrom(cfg.keyExpiryDays),
        },
        select: { id: true },
      });
    });
    await invalidateKeyCache({ keyId: row.id });
    await audit({ actorId: viewer.id, action: "mcp.key.create", targetType: "mcp_key", targetId: row.id });
    revalidatePath(PAGE);
    return { keyId: row.id, url: await connectionUrl(g.key) };
  }, "Đã tạo khoá MCP.");
}

export async function regenerateMyKey(input: z.input<typeof keyIdSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { keyId } = keyIdSchema.parse(input);
    await assertEligible(viewer.id);
    const cfg = await getSetting("mcp");
    const old = await db.mcpKey.findFirst({
      where: { id: keyId, userId: viewer.id },
      select: { id: true, name: true, status: true, dailyLimit: true, perMinuteLimit: true },
    });
    if (!old) throw new ActionError("Không tìm thấy khoá.");
    if (old.status === "SUSPENDED") throw new ActionError("Khoá của bạn đang bị tạm khoá. Liên hệ hỗ trợ.");
    if (old.status === "REVOKED") throw new ActionError("Khoá này đã bị thu hồi. Bạn tạo khoá mới nhé.");

    const g = generateKey();
    const now = new Date();
    const created = await db.$transaction(async (tx) => {
      await lockUserKeys(tx, viewer.id);
      const revoked = await tx.mcpKey.updateMany({
        where: { id: old.id, userId: viewer.id, status: "ACTIVE" },
        data: {
          status: "REVOKED",
          statusChangedBy: "self",
          statusReason: "Người dùng tạo lại khoá",
          statusChangedAt: now,
        },
      });
      if (revoked.count === 0) throw new ActionError("Khoá đã thay đổi trạng thái. Bạn tải lại trang nhé.");
      // Giữ hạn mức riêng admin đã đặt - tạo lại khoá không phải cách để thoát hạn mức.
      return tx.mcpKey.create({
        data: {
          userId: viewer.id,
          name: old.name,
          prefix: g.prefix,
          keyHash: g.keyHash,
          keyEnc: g.keyEnc,
          dailyLimit: old.dailyLimit,
          perMinuteLimit: old.perMinuteLimit,
          expiresAt: expiryFrom(cfg.keyExpiryDays),
        },
        select: { id: true },
      });
    });
    await invalidateKeyCache({ userId: viewer.id });
    await audit({
      actorId: viewer.id,
      action: "mcp.key.regenerate",
      targetType: "mcp_key",
      targetId: created.id,
      meta: { previousKeyId: old.id },
    });
    revalidatePath(PAGE);
    return { keyId: created.id, url: await connectionUrl(g.key) };
  }, "Đã tạo khoá mới. Khoá cũ không còn dùng được.");
}

export async function revokeMyKey(input: z.input<typeof keyIdSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { keyId } = keyIdSchema.parse(input);
    const r = await db.mcpKey.updateMany({
      where: { id: keyId, userId: viewer.id, status: "ACTIVE" },
      data: {
        status: "REVOKED",
        statusChangedBy: "self",
        statusReason: "Người dùng thu hồi khoá",
        statusChangedAt: new Date(),
      },
    });
    if (r.count === 0) throw new ActionError("Không tìm thấy khoá đang hoạt động.");
    await invalidateKeyCache({ keyId });
    await audit({ actorId: viewer.id, action: "mcp.key.revoke", targetType: "mcp_key", targetId: keyId });
    revalidatePath(PAGE);
    return { keyId };
  }, "Đã thu hồi khoá. Ứng dụng AI đang dùng khoá này sẽ mất kết nối.");
}

export async function revealMyKey(input: z.input<typeof keyIdSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { keyId } = keyIdSchema.parse(input);
    const row = await db.mcpKey.findFirst({
      where: { id: keyId, userId: viewer.id, status: "ACTIVE" },
      select: { keyEnc: true },
    });
    if (!row) throw new ActionError("Không tìm thấy khoá đang hoạt động.");
    return { keyId, url: await connectionUrl(revealKey(row.keyEnc)) };
  });
}
