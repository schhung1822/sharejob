import "server-only";
import type { Prisma } from "@prisma/client";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/client-ip";

/** Giới hạn kích thước `meta` (JSON) để một lần ghi không làm phình bảng AuditLog. */
export const AUDIT_META_MAX_CHARS = 8_000;

/**
 * Chuẩn hoá `meta` thành JSON hợp lệ cho Prisma: BigInt → chuỗi, bỏ undefined/hàm, Error → message,
 * cắt bớt khi quá dài. Không bao giờ ném lỗi.
 */
export function sanitizeAuditMeta(meta: Record<string, unknown> | undefined): Prisma.InputJsonValue | undefined {
  if (!meta) return undefined;
  try {
    const json = JSON.stringify(meta, (_k, v: unknown) => {
      if (typeof v === "bigint") return v.toString();
      if (v instanceof Error) return v.message;
      return v;
    });
    if (json === undefined) return undefined;
    if (json.length > AUDIT_META_MAX_CHARS)
      return { truncated: true, size: json.length, keys: Object.keys(meta).slice(0, 50) };
    return JSON.parse(json) as Prisma.InputJsonValue;
  } catch {
    return { invalidMeta: true, keys: Object.keys(meta).slice(0, 50) };
  }
}

/**
 * Ghi nhật ký kiểm toán. `meta` không được chứa PII dạng rõ - chỉ id, tên trường, số lượng.
 * Gọi SAU khi thao tác đã thành công: lỗi ghi nhật ký chỉ được log (không ném) để thao tác đã thực hiện
 * không bị báo lỗi giả với người dùng (họ bấm lại → làm 2 lần).
 */
export async function audit(input: {
  actorId?: string | null;
  actorLabel?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  /** Ghi đè IP (có thuộc tính này → không đọc headers()); `null` = không lưu IP (vd thao tác hệ thống). */
  ip?: string | null;
}): Promise<void> {
  let ip: string | null = null;
  if ("ip" in input) {
    ip = input.ip ?? null;
  } else {
    try {
      const h = await headers();
      ip = clientIp(h);
    } catch {
      ip = null;
    }
  }
  try {
    await db.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorLabel: input.actorLabel,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        meta: sanitizeAuditMeta(input.meta),
        ip,
      },
    });
  } catch (e) {
    // Không in message của Prisma (có thể kèm nguyên tham số data: meta, IP) - chỉ tên hành động và mã lỗi
    const code = e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : null;
    console.error(`[audit] không ghi được "${input.action}": ${code ?? (e instanceof Error ? e.name : "unknown")}`);
  }
}

export async function requestMeta() {
  try {
    const h = await headers();
    return {
      ip: clientIp(h),
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    };
  } catch {
    return { ip: null, userAgent: null };
  }
}
