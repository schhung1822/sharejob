import "server-only";
import { z } from "zod";
import { redactText } from "@/lib/redact";
import { confidenceLabel, matchJd } from "@/server/knowledge/jd-match";
import { getMergedCriteria, knowledgeForJd } from "@/server/knowledge/query";
import { getSetting } from "@/server/settings";
import { formatPercent } from "@/lib/format";
import { errorResult, joinList, textResult } from "../format";
import { criteriaSetEntries, formatCriteriaList, nextStepArgs } from "./guidance";
import {
  createCvLink,
  defineTool,
  disclosureSettings,
  provenanceFooter,
  seniorityLabel,
  type ProvenanceEntry,
} from "./shared";

/**
 * analyze_jd: so khớp JD với kho tri thức hoàn toàn LOCAL.
 * - Redact ngay khi nhận; KHÔNG gọi AI, KHÔNG lưu, KHÔNG log nội dung JD.
 */

/** Giới hạn cứng của tham số (giới hạn thật lấy từ ai.maxJdChars). */
const HARD_MAX_JD = 100_000;

export const analyzeJdTool = defineTool({
  inputSchema: {
    jd: z
      .string()
      .min(1)
      .max(HARD_MAX_JD)
      .describe("Toàn văn mô tả công việc (JD). Không đưa thông tin cá nhân của người dùng (CV, SĐT, email) vào đây."),
  },
  run: async ({ jd }, ctx) => {
    const ai = await getSetting("ai");
    const raw = jd.trim();
    if (raw.length < 30) {
      return errorResult("JD quá ngắn để phân tích. Gửi toàn văn mô tả công việc (tiêu đề, yêu cầu, quyền lợi).");
    }
    const truncated = raw.length > ai.maxJdChars;
    const text = redactText(truncated ? raw.slice(0, ai.maxJdChars) : raw);

    const kb = await knowledgeForJd();
    const m = matchJd(text, kb);
    const top = m.roles[0];
    const company = m.companies[0];
    const seniority = m.seniority?.level ?? null;

    const parts = ["## Phân tích JD (so khớp với kho tri thức, không dùng AI)"];
    if (truncated) parts.push(`_JD dài hơn ${ai.maxJdChars} ký tự - chỉ phân tích phần đầu._`);

    const summary: Array<string | null> = [];
    if (top) {
      const others = m.roles.slice(1).map((x) => `${x.role.name} (\`${x.role.slug}\`, ${formatPercent(x.confidence)})`);
      summary.push(
        `- Vị trí phù hợp nhất: **${top.role.name}** (\`${top.role.slug}\`) · độ tin cậy ${confidenceLabel(top.confidence)} (${formatPercent(top.confidence)})`,
        others.length ? `- Khả năng khác: ${others.join(", ")}` : null,
        m.field ? `- Ngành: **${m.field.field.name}** (\`${m.field.field.slug}\`)` : null,
      );
    } else {
      summary.push(
        `- Chưa khớp vị trí nào trong kho tri thức.${m.field ? ` Ngành gần nhất: **${m.field.field.name}** (\`${m.field.field.slug}\`).` : ""} Gọi list_roles (có thể kèm query) để tự chọn vị trí gần nhất.`,
      );
    }
    summary.push(
      m.seniority
        ? `- Cấp bậc đoán được: **${seniorityLabel(m.seniority.level)}** (\`${m.seniority.level}\`) - ${m.seniority.reason}`
        : "- Cấp bậc: chưa xác định được từ JD (hỏi người dùng nếu cần).",
      m.companies.length
        ? `- Công ty có hồ sơ trong kho: ${m.companies.map((c) => `**${c.name}** (\`${c.slug}\`)`).join(", ")} - gọi get_company_profile để xem văn hoá, quy trình tuyển.`
        : null,
    );
    parts.push(joinList(summary, "\n"));

    const provenance: ProvenanceEntry[] = [];
    if (top || m.field || company) {
      const merged = await getMergedCriteria({
        roleId: top?.role.id,
        fieldId: top ? undefined : m.field?.field.id,
        companyId: company?.id,
        seniority,
      });
      if (merged.items.length) {
        provenance.push(...criteriaSetEntries(merged.sets));
        parts.push(
          `### Tiêu chí liên quan (top ${Math.min(10, merged.items.length)} theo số sao)\n${formatCriteriaList(merged.items, 10, false)}`,
        );
      }
    }

    if (m.keywords.length) parts.push(`### Từ khoá JD nên có trong CV\n${m.keywords.join(", ")}`);
    if (m.tools.length) parts.push(`### Công cụ / kỹ năng nhắc trong JD\n${m.tools.join(", ")}`);
    if (!m.keywords.length && !m.tools.length) parts.push("_Không nhận ra từ khoá kỹ năng/công cụ cụ thể trong JD._");

    const args = nextStepArgs({
      role: top?.role.slug,
      industry: top ? undefined : m.field?.field.slug,
      company: company?.slug,
      seniority: seniority ?? undefined,
    });
    if (args && (top || m.field || company)) {
      parts.push(
        `### Bước tiếp theo\n- get_hiring_criteria(${args})\n- get_cv_layout(${nextStepArgs({ role: top?.role.slug, industry: top ? undefined : m.field?.field.slug, seniority: seniority ?? undefined })})\n- get_cv_checklist${top ? `(role="${top.role.slug}")` : ""}`,
      );
    }
    parts.push("_JD không được lưu lại. Chỉ dùng dữ kiện thật của người dùng khi sửa CV._");
    const prov = provenanceFooter(provenance, (await disclosureSettings()).autoPublish);
    return textResult(parts.join("\n\n") + createCvLink(ctx), { meta: prov.meta, footer: prov.text });
  },
});
