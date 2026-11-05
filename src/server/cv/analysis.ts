import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { getSetting } from "@/server/settings";
import { callAi } from "@/server/ai/router";
import { buildAiSafeInput } from "@/server/ai/safe-input";
import { fillPrompt, getActivePrompt } from "@/server/ai/prompts";
import { cvBlueprintSchema, jdAnalysisSchema, type CvBlueprint, type JdAnalysis } from "@/server/ai/schemas";
import { isAllowedVariable } from "./validator";
import type { ParsedTemplate } from "./templates-repo";

/**
 * Các lời gọi AI của luồng CV. Đầu vào CHỈ gồm: JD đã che, danh mục hệ thống,
 * cấu trúc mẫu CV, tên biến + cờ có/không dữ liệu. KHÔNG có giá trị hồ sơ.
 */

export async function analyzeJd(redactedJd: string, cvDocumentId?: string): Promise<JdAnalysis> {
  const prompt = await getActivePrompt("jd_analysis");
  const cfg = await getSetting("ai");
  const key = createHash("sha256").update(`${prompt.version}|${redactedJd}`).digest("hex");
  if (cfg.cacheDays > 0) {
    const hit = await db.jdAnalysisCache.findUnique({ where: { hash: key } });
    if (hit && Date.now() - hit.createdAt.getTime() < cfg.cacheDays * 86_400_000) {
      const parsed = jdAnalysisSchema.safeParse(hit.analysis);
      if (parsed.success) return parsed.data;
    }
  }
  const [fields, templates] = await Promise.all([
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
  const input = buildAiSafeInput({
    task: "jd_analysis",
    system: prompt.system,
    user: fillPrompt(prompt.content, {
      jd: redactedJd,
      fields: fields.map((f) => `- ${f.slug}: ${f.name}`).join("\n"),
      templates: templates.map((t) => `- ${t.slug}: ${t.name}${t.description ? ` (${t.description})` : ""}`).join("\n"),
    }),
  });
  const { data } = await callAi(input, jdAnalysisSchema, { cvDocumentId });
  const slugs = new Set(fields.map((f) => f.slug));
  const tplSlugs = new Set(templates.map((t) => t.slug));
  const analysis: JdAnalysis = {
    ...data,
    fields: data.fields.filter((f) => slugs.has(f)),
    recommendedTemplates: data.recommendedTemplates.filter((t) => tplSlugs.has(t)),
  };
  if (cfg.cacheDays > 0) {
    await db.jdAnalysisCache.upsert({
      where: { hash: key },
      create: { hash: key, analysis: analysis as object },
      update: { analysis: analysis as object, createdAt: new Date() },
    });
  }
  return analysis;
}

/** Lập khung CV. Trả null nếu AI lỗi - pipeline dùng khung mặc định của hệ thống. */
export async function generateBlueprint(
  analysis: JdAnalysis,
  template: ParsedTemplate,
  availability: Record<string, boolean>,
  counts: Record<string, number>,
  cvDocumentId?: string,
): Promise<CvBlueprint | null> {
  const prompt = await getActivePrompt("cv_blueprint");
  const cfg = await getSetting("ai");
  const variables = Object.entries(availability)
    .filter(([name]) => isAllowedVariable(name))
    .map(([name, has]) => `- {{${name}}}: ${has ? "có dữ liệu" : "KHÔNG có dữ liệu - không dùng"}`)
    .join("\n");
  const sectionsInfo = template.manifest.sections
    .map((s) => {
      const c = counts[s.key];
      const tail = cfg.shareItemCounts && s.key !== "summary" ? `, số mục có dữ liệu: ${c ?? 0}` : "";
      return `- ${s.key}: tối đa ${s.maxItems} mục${tail}`;
    })
    .join("\n");
  const templateInfo = [
    `Tên mẫu: ${template.name} (${template.manifest.columns} cột)`,
    `Mục hỗ trợ:\n${sectionsInfo}`,
    `Tóm tắt tối đa ${template.manifest.summaryMaxChars} ký tự`,
    `Có ảnh: ${template.manifest.supportsPhoto ? "có" : "không"}`,
    `Font cho phép: ${template.tokens.fonts.join(", ")}`,
    `Mật độ cho phép: ${template.tokens.densities.join(", ")}`,
    `Kiểu đầu trang cho phép: ${template.tokens.headerStyles.join(", ")}`,
    `Bảng màu gợi ý: ${template.tokens.palette.join(", ")}`,
  ].join("\n");
  const input = buildAiSafeInput({
    task: "cv_blueprint",
    system: prompt.system,
    user: fillPrompt(prompt.content, {
      analysis: JSON.stringify(
        {
          jobTitle: analysis.jobTitle,
          seniority: analysis.seniority,
          language: analysis.language,
          tone: analysis.tone,
          sectionPriority: analysis.sectionPriority,
          criteria: analysis.criteria.map((c) => ({ id: c.id, label: c.label, type: c.type, weight: c.weight })),
          designSuggestion: analysis.designSuggestion,
        },
        null,
        2,
      ),
      template: templateInfo,
      variables,
    }),
  });
  try {
    const { data } = await callAi(input, cvBlueprintSchema, { cvDocumentId });
    return data;
  } catch (e) {
    console.error("[cv] blueprint lỗi, dùng khung mặc định:", e instanceof Error ? e.message : e);
    return null;
  }
}
