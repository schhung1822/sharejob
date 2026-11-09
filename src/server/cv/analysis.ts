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

/**
 * Nén khoảng trắng của JD để tiết kiệm token (giữ xuống dòng có nghĩa).
 * Gộp `"""` (dấu bao JD trong prompt mặc định) để nội dung JD không "đóng" khối JD rồi chèn chỉ dẫn giả.
 */
export function compactJd(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/"{3,}|`{3,}/g, '"')
    .split("\n")
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Dựng đầu vào AI cho phân tích JD - dùng chung cho luồng thật và "Chạy thử" trong admin. */
export async function buildJdAnalysisInput(
  redactedJd: string,
  prompt?: { system: string; content: string; version: number },
) {
  prompt ??= await getActivePrompt("jd_analysis");
  const [fields, templates] = await Promise.all([
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: { order: "asc" },
      select: { slug: true, name: true },
    }),
    db.cvTemplate.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
      select: { slug: true, name: true, manifest: true },
    }),
  ]);
  const input = buildAiSafeInput({
    task: "jd_analysis",
    system: prompt.system,
    user: fillPrompt(prompt.content, {
      jd: compactJd(redactedJd),
      fields: fields.map((f) => `${f.slug}|${f.name}`).join("; "),
      // Mẫu "Theo cấp bậc" không gửi AI (gợi ý cục bộ theo cấp bậc JD) - danh mục ngắn, tiết kiệm token
      templates: templates
        .filter((t) => ((t.manifest ?? {}) as { category?: string }).category !== "level")
        .map((t) => {
          const m = (t.manifest ?? {}) as { category?: string; region?: string };
          return [t.slug, t.name, [m.category, m.region].filter(Boolean).join("/")].filter(Boolean).join("|");
        })
        .join("; "),
    }),
  });
  return { input, fields, templates, prompt };
}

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
  const { input, fields, templates } = await buildJdAnalysisInput(redactedJd, prompt);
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
  // Chỉ gửi TÊN các biến có dữ liệu (không gửi giá trị, không liệt kê biến rỗng để tiết kiệm token)
  const variables = Object.entries(availability)
    .filter(([name, has]) => has && isAllowedVariable(name))
    .map(([name]) => `{{${name}}}`)
    .join(", ");
  const sectionsInfo = template.manifest.sections
    .map((s) => {
      const c = counts[s.key];
      const tail = cfg.shareItemCounts && s.key !== "summary" ? `(${c ?? 0} with data)` : "";
      return `${s.key}≤${s.maxItems}${tail}`;
    })
    .join(", ");
  const templateInfo = [
    `${template.name}, ${template.manifest.columns} col`,
    `sections: ${sectionsInfo}`,
    `summary≤${template.manifest.summaryMaxChars} chars`,
    `photo: ${template.manifest.supportsPhoto ? "yes" : "no"}`,
    `fonts: ${template.tokens.fonts.join("/")}`,
    `density: ${template.tokens.densities.join("/")}`,
    `header: ${template.tokens.headerStyles.join("/")}`,
    `palette: ${template.tokens.palette.join(",")}`,
  ].join("; ");
  const input = buildAiSafeInput({
    task: "cv_blueprint",
    system: prompt.system,
    user: fillPrompt(prompt.content, {
      analysis: JSON.stringify({
        jobTitle: analysis.jobTitle,
        seniority: analysis.seniority,
        language: analysis.language,
        tone: analysis.tone,
        sectionPriority: analysis.sectionPriority,
        criteria: analysis.criteria.map((c) => ({ id: c.id, label: c.label, type: c.type })),
        design: {
          accentColor: analysis.designSuggestion.accentColor,
          fontPairing: analysis.designSuggestion.fontPairing,
          density: analysis.designSuggestion.density,
          showPhoto: analysis.designSuggestion.showPhoto,
          headerStyle: analysis.designSuggestion.headerStyle,
        },
      }),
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
