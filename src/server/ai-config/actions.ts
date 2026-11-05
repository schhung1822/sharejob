"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { redact } from "@/lib/redact";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { AllProvidersFailed, callAi, resetCircuit, testProvider } from "@/server/ai/router";
import { buildAiSafeInput } from "@/server/ai/safe-input";
import { jdAnalysisSchema } from "@/server/ai/schemas";
import { fillPrompt, getActivePrompt } from "@/server/ai/prompts";

/* ============ Nhà cung cấp ============ */

const providerInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nhập tên").max(60),
  type: z.enum(["OPENAI_COMPATIBLE", "ANTHROPIC"]),
  baseUrl: z
    .string()
    .trim()
    .url("Base URL chưa đúng (vd https://api.deepseek.com/v1)")
    .refine((u) => /^https?:\/\//.test(u), "Base URL phải bắt đầu bằng http(s)://"),
  apiKey: z.string().trim().max(500).optional(),
  model: z.string().trim().min(1, "Nhập tên model").max(120),
  timeoutMs: z.coerce.number().int().min(3000).max(300_000),
  maxRetries: z.coerce.number().int().min(0).max(3),
  temperature: z.coerce.number().min(0).max(2),
  maxTokens: z.coerce.number().int().min(256).max(64_000),
  jsonMode: z.boolean(),
  inputPricePer1M: z.coerce.number().int().min(0).max(100_000_000),
  outputPricePer1M: z.coerce.number().int().min(0).max(100_000_000),
  dailyBudget: z.coerce.number().int().min(0).max(1_000_000_000),
  enabled: z.boolean(),
  code: z.string().optional(),
});

function keyHint(key: string): string {
  return key.length > 8 ? `${key.slice(0, 3)}••••${key.slice(-4)}` : "••••";
}

async function renumber() {
  const list = await db.aiProvider.findMany({ orderBy: [{ role: "asc" }, { priority: "asc" }, { createdAt: "asc" }] });
  await db.$transaction(
    list.map((p, i) =>
      db.aiProvider.update({ where: { id: p.id }, data: { priority: i, role: i === 0 ? "PRIMARY" : "BACKUP" } }),
    ),
  );
}

export async function saveAiProvider(input: z.input<typeof providerInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    const d = providerInput.parse(input);
    if (!d.id && !d.apiKey) throw new ActionError("Nhập API key.", { apiKey: "Nhập API key" });
    // Thêm mới hoặc đổi khoá API là thao tác nhạy cảm
    if (!d.id || d.apiKey) await assertReauth(admin.id, d.code);
    const data = {
      name: d.name,
      type: d.type,
      baseUrl: d.baseUrl.replace(/\/+$/, ""),
      model: d.model,
      timeoutMs: d.timeoutMs,
      maxRetries: d.maxRetries,
      temperature: d.temperature,
      maxTokens: d.maxTokens,
      jsonMode: d.jsonMode,
      inputPricePer1M: d.inputPricePer1M,
      outputPricePer1M: d.outputPricePer1M,
      dailyBudget: d.dailyBudget,
      enabled: d.enabled,
      ...(d.enabled ? { disabledReason: null } : {}),
      ...(d.apiKey ? { apiKeyEnc: encrypt(d.apiKey), apiKeyHint: keyHint(d.apiKey) } : {}),
    };
    let id = d.id;
    if (d.id) {
      await db.aiProvider.update({ where: { id: d.id }, data });
      resetCircuit(d.id);
    } else {
      const count = await db.aiProvider.count();
      id = (
        await db.aiProvider.create({
          data: {
            ...data,
            apiKeyEnc: encrypt(d.apiKey as string),
            apiKeyHint: keyHint(d.apiKey as string),
            priority: count,
            role: count === 0 ? "PRIMARY" : "BACKUP",
          },
        })
      ).id;
    }
    await renumber();
    await audit({
      actorId: admin.id,
      action: d.id ? "aiProvider.update" : "aiProvider.create",
      targetType: "aiProvider",
      targetId: id,
      meta: { type: d.type, model: d.model, keyChanged: Boolean(d.apiKey) },
    });
    revalidatePath("/admin/ai");
    return { id: id as string };
  }, "Đã lưu nhà cung cấp AI.");
}

export async function moveAiProvider(input: { id: string; direction: "up" | "down" }) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    const list = await db.aiProvider.findMany({
      orderBy: [{ role: "asc" }, { priority: "asc" }, { createdAt: "asc" }],
    });
    const i = list.findIndex((p) => p.id === input.id);
    const j = input.direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return null;
    [list[i], list[j]] = [list[j], list[i]];
    await db.$transaction(
      list.map((p, k) =>
        db.aiProvider.update({ where: { id: p.id }, data: { priority: k, role: k === 0 ? "PRIMARY" : "BACKUP" } }),
      ),
    );
    await audit({
      actorId: admin.id,
      action: "aiProvider.reorder",
      targetType: "aiProvider",
      targetId: input.id,
      meta: { direction: input.direction },
    });
    revalidatePath("/admin/ai");
    return null;
  }, "Đã đổi thứ tự chạy.");
}

export async function toggleAiProvider(input: { id: string; enabled: boolean }) {
  return runAction(
    async () => {
      const admin = await assertAdmin("ai.config");
      const id = z.string().parse(input.id);
      await db.aiProvider.update({
        where: { id },
        data: { enabled: Boolean(input.enabled), ...(input.enabled ? { disabledReason: null } : {}) },
      });
      if (input.enabled) resetCircuit(id);
      await audit({
        actorId: admin.id,
        action: input.enabled ? "aiProvider.enable" : "aiProvider.disable",
        targetType: "aiProvider",
        targetId: id,
      });
      revalidatePath("/admin/ai");
      return null;
    },
    input.enabled ? "Đã bật nhà cung cấp." : "Đã tắt nhà cung cấp.",
  );
}

export async function deleteAiProvider(input: { id: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    await assertReauth(admin.id, input.code);
    const id = z.string().parse(input.id);
    await db.aiProvider.delete({ where: { id } });
    resetCircuit(id);
    await renumber();
    await audit({ actorId: admin.id, action: "aiProvider.delete", targetType: "aiProvider", targetId: id });
    revalidatePath("/admin/ai");
    return null;
  }, "Đã xoá nhà cung cấp.");
}

export async function testAiProvider(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    const id = z.string().parse(input.id);
    const r = await testProvider(id);
    await audit({
      actorId: admin.id,
      action: "aiProvider.test",
      targetType: "aiProvider",
      targetId: id,
      meta: { ok: r.ok, latencyMs: r.latencyMs },
    });
    revalidatePath("/admin/ai");
    return r;
  });
}

export async function resetAiCircuit(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    resetCircuit(z.string().parse(input.id));
    await audit({ actorId: admin.id, action: "aiProvider.resetCircuit", targetType: "aiProvider", targetId: input.id });
    revalidatePath("/admin/ai");
    return null;
  }, "Đã mở lại nhà cung cấp.");
}

/* ============ Prompt ============ */

const promptInput = z.object({
  key: z.enum(["jd_analysis", "cv_blueprint"]),
  system: z.string().trim().min(20, "System prompt quá ngắn").max(20_000),
  content: z.string().trim().min(20, "Nội dung prompt quá ngắn").max(40_000),
  note: z.string().trim().max(300).optional(),
  activate: z.boolean().default(false),
});

const REQUIRED_VARS: Record<string, string[]> = {
  jd_analysis: ["{{jd}}"],
  cv_blueprint: ["{{analysis}}", "{{template}}", "{{variables}}"],
};

export async function createPromptVersion(input: z.input<typeof promptInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    const d = promptInput.parse(input);
    const missing = REQUIRED_VARS[d.key].filter((v) => !d.content.includes(v));
    if (missing.length)
      throw new ActionError(`Prompt thiếu biến bắt buộc: ${missing.join(", ")}`, {
        content: `Thiếu ${missing.join(", ")}`,
      });
    const last = await db.prompt.findFirst({ where: { key: d.key }, orderBy: { version: "desc" } });
    const version = (last?.version ?? 0) + 1;
    const p = await db.$transaction(async (tx) => {
      if (d.activate) await tx.prompt.updateMany({ where: { key: d.key }, data: { isActive: false } });
      return tx.prompt.create({
        data: {
          key: d.key,
          version,
          system: d.system,
          content: d.content,
          note: d.note || null,
          isActive: d.activate,
          createdBy: admin.id,
        },
      });
    });
    await audit({
      actorId: admin.id,
      action: "prompt.create",
      targetType: "prompt",
      targetId: p.id,
      meta: { key: d.key, version, activate: d.activate },
    });
    revalidatePath("/admin/ai/prompt");
    return { id: p.id, version };
  }, "Đã tạo phiên bản prompt mới.");
}

export async function activatePrompt(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    const p = await db.prompt.findUnique({ where: { id: z.string().parse(input.id) } });
    if (!p) throw new ActionError("Không tìm thấy prompt.");
    await db.$transaction([
      db.prompt.updateMany({ where: { key: p.key }, data: { isActive: false } }),
      db.prompt.update({ where: { id: p.id }, data: { isActive: true } }),
    ]);
    await audit({
      actorId: admin.id,
      action: "prompt.activate",
      targetType: "prompt",
      targetId: p.id,
      meta: { key: p.key, version: p.version },
    });
    revalidatePath("/admin/ai/prompt");
    return null;
  }, "Đã kích hoạt phiên bản prompt.");
}

/** "Chạy thử với JD mẫu": che thông tin liên hệ → prompt đang chạy → chuỗi nhà cung cấp → JdAnalysis. */
export async function runJdAnalysisTest(input: { jd: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("ai.config");
    const ai = await getSetting("ai");
    const jd = z.string().trim().min(50, "Dán JD dài hơn (ít nhất 50 ký tự)").max(ai.maxJdChars).parse(input.jd);
    const red = redact(jd);
    const [prompt, fields, templates] = await Promise.all([
      getActivePrompt("jd_analysis"),
      db.fieldCategory.findMany({
        where: { status: "ACTIVE" },
        orderBy: { order: "asc" },
        select: { slug: true, name: true },
      }),
      db.cvTemplate.findMany({
        where: { isActive: true },
        orderBy: { order: "asc" },
        select: { slug: true, name: true, description: true },
      }),
    ]);
    const user = fillPrompt(prompt.content, {
      jd: red.text,
      fields: fields.map((f) => `- ${f.slug}: ${f.name}`).join("\n") || "(chưa có)",
      templates:
        templates.map((t) => `- ${t.slug}: ${t.name}${t.description ? ` - ${t.description}` : ""}`).join("\n") ||
        "(chưa có)",
    });
    const started = Date.now();
    try {
      const r = await callAi(buildAiSafeInput({ task: "jd_analysis", system: prompt.system, user }), jdAnalysisSchema);
      await audit({
        actorId: admin.id,
        action: "prompt.test",
        targetType: "prompt",
        meta: { key: "jd_analysis", version: prompt.version, provider: r.provider },
      });
      return {
        provider: r.provider,
        latencyMs: Date.now() - started,
        redactions: red.count,
        promptVersion: prompt.version,
        result: r.data,
      };
    } catch (e) {
      if (e instanceof AllProvidersFailed) {
        throw new ActionError(
          e.attempts.length
            ? `Tất cả nhà cung cấp đều lỗi: ${e.attempts.map((a) => `${a.provider} (${a.kind})`).join(", ")}`
            : "Chưa có nhà cung cấp AI nào đang bật.",
        );
      }
      throw e;
    }
  });
}
