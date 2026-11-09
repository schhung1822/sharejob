import "server-only";
import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";
import type { KnowledgeOptions } from "../_components/values";

/** Danh sách lựa chọn cho form tri thức (ngành đang dùng, vị trí, công ty, mẫu CV đang bật). */
export async function loadKnowledgeOptions(): Promise<KnowledgeOptions> {
  const [fields, roles, companies, templates] = await Promise.all([
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.jobRole.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, fieldId: true },
    }),
    db.company.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.cvTemplate.findMany({
      where: { isActive: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { slug: true, name: true },
    }),
  ]);
  return { fields, roles, companies, templates };
}

/** Tên người cập nhật cho danh sách: id admin → tên (giải mã). "seed" → "Dữ liệu khởi tạo". */
export async function updaterNames(ids: Array<string | null>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const real = Array.from(new Set(ids.filter((x): x is string => Boolean(x) && x !== "seed")));
  if (ids.includes("seed")) out.set("seed", "Dữ liệu khởi tạo");
  if (!real.length) return out;
  const users = await db.user.findMany({ where: { id: { in: real } }, select: { id: true, nameEnc: true } });
  for (const u of users) out.set(u.id, decryptOptional(u.nameEnc) ?? "Quản trị viên");
  for (const id of real) if (!out.has(id)) out.set(id, "Tài khoản đã xoá");
  return out;
}
