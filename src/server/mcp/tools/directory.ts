import "server-only";
import { z } from "zod";
import {
  getMergedCriteria,
  getCompanyProfile,
  listIndustries,
  listRoles,
  searchCompanies,
} from "@/server/knowledge/query";
import { clip, clipBlock, errorResult, joinList, moreNote, safeHttpUrl, stars, textResult } from "../format";
import {
  companyFooter,
  defineTool,
  disclosureSettings,
  joinFooter,
  limitParam,
  locationParam,
  provenanceFooter,
  provenanceMark,
  provinceIdOf,
  refParam,
  resolveLocation,
  resolveRef,
  seniorityLabel,
} from "./shared";
import { CRITERION_KIND_LABELS, SENIORITY_LABELS } from "@/server/knowledge/schema";

/** Tool tra cứu danh mục: ngành, vị trí, công ty. */

export const listIndustriesTool = defineTool({
  inputSchema: {},
  run: async () => {
    const { items, hasKnowledge } = await listIndustries();
    if (!items.length) {
      return textResult(
        "Hệ thống chưa có ngành nào. Bạn vẫn có thể dùng get_cv_layout (bố cục mặc định) và get_cv_checklist.",
      );
    }
    const lines = items.slice(0, 80).map((f) => {
      const counts = hasKnowledge
        ? ` · ${f.roles} vị trí · ${f.companies} công ty · ${f.criteria} bộ tiêu chí · ${f.guidelines} bố cục CV`
        : "";
      return `- **${f.name}** (\`${f.slug}\`)${counts}`;
    });
    const head = hasKnowledge
      ? `## Ngành có tri thức tuyển dụng (${items.length})`
      : "## Ngành trong hệ thống\n_Kho tri thức chưa có dữ liệu đã xuất bản. Bạn vẫn có thể dùng get_cv_layout (bố cục mặc định) và get_cv_checklist._";
    return textResult(
      `${head}\n${lines.join("\n")}${moreNote(items.length - 80, "")}\n\nTiếp theo: gọi list_roles với industry=<slug> để xem vị trí.`,
    );
  },
});

export const listRolesTool = defineTool({
  inputSchema: {
    industry: refParam("Ngành (slug hoặc tên, lấy từ list_industries)").optional(),
    query: z.string().trim().max(120).optional().describe("Từ khoá tên vị trí, vd: kế toán, backend, marketing"),
    limit: limitParam(30, 100),
  },
  run: async ({ industry, query, limit }, ctx) => {
    let fieldId: string | undefined;
    let fieldName = "";
    if (industry) {
      const r = await resolveRef("industry", industry);
      if (!r.ok) return r.result;
      fieldId = r.item.id;
      fieldName = r.item.name;
      ctx.recordInterest?.({ fieldIds: [fieldId] });
    }
    const [{ items, total }, disc] = await Promise.all([listRoles({ fieldId, query, limit }), disclosureSettings()]);
    const scope = joinList([fieldName && `ngành ${fieldName}`, query && `từ khoá "${clip(query, 60)}"`], " · ");
    if (!items.length) {
      return textResult(
        `Chưa có vị trí nào đã xuất bản${scope ? ` cho ${scope}` : ""}.\nThử từ khoá khác, bỏ bớt điều kiện, hoặc gọi list_industries để xem ngành có dữ liệu. Có thể dùng get_cv_layout với industry để lấy bố cục CV.`,
      );
    }
    const lines = items.map((r) => {
      const levels = r.levels.length ? ` · cấp: ${r.levels.map((l) => SENIORITY_LABELS[l]).join(", ")}` : "";
      const aliases = r.aliases.length ? ` · tên khác: ${clip(r.aliases.join(", "), 120)}` : "";
      const summary = r.summary ? `\n  ${clip(r.summary, 180)}` : "";
      return `- **${r.name}** (\`${r.slug}\`) · ngành ${r.fieldName}${levels}${aliases}${provenanceMark(r, disc.autoPublish)}${summary}`;
    });
    const prov = provenanceFooter(
      items.map((r) => ({ label: r.name, item: r })),
      disc.autoPublish,
    );
    return textResult(
      `## Vị trí${scope ? ` · ${scope}` : ""} (${total})\n${lines.join("\n")}${moreNote(total - items.length, "Thu hẹp bằng industry hoặc query, hoặc tăng limit.")}\n\nTiếp theo: get_hiring_criteria và get_cv_layout với role=<slug>.`,
      { meta: prov.meta },
    );
  },
});

export const searchCompaniesTool = defineTool({
  inputSchema: {
    query: z.string().trim().max(160).optional().describe("Tên công ty hoặc một phần tên"),
    industry: refParam("Ngành (slug hoặc tên)").optional(),
    location: locationParam,
    limit: limitParam(20, 50),
  },
  run: async ({ query, industry, location, limit }, ctx) => {
    let fieldId: string | undefined;
    if (industry) {
      const r = await resolveRef("industry", industry);
      if (!r.ok) return r.result;
      fieldId = r.item.id;
    }
    const l = await resolveLocation(location);
    if (!l.ok) return l.result;
    const provinceId = provinceIdOf(l.loc);
    // Chỉ ghi nhận bộ lọc đã phân giải thành thực thể (không ghi từ khoá tìm kiếm)
    if (fieldId || provinceId) ctx.recordInterest?.({ fieldIds: [fieldId], provinceIds: [provinceId] });
    const [{ items, total, totalInKb }, disc] = await Promise.all([
      searchCompanies({ fieldId, provinceId, query, limit }),
      disclosureSettings(),
    ]);
    if (!items.length) {
      return textResult(
        totalInKb
          ? `Không tìm thấy công ty khớp điều kiện${l.loc.kind === "province" ? ` có nơi làm việc tại ${l.loc.name}` : ""}. Kho hiện có ${totalInKb} công ty - thử tên ngắn hơn hoặc bỏ điều kiện ngành/khu vực.`
          : "Kho tri thức chưa có hồ sơ công ty nào. Dùng get_hiring_criteria theo vị trí/ngành thay thế.",
      );
    }
    const lines = items.map((c) => {
      const meta = joinList(
        [
          c.fieldName && `ngành ${c.fieldName}`,
          c.provinces.length ? `nơi làm việc: ${clip(c.provinces.join(", "), 120)}` : null,
          c.size && `quy mô ${c.size}`,
          safeHttpUrl(c.website),
        ],
        " · ",
      );
      const overview = c.overview ? `\n  ${clip(c.overview, 180)}` : "";
      return `- **${c.name}** (\`${c.slug}\`)${meta ? ` · ${meta}` : ""}${provenanceMark(c, disc.autoPublish, true)}${overview}`;
    });
    const prov = provenanceFooter(
      items.map((c) => ({ label: c.name, item: c, alwaysReviewed: true })),
      disc.autoPublish,
    );
    return textResult(
      `## Công ty${l.loc.kind === "province" ? ` · nơi làm việc ${l.loc.name}` : ""} (${total})\n${lines.join("\n")}${moreNote(total - items.length, "Thu hẹp bằng query, industry hoặc location.")}\n\nTiếp theo: get_company_profile với company=<slug>.`,
      {
        meta: prov.meta,
        footer: `_Thông tin công ty là tài liệu tham khảo do ${ctx.siteName} tổng hợp, không phải thông tin chính thức của doanh nghiệp. Xem chú thích đầy đủ trong get_company_profile._`,
      },
    );
  },
});

export const getCompanyProfileTool = defineTool({
  inputSchema: {
    company: refParam("Tên, tên gọi khác hoặc slug công ty (lấy từ search_companies)"),
    location: locationParam,
  },
  run: async ({ company, location }, ctx) => {
    const [r, l] = await Promise.all([resolveRef("company", company), resolveLocation(location)]);
    if (!r.ok) return r.result;
    if (!l.ok) return l.result;
    const provinceId = provinceIdOf(l.loc);
    ctx.recordInterest?.({ companyIds: [r.item.id], provinceIds: [provinceId] });
    const [profile, disc, criteria] = await Promise.all([
      getCompanyProfile(r.item.id),
      disclosureSettings(),
      getMergedCriteria({ companyId: r.item.id, provinceId }),
    ]);
    if (!profile)
      return errorResult("Hồ sơ công ty này chưa được xuất bản.", "Gọi search_companies để tìm công ty khác.");
    const companyOnly = criteria.items.filter((c) => c.source.scope === "COMPANY");
    const parts: string[] = [`## ${profile.name}`];
    const meta = joinList(
      [
        profile.fieldName && `Ngành: ${profile.fieldName}`,
        profile.provinces.length ? `Nơi làm việc: ${profile.provinces.join(", ")}` : null,
        profile.size && `Quy mô: ${profile.size}`,
        safeHttpUrl(profile.website) && `Website: ${safeHttpUrl(profile.website)}`,
        profile.aliases.length ? `Tên khác: ${profile.aliases.join(", ")}` : null,
      ],
      " · ",
    );
    if (meta) parts.push(meta);
    const section = (title: string, body: string | null) => {
      if (body?.trim()) parts.push(`### ${title}\n${clipBlock(body, 1200)}`);
    };
    section("Tổng quan", profile.overview);
    section("Văn hoá", profile.culture);
    section("Quy trình tuyển dụng", profile.hiringProcess);
    section("Lưu ý khi ứng tuyển", profile.notes);
    if (companyOnly.length) {
      const lines = companyOnly.slice(0, 12).map((c) => {
        const level = `${c.source.seniority ? ` · ${seniorityLabel(c.source.seniority)}` : ""}${c.source.location ? ` · ${c.source.location}` : ""}`;
        return `- **${c.label}** · ${stars(c.importance)} · ${CRITERION_KIND_LABELS[c.kind]}${level}${c.description ? `\n  ${clip(c.description, 200)}` : ""}`;
      });
      parts.push(
        `### Tiêu chí riêng của công ty${l.loc.kind === "province" ? ` (toàn quốc + ${l.loc.name})` : ""}\n${lines.join("\n")}${moreNote(companyOnly.length - 12, "Gọi get_hiring_criteria với company (và role) để xem đầy đủ.")}`,
      );
    }
    if (criteria.otherLocations.length)
      parts.push(
        `_Công ty có tiêu chí riêng theo khu vực: ${criteria.otherLocations.slice(0, 10).join(", ")}. Gọi lại với location=<tỉnh/thành> để xem._`,
      );
    if (disc.showSources && profile.sources.length) {
      parts.push(
        `### Nguồn tham khảo\n${profile.sources
          .map((s) => {
            const url = safeHttpUrl(s.url);
            return `- ${clip(s.label, 120)}${url ? `: ${url}` : ""}`;
          })
          .join("\n")}`,
      );
    }
    if (parts.length <= 2) parts.push("_Hồ sơ công ty chưa có nội dung chi tiết._");
    parts.push(
      `Tiếp theo: get_hiring_criteria với company="${profile.slug}" và role=<vị trí> để có tiêu chí gộp ngành → vị trí → công ty.`,
    );
    const companySets = criteria.sets.filter((x) => x.scope === "COMPANY");
    const prov = provenanceFooter(
      [
        { label: `Hồ sơ ${profile.name}`, item: profile, alwaysReviewed: true },
        ...companySets.map((x) => ({ label: `Tiêu chí "${x.title}"`, item: x, alwaysReviewed: true })),
      ],
      disc.autoPublish,
    );
    return textResult(parts.join("\n\n"), {
      meta: prov.meta,
      footer: joinFooter(prov.text, companyFooter(ctx, profile, [profile, ...companySets], disc.reportEmail)),
    });
  },
});
