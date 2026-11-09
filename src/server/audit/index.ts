import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/client-ip";

/** Ghi nhật ký kiểm toán. `meta` không được chứa PII dạng rõ - chỉ id, tên trường, số lượng. */
export async function audit(input: {
  actorId?: string | null;
  actorLabel?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  /** Ghi đè IP (có thuộc tính này → không đọc headers()); `null` = không lưu IP (vd thao tác hệ thống). */
  ip?: string | null;
}) {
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
  await db.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorLabel: input.actorLabel,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      meta: (input.meta ?? undefined) as object | undefined,
      ip,
    },
  });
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
