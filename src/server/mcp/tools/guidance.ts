import "server-only";
import {
  getGuideline,
  getMergedCriteria,
  listTemplates,
  type CriteriaSetInfo,
  type GuidelineMatch,
  type MergedCriteriaResult,
  type MergedCriterion,
} from "@/server/knowledge/query";
import { CRITERIA_SCOPE_LABELS, CRITERION_KIND_LABELS, SECTION_LABELS_VI } from "@/server/knowledge/schema";
import { clip, errorResult, joinList, moreNote, siteUrl, stars, textResult } from "../format";
import {
  askLocationNote,
  companyFooter,
  createCvLink,
  defineTool,
  disclosureSettings,
  joinFooter,
  limitParam,
  locationLabel,
  locationParam,
  provenanceFooter,
  provinceIdOf,
  refParam,
  resolveLocation,
  resolveRef,
  seniorityLabel,
  seniorityParam,
  type ProvenanceEntry,
  type ResolvedLocation,
  type ToolContext,
} from "./shared";

/** Tool hướng dẫn: tiêu chí tuyển dụng, bố cục CV, mẫu CV, checklist. */

/** Mục nguồn gốc cho các bộ tiêu chí đã dùng. */
export function criteriaSetEntries(
  sets: Array<{ title: string; sourceId: string | null; updatedAt: Date; scope?: string }>,
): ProvenanceEntry[] {
  // Tiêu chí riêng của công ty không bao giờ tự xuất bản (cần quyền + xác nhận) → luôn coi là đã duyệt
  return sets.map((s) => ({ label: `Tiêu chí "${s.title}"`, item: s, alwaysReviewed: s.scope === "COMPANY" }));
}

export function formatCriteriaList(items: MergedCriterion[], max: number, detailed = true): string {
  return items
    .slice(0, max)
    .map((c, i) => {
      const src = `${CRITERIA_SCOPE_LABELS[c.source.scope].toLowerCase()} ${c.source.name}${c.source.seniority ? ` (${seniorityLabel(c.source.seniority)})` : ""}${c.source.location ? ` · ${c.source.location}` : ""}`;
      const lines = [
        `${i + 1}. **${c.label}** · ${stars(c.importance)} · ${CRITERION_KIND_LABELS[c.kind]} · nguồn: ${src}`,
      ];
      if (detailed) {
        if (c.description) lines.push(`   ${clip(c.description, 260)}`);
        if (c.keywords.length) lines.push(`   Từ khoá: ${c.keywords.slice(0, 10).join(", ")}`);
        if (c.evidence) lines.push(`   Thể hiện trên CV: ${clip(c.evidence, 220)}`);
      }
      return lines.join("\n");
    })
    .join("\n");
}

/** Danh sách bộ tiêu chí đã dùng, kèm khu vực áp dụng ("Toàn quốc" khi không gắn tỉnh). */
export function criteriaSetLines(sets: CriteriaSetInfo[], max = 8): string {
  return (
    sets
      .slice(0, max)
      .map(
        (x) =>
          `- ${clip(x.title, 100)} · ${CRITERIA_SCOPE_LABELS[x.scope].toLowerCase()} ${x.name} · ${seniorityLabel(x.seniority)} · ${locationLabel(x.location)}`,
      )
      .join("\n") + moreNote(sets.length - max, "")
  );
}

/** Dòng mô tả khu vực đã áp dụng + gợi ý khu vực khác có tiêu chí riêng. */
export function locationLines(loc: ResolvedLocation, merged: Pick<MergedCriteriaResult, "otherLocations">): string {
  const lines: string[] = [];
  if (loc.kind === "province")
    lines.push(`Khu vực: **${loc.name}** - gồm tiêu chí toàn quốc và tiêu chí riêng cho ${loc.name} (nếu có).`);
  else lines.push("Khu vực: **Toàn quốc** (chỉ tiêu chí áp dụng mọi nơi).");
  if (merged.otherLocations.length)
    lines.push(
      `_Có thêm tiêu chí riêng cho: ${merged.otherLocations.slice(0, 10).join(", ")}. Gọi lại với location=<tỉnh/thành> để xem._`,
    );
  return lines.join("\n");
}

export const getHiringCriteriaTool = defineTool({
  inputSchema: {
    role: refParam("Vị trí (slug, tên hoặc tên gọi khác - lấy từ list_roles)").optional(),
    industry: refParam("Ngành (slug hoặc tên - lấy từ list_industries)").optional(),
    company: refParam("Công ty (slug hoặc tên - lấy từ search_companies)").optional(),
    location: locationParam,
    seniority: seniorityParam,
  },
  run: async ({ role, industry, company, location, seniority }, ctx) => {
    if (!role && !industry && !company) {
      return errorResult(
        "Cần ít nhất một trong các tham số role, industry hoặc company.",
        "Gọi list_roles hoặc list_industries để chọn vị trí/ngành, hoặc analyze_jd nếu đã có JD.",
      );
    }
    const [r, f, c, l] = await Promise.all([
      role ? resolveRef("role", role) : null,
      industry ? resolveRef("industry", industry) : null,
      company ? resolveRef("company", company) : null,
      resolveLocation(location),
    ]);
    for (const x of [r, f, c]) if (x && !x.ok) return x.result;
    if (!l.ok) return l.result;
    const loc = l.loc;
    const roleItem = r?.ok ? r.item : null;
    const fieldItem = f?.ok ? f.item : null;
    const companyItem = c?.ok ? c.item : null;
    ctx.recordInterest?.({
      roleIds: [roleItem?.id],
      fieldIds: [fieldItem?.id ?? roleItem?.fieldId],
      companyIds: [companyItem?.id],
      provinceIds: [provinceIdOf(loc)],
      seniorities: [seniority],
    });
    const [merged, disc] = await Promise.all([
      getMergedCriteria({
        roleId: roleItem?.id,
        fieldId: fieldItem?.id,
        companyId: companyItem?.id,
        provinceId: provinceIdOf(loc),
        seniority,
      }),
      disclosureSettings(),
    ]);
    const scope = joinList(
      [
        roleItem && `vị trí ${roleItem.name}`,
        fieldItem && `ngành ${fieldItem.name}`,
        companyItem && `công ty ${companyItem.name}`,
        loc.kind === "province" ? `khu vực ${loc.name}` : null,
        seniority && `cấp ${seniorityLabel(seniority)}`,
      ],
      " · ",
    );
    const ask = askLocationNote(ctx, loc);
    if (!merged.items.length) {
      return textResult(
        joinList(
          [
            ask,
            `Chưa có tiêu chí tuyển dụng đã xuất bản cho ${scope}.`,
            merged.otherLocations.length
              ? `Có tiêu chí riêng cho: ${merged.otherLocations.slice(0, 10).join(", ")} - gọi lại với location tương ứng.`
              : null,
            "Thử bỏ cấp bậc hoặc dùng ngành rộng hơn. Gọi get_cv_checklist để có checklist chung và get_cv_layout để có bố cục CV.",
          ],
          "\n",
        ),
      );
    }
    const MAX = 25;
    const notes = merged.sets
      .filter((s) => s.summary)
      .slice(0, 4)
      .map((s) => `- ${s.title}: ${clip(s.summary, 240)}`);
    const parts = [
      ...(ask ? [`**${ask}**`] : []),
      `## Tiêu chí tuyển dụng · ${scope}`,
      locationLines(loc, merged),
      'Sắp theo mức quan trọng (số sao). Ưu tiên làm nổi bật tiêu chí nhiều sao trên CV; tiêu chí "cần tránh" là điều nhà tuyển dụng đánh giá thấp.',
      formatCriteriaList(merged.items, MAX) + moreNote(merged.items.length - MAX, "Thu hẹp bằng role/seniority."),
      `### Bộ tiêu chí áp dụng\n${criteriaSetLines(merged.sets)}`,
    ];
    if (notes.length) parts.push(`### Ghi chú\n${notes.join("\n")}`);
    if (merged.keywords.length) parts.push(`### Từ khoá nên có trong CV\n${merged.keywords.slice(0, 30).join(", ")}`);
    parts.push(
      "Chỉ dùng dữ kiện thật của người dùng để chứng minh tiêu chí - thiếu thông tin thì hỏi lại, không tự bịa.",
    );
    const prov = provenanceFooter(criteriaSetEntries(merged.sets), disc.autoPublish);
    const companySets = merged.sets.filter((s) => s.scope === "COMPANY");
    return textResult(parts.join("\n\n"), {
      meta: prov.meta,
      footer: joinFooter(
        prov.text,
        companyItem ? companyFooter(ctx, companyItem, [companyItem, ...companySets], disc.reportEmail) : null,
      ),
    });
  },
});

const MATCH_LABELS: Record<GuidelineMatch, string> = {
  role_seniority: "theo vị trí và cấp bậc",
  role: "theo vị trí",
  field_seniority: "theo ngành và cấp bậc",
  field: "theo ngành",
  role_other: "theo vị trí (cấp bậc khác - điều chỉnh độ dài cho phù hợp)",
  field_other: "theo ngành (cấp bậc khác - điều chỉnh độ dài cho phù hợp)",
  default: "mặc định",
};

async function templateLines(slugs: string[], ctx: ToolContext): Promise<string[]> {
  if (!slugs.length) return [];
  const templates = await listTemplates();
  return slugs
    .map((slug) => templates.find((t) => t.slug === slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .map(
      (t) =>
        `- ${t.name} (\`${t.slug}\`)${ctx.linkBack ? ` · xem trước: ${siteUrl(ctx.baseUrl, `/api/mau-cv/${t.id}/xem-truoc`)}` : ""}`,
    );
}

export const getCvLayoutTool = defineTool({
  inputSchema: {
    role: refParam("Vị trí (slug hoặc tên)").optional(),
    industry: refParam("Ngành (slug hoặc tên)").optional(),
    location: locationParam,
    seniority: seniorityParam,
  },
  run: async ({ role, industry, location, seniority }, ctx) => {
    const [r, f, l] = await Promise.all([
      role ? resolveRef("role", role) : null,
      industry ? resolveRef("industry", industry) : null,
      resolveLocation(location),
    ]);
    if (r && !r.ok) return r.result;
    if (f && !f.ok) return f.result;
    if (!l.ok) return l.result;
    const loc = l.loc;
    const roleItem = r?.ok ? r.item : null;
    const fieldItem = f?.ok ? f.item : null;
    ctx.recordInterest?.({
      roleIds: [roleItem?.id],
      fieldIds: [fieldItem?.id ?? roleItem?.fieldId],
      provinceIds: [provinceIdOf(loc)],
      seniorities: [seniority],
    });
    const [{ guideline: gl, matchedBy, isDefault }, disc] = await Promise.all([
      getGuideline({ roleId: roleItem?.id, fieldId: fieldItem?.id, seniority }),
      disclosureSettings(),
    ]);
    const target = joinList(
      [
        roleItem?.name,
        fieldItem && `ngành ${fieldItem.name}`,
        loc.kind === "province" ? `khu vực ${loc.name}` : null,
        seniority && `cấp ${seniorityLabel(seniority)}`,
      ],
      " · ",
    );
    const ask = askLocationNote(ctx, loc);
    const parts = [...(ask ? [`**${ask}**`] : []), `## ${gl.title}${target ? ` · ${target}` : ""}`];
    parts.push(
      isDefault
        ? `_Bố cục mặc định - kho tri thức chưa có bố cục riêng${target ? ` cho ${target}` : ""}._`
        : `_Bố cục ${MATCH_LABELS[matchedBy]}${gl.seniority ? ` (${seniorityLabel(gl.seniority)})` : ""}._`,
    );
    if (gl.summary) parts.push(clip(gl.summary, 600));
    parts.push(`Độ dài khuyến nghị: ${gl.pages} trang.`);
    parts.push(
      `### Thứ tự mục\n${gl.sections
        .map((s, i) => {
          const label = s.label || SECTION_LABELS_VI[s.key];
          const flags = joinList(
            [s.required ? "bắt buộc" : "tuỳ chọn", s.maxItems ? `tối đa ${s.maxItems} mục` : null],
            ", ",
          );
          return `${i + 1}. **${label}** (${flags})${s.tips ? ` - ${clip(s.tips, 240)}` : ""}`;
        })
        .join("\n")}`,
    );
    if (gl.tips.length)
      parts.push(
        `### Mẹo\n${gl.tips
          .slice(0, 12)
          .map((t) => `- ${clip(t, 240)}`)
          .join("\n")}`,
      );
    if (gl.pitfalls.length)
      parts.push(
        `### Lỗi cần tránh\n${gl.pitfalls
          .slice(0, 12)
          .map((t) => `- ${clip(t, 240)}`)
          .join("\n")}`,
      );
    if (gl.sampleLines.length)
      parts.push(
        `### Câu mẫu (chỉ điền {{...}} bằng dữ kiện thật của người dùng)\n${gl.sampleLines
          .slice(0, 10)
          .map((t) => `- ${clip(t, 240)}`)
          .join("\n")}`,
      );
    const tpl = await templateLines(gl.templateSlugs, ctx);
    if (tpl.length) parts.push(`### Mẫu CV gợi ý\n${tpl.join("\n")}`);
    else parts.push("Xem mẫu CV có sẵn: gọi list_cv_templates.");
    const prov = isDefault
      ? { text: "", meta: undefined }
      : provenanceFooter([{ label: `Bố cục "${gl.title}"`, item: gl }], disc.autoPublish);
    return textResult(parts.join("\n\n") + createCvLink(ctx), { meta: prov.meta, footer: prov.text });
  },
});

export const listCvTemplatesTool = defineTool({
  inputSchema: { limit: limitParam(20, 50) },
  run: async ({ limit }, ctx) => {
    const templates = await listTemplates();
    if (!templates.length) return textResult("Hệ thống chưa có mẫu CV nào đang bật.");
    const lines = templates.slice(0, limit).map((t) => {
      const preview = ctx.linkBack ? `\n  Xem trước: ${siteUrl(ctx.baseUrl, `/api/mau-cv/${t.id}/xem-truoc`)}` : "";
      return `- **${t.name}** (\`${t.slug}\`)${t.description ? ` - ${clip(t.description, 200)}` : ""}${preview}`;
    });
    const note = ctx.linkBack ? "\n\n_Link xem trước cần đăng nhập tài khoản trên site._" : "";
    return textResult(
      `## Mẫu CV (${templates.length})\n${lines.join("\n")}${moreNote(templates.length - limit, "Tăng limit để xem thêm.")}${note}${createCvLink(ctx)}`,
    );
  },
});

/** Checklist chung - rà CV trước khi nộp. */
export const GENERAL_CHECKLIST: Array<{ group: string; items: string[] }> = [
  {
    group: "Nội dung",
    items: [
      "Tóm tắt 2-3 câu, nêu đúng vị trí ứng tuyển và thế mạnh liên quan JD.",
      "Mỗi kinh nghiệm bắt đầu bằng động từ mạnh (xây dựng, triển khai, tối ưu, dẫn dắt...) và có kết quả cụ thể.",
      "Số liệu là số thật (doanh số, %, thời gian, quy mô) - không ước đoán, không phóng đại.",
      "Có các từ khoá quan trọng trong JD (kỹ năng, công cụ, chứng chỉ) ở Tóm tắt, Kinh nghiệm, Kỹ năng.",
      "Chỉ giữ thông tin liên quan vị trí; bỏ kinh nghiệm quá cũ hoặc không liên quan.",
    ],
  },
  {
    group: "Bố cục & độ dài",
    items: [
      "1 trang cho thực tập/fresher/junior; tối đa 2 trang cho senior trở lên.",
      "Thứ tự mục hợp lý: kinh nghiệm trước học vấn (người mới ra trường: học vấn, dự án lên trước).",
      "Mốc thời gian nhất quán (cùng định dạng tháng/năm), mới nhất lên đầu, không có khoảng trống khó giải thích.",
      "Bố cục rõ ràng, font dễ đọc, không lạm dụng màu/biểu đồ kỹ năng để hệ thống lọc CV (ATS) đọc được.",
    ],
  },
  {
    group: "Hình thức",
    items: [
      "Không lỗi chính tả, viết hoa đúng tên công nghệ/công ty (JavaScript, PostgreSQL, Shopee...).",
      "Gửi file PDF; tên file rõ ràng, vd: HoTen_ViTri_CV.pdf.",
      "Email chuyên nghiệp (họ tên), số điện thoại đúng; link LinkedIn/portfolio nếu có.",
      "Ảnh chân dung là tuỳ chọn - nếu dùng, chọn ảnh rõ mặt, phông nền đơn giản.",
    ],
  },
  {
    group: "Thông tin cá nhân",
    items: [
      "Không ghi thông tin nhạy cảm không cần thiết: số CCCD/CMND, tình trạng hôn nhân, tôn giáo, sức khoẻ, địa chỉ chi tiết.",
      "Người tham chiếu: chỉ ghi khi được họ đồng ý.",
    ],
  },
];

export const getCvChecklistTool = defineTool({
  inputSchema: {
    role: refParam("Vị trí (slug hoặc tên) để thêm lưu ý riêng").optional(),
    seniority: seniorityParam,
  },
  run: async ({ role, seniority }, ctx) => {
    const parts = ["## Checklist rà CV trước khi nộp"];
    for (const g of GENERAL_CHECKLIST) parts.push(`### ${g.group}\n${g.items.map((i) => `- [ ] ${i}`).join("\n")}`);
    let prov: { text: string; meta: Record<string, unknown> | undefined } = { text: "", meta: undefined };
    if (role) {
      const r = await resolveRef("role", role);
      if (!r.ok) return r.result;
      const [{ guideline: gl, isDefault }, merged, disc] = await Promise.all([
        getGuideline({ roleId: r.item.id, seniority }),
        getMergedCriteria({ roleId: r.item.id, seniority }),
        disclosureSettings(),
      ]);
      prov = provenanceFooter(
        [...(isDefault ? [] : [{ label: `Bố cục "${gl.title}"`, item: gl }]), ...criteriaSetEntries(merged.sets)],
        disc.autoPublish,
      );
      const roleLines: string[] = [];
      if (!isDefault) {
        for (const t of gl.pitfalls.slice(0, 8)) roleLines.push(`- [ ] Tránh: ${clip(t, 220)}`);
        for (const t of gl.tips.slice(0, 8)) roleLines.push(`- [ ] ${clip(t, 220)}`);
      }
      const must = merged.items.filter((c) => c.kind === "must" && c.importance >= 4).slice(0, 8);
      for (const c of must) roleLines.push(`- [ ] Thể hiện rõ: **${c.label}** · ${stars(c.importance)}`);
      const redflags = merged.items.filter((c) => c.kind === "redflag").slice(0, 5);
      for (const c of redflags) roleLines.push(`- [ ] Không mắc: ${c.label}`);
      parts.push(
        roleLines.length
          ? `### Riêng cho vị trí ${r.item.name}${seniority ? ` (${seniorityLabel(seniority)})` : ""}\n${roleLines.join("\n")}`
          : `_Chưa có lưu ý riêng cho vị trí ${r.item.name}. Dùng get_hiring_criteria nếu có tiêu chí ngành._`,
      );
    } else {
      parts.push("_Thêm role để có lưu ý riêng theo vị trí._");
    }
    return textResult(parts.join("\n\n") + createCvLink(ctx), { meta: prov.meta, footer: prov.text });
  },
});

/** Dùng cho analyze_jd: tham số dạng chuỗi gọn để gợi ý bước tiếp. */
export const nextStepArgs = (o: Record<string, string | null | undefined>) =>
  joinList(
    Object.entries(o).map(([k, v]) => (v ? `${k}="${v}"` : null)),
    ", ",
  );
