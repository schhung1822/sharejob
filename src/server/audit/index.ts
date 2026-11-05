import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";

/** Ghi nhật ký kiểm toán. `meta` không được chứa PII dạng rõ - chỉ id, tên trường, số lượng. */
export async function audit(input: {
  actorId?: string | null;
  actorLabel?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
}) {
  let ip: string | null = null;
  try {
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
  } catch {
    ip = null;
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
      ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null,
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    };
  } catch {
    return { ip: null, userAgent: null };
  }
}
