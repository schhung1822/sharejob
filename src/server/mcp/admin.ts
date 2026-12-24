"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { redact } from "@/lib/redact";
import { containsIdNumber } from "@/lib/sensitive-id";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getSetting, setSetting, settingSchemas, type SettingKey } from "@/server/settings";
import { invalidateKeyCache } from "@/server/mcp/keys";
import { MCP_TOOL_NAMES, MCP_TOOLS } from "@/server/mcp/catalog";
import { normalizeKeyLimits, zodIssuesToVi } from "@/server/mcp/admin-queries";

/**
 * Server actions Admin › MCP. Mỗi hàm export là endpoint công khai:
 * tự kiểm tra quyền, validate Zod, ghi audit, xoá cache key, revalidate.
 */

const idSchema = z.string().min(1).max(40);
const STATUS_CHANGED = "Trạng thái khoá vừa thay đổi. Bạn tải lại trang rồi thử lại.";

/** Lý do do admin nhập - bắt buộc, ngắn, không chứa email/SĐT/số giấy tờ. */
const reasonSchema = z
  .string()
  .trim()
  .min(3, "Bạn ghi lý do (ít nhất 3 ký tự).")
  .max(300, "Lý do tối đa 300 ký tự.")
  .refine((s) => !containsIdNumber(s) && redact(s).count === 0, {
    message: "Lý do không được chứa email, số điện thoại hay số giấy tờ.",
  });

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success)
    throw new ActionError(
      "Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.",
      zodIssuesToVi(r.error.issues),
    );
  return r.data;
}

/** Tạm khoá / mở khoá: quyền mcp.view (vai trò Chỉ xem không có quyền này). */
async function assertCanSuspend() {
  return assertAdmin("mcp.view");
}

async function afterKeyChange(keyId: string, userId: string) {
  await invalidateKeyCache({ keyId });
  revalidatePath("/admin/mcp", "layout");
  revalidatePath(`/admin/nguoi-dung/${userId}`);
  revalidatePath("/app/ket-noi-ai");
}

/* ---------------- khoá ---------------- */

export async function suspendKey(input: { id: string; reason: string }) {
  return runAction(async () => {
    const admin = await assertCanSuspend();
    const data = parse(z.object({ id: idSchema, reason: reasonSchema }), input);
    const key = await db.mcpKey.findUnique({
      where: { id: data.id },
      select: { id: true, userId: true, status: true },
    });
    if (!key) throw new ActionError("Không tìm thấy khoá.");
    if (key.status !== "ACTIVE") throw new ActionError("Chỉ tạm khoá được khoá đang hoạt động.");
    // Có điều kiện trạng thái: không ghi đè khoá vừa bị thu hồi song song (rồi "mở khoá" thành ACTIVE).
    const r = await db.mcpKey.updateMany({
      where: { id: key.id, status: "ACTIVE" },
      data: { status: "SUSPENDED", statusReason: data.reason, statusChangedBy: admin.id, statusChangedAt: new Date() },
    });
    if (r.count === 0) throw new ActionError(STATUS_CHANGED);
    await audit({
      actorId: admin.id,
      action: "mcp.key.suspend",
      targetType: "mcp_key",
      targetId: key.id,
      meta: { reason: data.reason },
    });
    await afterKeyChange(key.id, key.userId);
  }, "Đã tạm khoá. Ứng dụng AI dùng khoá này sẽ bị từ chối.");
}

export async function unsuspendKey(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertCanSuspend();
    const data = parse(z.object({ id: idSchema }), input);
    const key = await db.mcpKey.findUnique({
      where: { id: data.id },
      select: { id: true, userId: true, status: true },
    });
    if (!key) throw new ActionError("Không tìm thấy khoá.");
    if (key.status !== "SUSPENDED") throw new ActionError("Khoá này không ở trạng thái tạm khoá.");
    const r = await db.mcpKey.updateMany({
      where: { id: key.id, status: "SUSPENDED" },
      data: { status: "ACTIVE", statusReason: null, statusChangedBy: admin.id, statusChangedAt: new Date() },
    });
    if (r.count === 0) throw new ActionError(STATUS_CHANGED);
    await audit({ actorId: admin.id, action: "mcp.key.unsuspend", targetType: "mcp_key", targetId: key.id });
    await afterKeyChange(key.id, key.userId);
  }, "Đã mở khoá.");
}

/** Thu hồi khoá - thao tác nhạy cảm, bắt nhập mã 2FA. */
export async function revokeKey(input: { id: string; reason: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("mcp.manage");
    const data = parse(z.object({ id: idSchema, reason: reasonSchema }), input);
    await assertReauth(admin.id, input.code);
    const key = await db.mcpKey.findUnique({
      where: { id: data.id },
      select: { id: true, userId: true, status: true },
    });
    if (!key) throw new ActionError("Không tìm thấy khoá.");
    if (key.status === "REVOKED") throw new ActionError("Khoá đã bị thu hồi trước đó.");
    const r = await db.mcpKey.updateMany({
      where: { id: key.id, status: { not: "REVOKED" } },
      data: { status: "REVOKED", statusReason: data.reason, statusChangedBy: admin.id, statusChangedAt: new Date() },
    });
    if (r.count === 0) throw new ActionError("Khoá đã bị thu hồi trước đó.");
    await audit({
      actorId: admin.id,
      action: "mcp.key.revoke",
      targetType: "mcp_key",
      targetId: key.id,
      meta: { reason: data.reason },
    });
    await afterKeyChange(key.id, key.userId);
  }, "Đã thu hồi khoá. Ứng viên cần tạo khoá mới để kết nối lại.");
}

/** Đổi hạn mức / hạn dùng của khoá - thao tác nhạy cảm, bắt nhập mã 2FA. */
export async function setKeyLimits(input: {
  id: string;
  dailyLimit: number | string | null;
  perMinuteLimit: number | string | null;
  expiresAt: string | null;
  code: string;
}) {
  return runAction(async () => {
    const admin = await assertAdmin("mcp.manage");
    const r = normalizeKeyLimits(input);
    if (!r.ok)
      throw new ActionError("Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.", r.fieldErrors);
    await assertReauth(admin.id, input.code);
    const key = await db.mcpKey.findUnique({ where: { id: r.data.id }, select: { id: true, userId: true } });
    if (!key) throw new ActionError("Không tìm thấy khoá.");
    await db.mcpKey.update({
      where: { id: key.id },
      data: { dailyLimit: r.data.dailyLimit, perMinuteLimit: r.data.perMinuteLimit, expiresAt: r.data.expiresAt },
    });
    await audit({
      actorId: admin.id,
      action: "mcp.key.limits",
      targetType: "mcp_key",
      targetId: key.id,
      meta: {
        dailyLimit: r.data.dailyLimit,
        perMinuteLimit: r.data.perMinuteLimit,
        expiresAt: r.data.expiresAt?.toISOString() ?? null,
      },
    });
    await afterKeyChange(key.id, key.userId);
  }, "Đã lưu hạn mức riêng.");
}

/* ---------------- xác minh ---------------- */

export async function resetUserVerification(input: { userId: string; channel: "EMAIL" | "PHONE" }) {
  return runAction(
    async () => {
      const admin = await assertAdmin("mcp.manage");
      const data = parse(z.object({ userId: idSchema, channel: z.enum(["EMAIL", "PHONE"]) }), input);
      const user = await db.user.findUnique({ where: { id: data.userId }, select: { id: true, status: true } });
      if (!user || user.status === "DELETED") throw new ActionError("Không tìm thấy ứng viên.");
      await db.user.update({
        where: { id: user.id },
        data:
          data.channel === "PHONE"
            ? { phoneVerifiedAt: null, verifiedPhoneEnc: null, verifiedPhoneHash: null }
            : { emailVerifiedAt: null },
      });
      await audit({
        actorId: admin.id,
        action: "mcp.verification.reset",
        targetType: "user",
        targetId: user.id,
        meta: { channel: data.channel },
      });
      await invalidateKeyCache({ userId: user.id });
      revalidatePath(`/admin/nguoi-dung/${user.id}`);
      revalidatePath("/admin/mcp", "layout");
      revalidatePath("/app/ket-noi-ai");
    },
    input.channel === "PHONE"
      ? "Đã đặt lại xác minh số điện thoại. Ứng viên cần xác minh lại."
      : "Đã đặt lại xác minh email. Ứng viên cần xác minh lại.",
  );
}

/* ---------------- cài đặt ---------------- */

const valuesSchema = z.record(z.string(), z.unknown());

/** Gộp giá trị mới (chỉ các khoá thuộc nhóm) vào cài đặt hiện tại rồi validate cả nhóm. */
async function mergeAndSave<K extends SettingKey>(group: K, patch: Record<string, unknown>, actorId: string) {
  const shape = (settingSchemas[group] as unknown as { shape: Record<string, unknown> }).shape;
  const allowed = Object.keys(patch).filter((k) => k in shape);
  if (!allowed.length) return [] as string[];
  const current = (await getSetting(group)) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...current };
  for (const k of allowed) next[k] = patch[k];
  const r = settingSchemas[group].safeParse(next);
  if (!r.success)
    throw new ActionError(
      "Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.",
      zodIssuesToVi(r.error.issues),
    );
  await setSetting(group, r.data, actorId);
  await audit({
    actorId,
    action: "settings.update",
    targetType: "setting",
    targetId: group,
    meta: { keys: allowed },
  });
  return allowed;
}

/** Bật/tắt mô tả công cụ: bỏ tool lạ, mô tả rỗng hoặc trùng mặc định thì không lưu (dùng mặc định). */
function sanitizeTools(raw: unknown) {
  const parsed = z
    .record(z.string(), z.object({ enabled: z.unknown(), description: z.unknown() }).partial())
    .safeParse(raw);
  if (!parsed.success) throw new ActionError("Cấu hình công cụ không hợp lệ.");
  const out: Record<string, { enabled: boolean; description?: string }> = {};
  const errors: Record<string, string> = {};
  for (const name of MCP_TOOL_NAMES) {
    const t = parsed.data[name] ?? {};
    const desc = typeof t.description === "string" ? t.description.trim() : "";
    if (desc.length > 1000) errors[`tools.${name}.description`] = "Mô tả tối đa 1.000 ký tự.";
    out[name] = {
      enabled: t.enabled === undefined ? true : Boolean(t.enabled),
      ...(desc && desc !== MCP_TOOLS[name].description ? { description: desc } : {}),
    };
  }
  if (Object.keys(errors).length)
    throw new ActionError("Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.", errors);
  return out;
}

function checkPrompts(raw: unknown) {
  if (!Array.isArray(raw)) throw new ActionError("Danh sách prompt không hợp lệ.");
  if (raw.length > 30) throw new ActionError("Tối đa 30 prompt.");
  const seen = new Map<string, number>();
  const errors: Record<string, string> = {};
  raw.forEach((p, i) => {
    const name = p && typeof p === "object" && "name" in p ? String((p as { name: unknown }).name ?? "") : "";
    if (seen.has(name)) errors[`prompts.${i}.name`] = "Tên prompt bị trùng.";
    seen.set(name, i);
  });
  if (Object.keys(errors).length)
    throw new ActionError("Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.", errors);
}

export async function saveMcpSettings(values: Record<string, unknown>) {
  return runAction(async () => {
    const admin = await assertAdmin("mcp.manage");
    const patch = { ...parse(valuesSchema, values) };
    if ("tools" in patch) patch.tools = sanitizeTools(patch.tools);
    if ("prompts" in patch) checkPrompts(patch.prompts);
    const keys = await mergeAndSave("mcp", patch, admin.id);
    if (!keys.length) throw new ActionError("Không có thay đổi để lưu.");
    revalidatePath("/", "layout");
  }, "Đã lưu cài đặt MCP.");
}

const MCP_VERIFY_KEYS = ["requireEmailVerified", "requirePhoneVerified"] as const;

export async function saveVerificationSettings(values: Record<string, unknown>) {
  return runAction(async () => {
    const admin = await assertAdmin("mcp.manage");
    const all = parse(valuesSchema, values);
    const mcpPatch: Record<string, unknown> = {};
    const verPatch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(all)) {
      if ((MCP_VERIFY_KEYS as readonly string[]).includes(k)) mcpPatch[k] = v;
      else verPatch[k] = v;
    }
    // Validate cả hai nhóm trước khi ghi để không lưu nửa vời
    const errors: Record<string, string> = {};
    const [curMcp, curVer] = await Promise.all([getSetting("mcp"), getSetting("verification")]);
    const m = settingSchemas.mcp.safeParse({ ...curMcp, ...mcpPatch });
    const v = settingSchemas.verification.safeParse({ ...curVer, ...verPatch });
    if (!m.success) Object.assign(errors, zodIssuesToVi(m.error.issues));
    if (!v.success) Object.assign(errors, zodIssuesToVi(v.error.issues));
    if (Object.keys(errors).length)
      throw new ActionError("Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.", errors);
    const saved = [
      ...(await mergeAndSave("verification", verPatch, admin.id)),
      ...(await mergeAndSave("mcp", mcpPatch, admin.id)),
    ];
    if (!saved.length) throw new ActionError("Không có thay đổi để lưu.");
    revalidatePath("/", "layout");
  }, "Đã lưu cài đặt xác minh.");
}

export async function saveKnowledgeSettings(values: Record<string, unknown>) {
  return runAction(async () => {
    const admin = await assertAdmin("mcp.manage");
    const keys = await mergeAndSave("knowledge", parse(valuesSchema, values), admin.id);
    if (!keys.length) throw new ActionError("Không có thay đổi để lưu.");
    revalidatePath("/admin", "layout");
  }, "Đã lưu cài đặt kho tri thức.");
}
