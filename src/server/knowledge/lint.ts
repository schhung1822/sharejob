/**
 * Kiểm tra nhẹ cho câu mẫu bố cục CV (`CvGuideline.sampleLines`).
 * File thuần (không "server-only") để form Admin hiển thị cảnh báo ngay khi gõ.
 *
 * Câu mẫu chỉ nên là khung có chỗ trống `{{bien}}` - không chứa dữ kiện cụ thể
 * (số liệu, năm, tên riêng) vì AI của người dùng có thể chép nguyên câu vào CV (CLAUDE.md §0.2).
 * Hàm chỉ cảnh báo, không chặn lưu.
 */

export type SampleLineWarningCode =
  "no_placeholder" | "bad_placeholder" | "percent" | "year" | "number" | "proper_noun";

export type SampleLineWarning = { code: SampleLineWarningCode; message: string };

const PLACEHOLDER = /\{\{\s*[\p{L}\w.]+\s*\}\}/gu;

export function lintSampleLine(line: string): SampleLineWarning[] {
  const text = line.trim();
  if (!text) return [];
  const out: SampleLineWarning[] = [];
  const placeholders = text.match(PLACEHOLDER) ?? [];
  const rest = text.replace(PLACEHOLDER, " ");

  if (/\{|\}/.test(rest)) {
    out.push({ code: "bad_placeholder", message: "Chỗ trống viết chưa đúng - dùng dạng {{ten_bien}}." });
  } else if (!placeholders.length) {
    out.push({ code: "no_placeholder", message: "Chưa có chỗ trống {{bien}} - câu dễ bị chép nguyên vào CV." });
  }

  if (/\d+([.,]\d+)?\s*%/.test(rest)) {
    out.push({ code: "percent", message: "Có số phần trăm cụ thể - thay bằng chỗ trống như {{ket_qua}}." });
  }
  if (/\b(19|20)\d{2}\b/.test(rest)) {
    out.push({ code: "year", message: "Có năm cụ thể - thay bằng chỗ trống như {{thoi_gian}}." });
  }
  const restNoPercentYear = rest.replace(/\d+([.,]\d+)?\s*%/g, " ").replace(/\b(19|20)\d{2}\b/g, " ");
  if (/\d/.test(restNoPercentYear)) {
    out.push({ code: "number", message: "Có con số cụ thể - thay bằng chỗ trống như {{so_lieu}}." });
  }
  // 2+ từ viết hoa chữ cái đầu liên tiếp: thường là tên riêng (công ty, trường, sản phẩm).
  if (/(?:^|[^\p{L}])\p{Lu}[\p{L}&.-]*(?:\s+\p{Lu}[\p{L}&.-]*)+/u.test(rest)) {
    out.push({ code: "proper_noun", message: "Có thể chứa tên riêng - kiểm tra lại, nên thay bằng chỗ trống." });
  }
  return out;
}

/** Cảnh báo cho nhiều câu: trả về theo chỉ số dòng, bỏ dòng không có cảnh báo. */
export function lintSampleLines(lines: string[]): Array<{ index: number; warnings: SampleLineWarning[] }> {
  return lines.map((l, index) => ({ index, warnings: lintSampleLine(l) })).filter((r) => r.warnings.length > 0);
}

/* =====================================================================
 * Quy tắc pháp lý cho nội dung xuất bản (thông tin về doanh nghiệp có thật, tiêu chí tuyển dụng).
 * Dùng chung cho Admin CRUD, màn duyệt bản nháp nhập liệu AI và `write.ts` (chặn ở server).
 * ===================================================================== */

/** Ô xác nhận bắt buộc trước khi xuất bản công ty / tiêu chí có gắn công ty. */
export const COMPANY_ATTESTATION_TEXT =
  "Tôi xác nhận nội dung dựa trên nguồn đã ghi; không chứa nhận định tiêu cực chưa được kiểm chứng (nợ lương, lừa đảo, ép làm thêm giờ...); không chứa họ tên hay thông tin của cá nhân cụ thể; không chép nguyên văn quá mức từ nguồn; không chứa tiêu chí phân biệt đối xử (giới tính, độ tuổi, ngoại hình, tình trạng hôn nhân, quê quán, tôn giáo).";

/** Giải thích khi thiếu quyền `knowledge.publishCompany`. */
export const COMPANY_PUBLISH_PERMISSION_MESSAGE = "Chỉ chủ sở hữu/quản trị được xuất bản thông tin về công ty.";

export type LintIssue = { code: string; message: string };

/** Ranh giới từ cho chữ tiếng Việt (\b không hiểu chữ có dấu). */
const word = (src: string) => new RegExp(`(?<![\\p{L}\\d])(?:${src})(?![\\p{L}\\d])`, "iu");
const prep = (s: string) => s.normalize("NFC").toLowerCase();

const NEGATIVE_CLAIMS: Array<[RegExp, string]> = [
  [word("nợ lương|chậm lương|trễ lương|quỵt lương|không trả lương|giam lương"), "nợ/chậm lương"],
  [word("lừa đảo|scam"), "lừa đảo"],
  [word("bóc lột"), "bóc lột"],
  [word("ép (?:làm thêm|tăng ca|ot)|ot không lương|làm thêm giờ không lương|tăng ca không lương"), "ép làm thêm giờ"],
  [word("đa cấp"), "đa cấp"],
  [word("phốt|bóc phốt|tẩy chay"), "phốt"],
  [word("toxic|độc hại|trù dập|chèn ép|quấy rối"), "môi trường độc hại"],
  [word("sa thải hàng loạt|đuổi việc vô cớ|vi phạm pháp luật|vi phạm luật lao động"), "vi phạm"],
];

/**
 * Cảnh báo (không chặn) khi văn bản về công ty có nhận định tiêu cực - chỉ giữ khi có nguồn chính thống kiểm chứng.
 */
export function lintCompanyText(text: string | null | undefined): LintIssue[] {
  const t = prep(text ?? "");
  if (!t.trim()) return [];
  return NEGATIVE_CLAIMS.filter(([re]) => re.test(t)).map(([, label]) => ({
    code: "negative_claim",
    message: `Có nhận định tiêu cực (${label}) - chỉ giữ nếu có nguồn kiểm chứng đã ghi, nếu không hãy bỏ.`,
  }));
}

const DISCRIMINATION: Array<{ code: string; label: string; re: RegExp }> = [
  {
    code: "gender",
    label: "giới tính",
    re: word("giới tính|nam giới|nữ giới|(?:chỉ|ưu tiên|tuyển|yêu cầu|ứng viên|cần|là) (?:nam|nữ)|male|female"),
  },
  {
    code: "age",
    label: "độ tuổi",
    re: word(
      "độ tuổi|trẻ tuổi|tuổi (?:từ|dưới|trên|không quá|tối đa|tối thiểu)|\\d{2}\\s*(?:-|đến|tới)\\s*\\d{2}\\s*tuổi|(?:dưới|trên|từ|không quá|tối đa) \\d{2}\\s*tuổi|\\d{2}\\s*tuổi|sinh năm",
    ),
  },
  {
    code: "appearance",
    label: "ngoại hình",
    re: word(
      "ngoại hình|ưa nhìn|dễ nhìn|xinh xắn|xinh đẹp|chiều cao|cân nặng|cao (?:từ |trên )?1m\\d*|\\d{3}\\s*cm|\\d{2}\\s*kg",
    ),
  },
  {
    code: "marital",
    label: "tình trạng hôn nhân, con cái",
    re: word(
      "hôn nhân|độc thân|(?:đã|chưa) (?:lập gia đình|kết hôn|có gia đình)|(?:chưa|đã) có con|có con nhỏ|mang thai|có thai|kết hôn",
    ),
  },
  {
    code: "hometown",
    label: "quê quán, hộ khẩu",
    re: word("quê quán|hộ khẩu|quê ở|người miền (?:bắc|trung|nam)|người gốc"),
  },
  { code: "religion", label: "tôn giáo", re: word("tôn giáo|theo đạo|không theo đạo") },
  { code: "ethnicity", label: "dân tộc", re: word("dân tộc|sắc tộc") },
];

/** Tìm nội dung phân biệt đối xử trong một đoạn văn bản. */
export function findDiscrimination(text: string | null | undefined): LintIssue[] {
  const t = prep(text ?? "");
  if (!t.trim()) return [];
  return DISCRIMINATION.filter((d) => d.re.test(t)).map((d) => ({
    code: d.code,
    message: `Có yêu cầu về ${d.label} - đây là tiêu chí phân biệt đối xử, không được xuất bản.`,
  }));
}

type CriterionLike = { label?: unknown; description?: unknown; evidence?: unknown; keywords?: unknown };
const s = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * LỖI (chặn xuất bản) khi 1 tiêu chí có nội dung phân biệt đối xử (giới tính, tuổi, ngoại hình,
 * hôn nhân/con cái, quê quán/hộ khẩu, tôn giáo, dân tộc). Áp dụng cho mọi phạm vi.
 */
export function lintCriterion(item: CriterionLike): LintIssue[] {
  const keywords = Array.isArray(item.keywords) ? item.keywords.map(s).join(" · ") : s(item.keywords);
  const issues = findDiscrimination([s(item.label), s(item.description), s(item.evidence), keywords].join("\n"));
  return issues;
}

/** Lỗi phân biệt đối xử theo từng tiêu chí (bỏ tiêu chí không có lỗi). */
export function lintCriteriaItems(items: unknown): Array<{ index: number; issues: LintIssue[] }> {
  if (!Array.isArray(items)) return [];
  return items
    .map((it, index) => ({ index, issues: lintCriterion(it && typeof it === "object" ? (it as CriterionLike) : {}) }))
    .filter((r) => r.issues.length > 0);
}

/** Nguồn tham khảo có link hợp lệ (http/https). */
export function hasSourceUrl(sources: unknown): boolean {
  if (!Array.isArray(sources)) return false;
  return sources.some((x) => {
    const url = x && typeof x === "object" ? s((x as { url?: unknown }).url).trim() : "";
    return /^https?:\/\/[^\s/]+\.[^\s]+/i.test(url);
  });
}

/**
 * Điều kiện nội dung để XUẤT BẢN (không tính quyền và ô xác nhận - xem `write.ts`).
 * Trả về lỗi theo đường dẫn trường (giống `ActionResult.fieldErrors`); rỗng = được xuất bản.
 * - Công ty: cần ≥ 1 nguồn có link.
 * - Tiêu chí (mọi phạm vi): không có tiêu chí phân biệt đối xử (kể cả ở tiêu đề, tóm tắt, từ khoá chung).
 */
export function publishBlockers(
  type: "role" | "company" | "criteria" | "guideline",
  data: unknown,
): Record<string, string> {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const out: Record<string, string> = {};
  if (type === "company" && !hasSourceUrl(d.sources)) {
    out.sources = "Cần ít nhất 1 nguồn tham khảo có link (https://...) để xuất bản.";
  }
  if (type === "criteria") {
    for (const { index, issues } of lintCriteriaItems(d.items)) out[`items.${index}.label`] = issues[0].message;
    const head = findDiscrimination(
      [s(d.title), s(d.summary), Array.isArray(d.keywords) ? d.keywords.map(s).join(" · ") : s(d.keywords)].join("\n"),
    );
    if (head.length) out.summary = head[0].message;
  }
  return out;
}

/**
 * Xuất bản mục này có cần quyền `knowledge.publishCompany` + ô xác nhận không:
 * công ty, hoặc bộ tiêu chí có gắn công ty (`companyId`). `scope: "COMPANY"` (dữ liệu cũ) vẫn được tính.
 */
export function isCompanyContent(type: "role" | "company" | "criteria" | "guideline", data: unknown): boolean {
  if (type === "company") return true;
  if (type !== "criteria") return false;
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  return (typeof d.companyId === "string" && d.companyId.trim() !== "") || d.scope === "COMPANY";
}
