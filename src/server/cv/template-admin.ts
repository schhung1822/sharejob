"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { SAMPLE_CONTENT } from "./sample";
import { validateTemplateHtml } from "./renderer";
import { clampDesign, parseTemplate, renderWithTemplate } from "./templates-repo";
import { designTokensSchema, templateManifestSchema } from "./types";
import { isSafeAccent } from "./validator";

/** Quản trị mẫu CV - quyền templates.manage. */

const jsonField = <T extends z.ZodType>(schema: T, label: string) =>
  z.string().transform((s, ctx) => {
    try {
      const r = schema.safeParse(JSON.parse(s));
      if (!r.success) {
        ctx.addIssue({
          code: "custom",
          message: `${label}: ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`,
        });
        return z.NEVER;
      }
      return r.data as z.infer<T>;
    } catch {
      ctx.addIssue({ code: "custom", message: `${label} không phải JSON hợp lệ` });
      return z.NEVER;
    }
  });

const draftSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên mẫu").max(80),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug chỉ gồm chữ thường không dấu, số và dấu -")
    .max(60),
  description: z.string().trim().max(200).default(""),
  order: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
  previewAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Màu dạng #RRGGBB"),
  manifest: jsonField(templateManifestSchema, "Manifest"),
  designTokens: jsonField(designTokensSchema, "Design tokens"),
  html: z.string().min(20, "HTML quá ngắn").max(100_000),
  css: z.string().max(100_000).default(""),
});
export type TemplateDraft = z.input<typeof draftSchema>;

function checkDraft(d: z.output<typeof draftSchema>) {
  const v = validateTemplateHtml(d.html);
  if (!v.ok) throw new ActionError(v.error, { html: v.error });
  if (/@import|url\(\s*['"]?(https?:|\/\/)/i.test(d.css))
    throw new ActionError("CSS không được tải tài nguyên từ bên ngoài (@import, url(http...)).", {
      css: "Không tải tài nguyên ngoài",
    });
  if (/<\/style/i.test(d.css)) throw new ActionError("CSS không hợp lệ.", { css: "Không được chứa </style>" });
  const unsafe = d.designTokens.palette.filter((c) => !isSafeAccent(c));
  if (unsafe.length)
    throw new ActionError(`Màu ${unsafe.join(", ")} chưa đủ tương phản (cần ≥ 4.5:1 trên nền trắng).`, {
      designTokens: "Màu kém tương phản",
    });
  if (!isSafeAccent(d.designTokens.defaultAccent)) throw new ActionError("Màu mặc định chưa đủ tương phản.");
}

export async function previewTemplateAction(input: TemplateDraft) {
  return runAction(async () => {
    await assertAdmin("templates.manage");
    const d = draftSchema.parse(input);
    checkDraft(d);
    const t = { html: d.html, css: d.css, manifest: d.manifest, tokens: d.designTokens };
    const design = clampDesign(
      {
        ...t,
        id: "",
        slug: d.slug,
        name: d.name,
        description: null,
        previewAccent: d.previewAccent,
        isActive: true,
        updatedAt: 0,
      },
      {},
    );
    return { html: renderWithTemplate(t, SAMPLE_CONTENT, design, 0, { embedFonts: true, title: d.name }) };
  });
}

export async function saveTemplateAction(input: TemplateDraft & { id?: string | null }) {
  return runAction(async () => {
    const viewer = await assertAdmin("templates.manage");
    const d = draftSchema.parse(input);
    checkDraft(d);
    const id = input.id ? z.string().min(10).max(40).parse(input.id) : null;
    const dup = await db.cvTemplate.findUnique({ where: { slug: d.slug } });
    if (dup && dup.id !== id) throw new ActionError("Slug đã được dùng cho mẫu khác.", { slug: "Slug đã tồn tại" });
    const data = {
      name: d.name,
      slug: d.slug,
      description: d.description || null,
      order: d.order,
      isActive: d.isActive,
      previewAccent: d.previewAccent.toLowerCase(),
      manifest: d.manifest as object,
      designTokens: d.designTokens as object,
      html: d.html,
      css: d.css,
    };
    const saved = id ? await db.cvTemplate.update({ where: { id }, data }) : await db.cvTemplate.create({ data });
    await audit({
      actorId: viewer.id,
      action: id ? "template.update" : "template.create",
      targetType: "cvTemplate",
      targetId: saved.id,
      meta: { slug: saved.slug },
    });
    revalidatePath("/admin/mau-cv");
    return { id: saved.id };
  }, "Đã lưu mẫu CV.");
}

export async function toggleTemplateAction(input: { id: string; isActive: boolean }) {
  return runAction(async () => {
    const viewer = await assertAdmin("templates.manage");
    const { id, isActive } = z.object({ id: z.string().min(10).max(40), isActive: z.boolean() }).parse(input);
    if (!isActive) {
      const remaining = await db.cvTemplate.count({ where: { isActive: true, id: { not: id } } });
      if (remaining === 0) throw new ActionError("Cần ít nhất 1 mẫu đang bật để ứng viên tạo CV.");
    }
    const t = await db.cvTemplate.update({ where: { id }, data: { isActive } });
    await audit({
      actorId: viewer.id,
      action: isActive ? "template.enable" : "template.disable",
      targetType: "cvTemplate",
      targetId: id,
      meta: { slug: t.slug },
    });
    revalidatePath("/admin/mau-cv");
    return { ok: true };
  }, isActiveMessage(input.isActive));
}

function isActiveMessage(on: boolean) {
  return on ? "Đã bật mẫu." : "Đã tắt mẫu.";
}

export async function moveTemplateAction(input: { id: string; direction: "up" | "down" }) {
  return runAction(async () => {
    const viewer = await assertAdmin("templates.manage");
    const { id, direction } = z
      .object({ id: z.string().min(10).max(40), direction: z.enum(["up", "down"]) })
      .parse(input);
    const all = await db.cvTemplate.findMany({
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    const i = all.findIndex((t) => t.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= all.length) return { ok: true };
    [all[i], all[j]] = [all[j], all[i]];
    await db.$transaction(all.map((t, idx) => db.cvTemplate.update({ where: { id: t.id }, data: { order: idx + 1 } })));
    await audit({ actorId: viewer.id, action: "template.reorder", targetType: "cvTemplate", targetId: id });
    revalidatePath("/admin/mau-cv");
    return { ok: true };
  });
}

export async function deleteTemplateAction(id: string) {
  return runAction(async () => {
    const viewer = await assertAdmin("templates.manage");
    const tid = z.string().min(10).max(40).parse(id);
    const t = await db.cvTemplate.findUnique({ where: { id: tid } });
    if (!t) throw new ActionError("Không tìm thấy mẫu.");
    if (t.isActive) {
      const remaining = await db.cvTemplate.count({ where: { isActive: true, id: { not: tid } } });
      if (remaining === 0) throw new ActionError("Không thể xoá mẫu đang bật duy nhất.");
    }
    const used = await db.cvDocument.count({ where: { templateId: tid } });
    await db.cvTemplate.delete({ where: { id: tid } });
    await audit({
      actorId: viewer.id,
      action: "template.delete",
      targetType: "cvTemplate",
      targetId: tid,
      meta: { slug: t.slug, cvsAffected: used },
    });
    revalidatePath("/admin/mau-cv");
    return { used };
  }, "Đã xoá mẫu CV.");
}

export async function duplicateTemplateAction(id: string) {
  return runAction(async () => {
    const viewer = await assertAdmin("templates.manage");
    const t = await db.cvTemplate.findUnique({ where: { id: z.string().min(10).max(40).parse(id) } });
    if (!t) throw new ActionError("Không tìm thấy mẫu.");
    const p = parseTemplate(t);
    const copy = await db.cvTemplate.create({
      data: {
        name: `${t.name} (bản sao)`,
        slug: `${t.slug}-ban-sao-${Date.now().toString(36)}`,
        description: t.description,
        order: t.order + 1,
        isActive: false,
        previewAccent: t.previewAccent,
        manifest: p.manifest as object,
        designTokens: p.tokens as object,
        html: t.html,
        css: t.css,
      },
    });
    await audit({
      actorId: viewer.id,
      action: "template.duplicate",
      targetType: "cvTemplate",
      targetId: copy.id,
      meta: { from: t.id },
    });
    revalidatePath("/admin/mau-cv");
    return { id: copy.id };
  }, "Đã tạo bản sao (đang tắt).");
}
