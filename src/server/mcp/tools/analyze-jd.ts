import "server-only";
import { z } from "zod";
import { redactText } from "@/lib/redact";
import { confidenceLabel, detectJdProvinces, matchJd } from "@/server/knowledge/jd-match";
import { getMergedCriteria, knowledgeForJd } from "@/server/knowledge/query";
import { getSetting } from "@/server/settings";
import { formatPercent } from "@/lib/format";
import { errorResult, joinList, textResult } from "../format";
import { criteriaSetEntries, formatCriteriaList, nextStepArgs } from "./guidance";
import {
  askLocationNote,
  createCvLink,
  defineTool,
  disclosureSettings,
  locationParam,
  provenanceFooter,
  provinceIdOf,
  resolveLocation,
  seniorityLabel,
  type ProvenanceEntry,
  type ResolvedLocation,
} from "./shared";

/**
 * analyze_jd: so khớp JD với kho tri thức hoàn toàn LOCAL.
 * - Redact ngay khi nhận; KHÔNG gọi AI, KHÔNG lưu, KHÔNG log nội dung JD.
 */

/** Giới hạn cứng của tham số (giới hạn thật lấy từ ai.maxJdChars). */
const HARD_MAX_JD = 100_000;

/** Ngưỡng độ tin cậy vị trí để ghi nhận nhu cầu tìm việc (tránh ghi vị trí đoán sai). */
export const INTEREST_ROLE_CONFIDENCE = 0.3;

export const analyzeJdTool = defineTool({
  inputSchema: {
    jd: z
      .string()
      .min(1)
      .max(HARD_MAX_JD)
      .describe("Toàn văn mô tả công việc (JD). Không đưa thông tin cá nhân của người dùng (CV, SĐT, email) vào đây."),
    location: locationParam,
  },
  run: async ({ jd, location }, ctx) => {
    const ai = await getSetting("ai");
    const raw = jd.trim();
    if (raw.length < 30) {
      return errorResult("JD quá ngắn để phân tích. Gửi toàn văn mô tả công việc (tiêu đề, yêu cầu, quyền lợi).");
    }
    const truncated = raw.length > ai.maxJdChars;
    const text = redactText(truncated ? raw.slice(0, ai.maxJdChars) : raw);

    const l = await resolveLocation(location);
    if (!l.ok) return l.result;
    const kb = await knowledgeForJd();
    const m = matchJd(text, kb);
    const top = m.roles[0];
    const company = m.companies[0];
    const seniority = m.seniority?.level ?? null;
    // Khu vực: người dùng nói rõ (location) > nêu trong JD (ưu tiên sau "địa điểm / nơi làm việc")
    const places = detectJdProvinces(text, kb.provinces);
    const fromJd = places[0];
    const loc: ResolvedLocation =
      l.loc.kind !== "unknown"
        ? l.loc
        : fromJd
          ? { kind: "province", id: fromJd.province.id, name: fromJd.province.name, isRemote: fromJd.province.isRemote }
          : { kind: "unknown" };

    // Nhu cầu tìm việc: chỉ thực thể đủ tin cậy (không ghi nội dung JD). KHÔNG ghi công ty từ JD - lộ việc
    // "đang ứng tuyển công ty X" (người dùng tự tra get_company_profile thì mới ghi).
    const confidentRole = top && top.confidence >= INTEREST_ROLE_CONFIDENCE ? top.role : null;
    const jdProvinces = places.filter((p) => p.cue || places.length === 1).slice(0, 2);
    ctx.recordInterest?.({
      roleIds: [confidentRole?.id],
      fieldIds: [confidentRole ? confidentRole.fieldId : m.field && m.field.score >= 3 ? m.field.field.id : null],
      provinceIds: l.loc.kind === "province" ? [l.loc.id] : jdProvinces.map((p) => p.province.id),
      seniorities: [seniority],
    });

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
      l.loc.kind === "province"
        ? `- Khu vực làm việc: **${l.loc.name}** (theo người dùng)`
        : l.loc.kind === "nationwide"
          ? "- Khu vực làm việc: Toàn quốc (theo người dùng)"
          : places.length
            ? `- Khu vực làm việc nêu trong JD: ${places.map((p) => `**${p.province.name}**`).join(", ")}${places.length > 1 ? ` - tiêu chí bên dưới theo ${places[0].province.name}` : ""}`
            : "- Khu vực làm việc: JD không ghi rõ.",
    );
    parts.push(joinList(summary, "\n"));

    const provenance: ProvenanceEntry[] = [];
    if (top || m.field || company) {
      const merged = await getMergedCriteria({
        roleId: top?.role.id,
        fieldId: top ? undefined : m.field?.field.id,
        companyId: company?.id,
        provinceId: provinceIdOf(loc),
        seniority,
      });
      if (merged.items.length) {
        const ask = askLocationNote(ctx, loc);
        if (ask) parts.splice(1, 0, `**${ask}**`);
        provenance.push(...criteriaSetEntries(merged.sets));
        parts.push(
          `### Tiêu chí liên quan (top ${Math.min(10, merged.items.length)} theo số sao)\n${formatCriteriaList(merged.items, 10, false)}`,
        );
      }
    }

    if (m.keywords.length) parts.push(`### Từ khoá JD nên có trong CV\n${m.keywords.join(", ")}`);
    if (m.tools.length) parts.push(`### Công cụ / kỹ năng nhắc trong JD\n${m.tools.join(", ")}`);
    if (!m.keywords.length && !m.tools.length) parts.push("_Không nhận ra từ khoá kỹ năng/công cụ cụ thể trong JD._");

    const locationArg = loc.kind === "province" ? loc.name : loc.kind === "nationwide" ? "Toàn quốc" : undefined;
    const args = nextStepArgs({
      role: top?.role.slug,
      industry: top ? undefined : m.field?.field.slug,
      company: company?.slug,
      location: locationArg,
      seniority: seniority ?? undefined,
    });
    if (args && (top || m.field || company)) {
      parts.push(
        `### Bước tiếp theo\n- get_hiring_criteria(${args})\n- get_cv_layout(${nextStepArgs({ role: top?.role.slug, industry: top ? undefined : m.field?.field.slug, location: locationArg, seniority: seniority ?? undefined })})\n- get_cv_checklist${top ? `(role="${top.role.slug}")` : ""}`,
      );
    }
    parts.push("_JD không được lưu lại. Chỉ dùng dữ kiện thật của người dùng khi sửa CV._");
    const prov = provenanceFooter(provenance, (await disclosureSettings()).autoPublish);
    return textResult(parts.join("\n\n") + createCvLink(ctx), { meta: prov.meta, footer: prov.text });
  },
});
