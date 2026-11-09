import { foldVi } from "@/lib/utils";
import type { Seniority } from "./schema";

/**
 * So khớp JD với kho tri thức - chạy LOCAL, không gọi AI, không đọc DB (dữ liệu tri thức truyền vào làm tham số).
 * JD truyền vào phải đã qua `redactText`. Hàm thuần - không lưu, không log nội dung JD.
 */

export type KbRole = {
  id: string;
  name: string;
  slug: string;
  aliases: string[];
  keywords: string[];
  fieldId: string;
};
export type KbField = { id: string; name: string; slug: string; keywords: string[] };
export type KbCompany = { id: string; name: string; slug: string; aliases: string[] };

export type JdKnowledge = {
  roles: KbRole[];
  fields: KbField[];
  companies: KbCompany[];
  /** Từ khoá trong tiêu chí tuyển dụng đã xuất bản (để tìm trong JD). */
  criteriaKeywords?: string[];
};

export type RoleMatch<R extends KbRole = KbRole> = {
  role: R;
  score: number;
  /** 0-1 */
  confidence: number;
  matched: string[];
};

export type JdMatchResult<R extends KbRole = KbRole, F extends KbField = KbField, C extends KbCompany = KbCompany> = {
  roles: RoleMatch<R>[];
  field: { field: F; score: number } | null;
  seniority: { level: Seniority; reason: string } | null;
  years: number | null;
  companies: C[];
  /** Từ khoá tiêu chí / vị trí xuất hiện trong JD. */
  keywords: string[];
  /** Công cụ / kỹ năng tiếng Anh nhận ra trong JD (giữ nguyên tên). */
  tools: string[];
};

/* ---------------- chuẩn hoá ---------------- */

/** Bỏ dấu tiếng Việt, chữ thường. */
export { foldVi };

/** Tách từ sau khi bỏ dấu. Giữ `+ # .` trong từ (c++, c#, node.js, .net). */
export function tokenize(s: string): string[] {
  const out: string[] = [];
  for (const raw of foldVi(s).split(/[^a-z0-9+#.]+/)) {
    let t = raw.replace(/\.+$/, "");
    if (t.startsWith(".") && !/^\.[a-z]{2,}$/.test(t)) t = t.replace(/^\.+/, "");
    if (t) out.push(t);
  }
  return out;
}

/** Chuỗi chuẩn hoá có khoảng trắng hai đầu để tìm cụm từ trọn vẹn. */
export function normalizedText(s: string): string {
  return ` ${tokenize(s).join(" ")} `;
}

export function normalizePhrase(s: string): string {
  return tokenize(s).join(" ");
}

/** Cụm từ (đã chuẩn hoá) có xuất hiện trọn từ trong văn bản (đã chuẩn hoá) không. */
export function hasPhrase(normText: string, phrase: string): boolean {
  const p = normalizePhrase(phrase);
  if (!p) return false;
  return normText.includes(` ${p} `);
}

/* ---------------- cấp bậc ---------------- */

const SENIORITY_PATTERNS: Array<{ level: Seniority; re: RegExp; label: string; weak?: boolean }> = [
  { level: "intern", re: /\b(intern|internship|thuc tap sinh|thuc tap)\b/, label: "thực tập" },
  { level: "fresher", re: /\b(fresher|fresh graduate|new graduate|moi tot nghiep|moi ra truong)\b/, label: "fresher" },
  { level: "junior", re: /\b(junior|jr)\b/, label: "junior" },
  { level: "middle", re: /\b(middle|mid level|mid-level|intermediate)\b/, label: "middle" },
  { level: "senior", re: /\b(senior|sr)\b/, label: "senior" },
  {
    level: "lead",
    re: /\b(team lead|tech lead|technical lead|team leader|leader|truong nhom|nhom truong)\b/,
    label: "trưởng nhóm",
  },
  { level: "lead", re: /\blead\b/, label: "lead", weak: true },
  {
    level: "manager",
    re: /\b(manager|head of|director|truong phong|pho phong|giam doc|truong bo phan)\b/,
    label: "quản lý",
  },
  { level: "manager", re: /\bquan ly\b/, label: "quản lý", weak: true },
];

const YEARS_RE =
  /(?:(toi thieu|it nhat|tren|hon|at least|minimum|min\.?|over)\s+)?(?<![\d.,])(\d{1,2})\s*(?:\+|(?:-|~|den|to)\s*\d{1,2})?\s*(?:nam|years?|yrs?)\b(.{0,40})/g;

/** Số năm kinh nghiệm tối thiểu nêu trong JD (lấy giá trị nhỏ nhất hợp lý). */
export function extractYears(jd: string): number | null {
  const text = foldVi(jd).replace(/\s+/g, " ");
  let best: number | null = null;
  for (const m of text.matchAll(YEARS_RE)) {
    const n = Number(m[2]);
    const tail = m[3] ?? "";
    const qualified = Boolean(m[1]) || /kinh nghiem|experience|\bexp\b|lam viec/.test(tail);
    if (!qualified || n > 30) continue;
    if (best === null || n < best) best = n;
  }
  return best;
}

function yearsToSeniority(y: number): Seniority {
  if (y < 1) return "fresher";
  if (y < 3) return "junior";
  if (y < 5) return "middle";
  if (y < 8) return "senior";
  return "lead";
}

/** Dòng tiêu đề JD: dòng đầu; nếu dòng đầu chỉ là "Tuyển dụng"/"JD"... thì lấy thêm dòng kế. */
function titleLine(jd: string): string {
  const lines = jd
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const first = foldVi(lines[0] ?? "");
  const generic = /^(tuyen dung|tuyen gap|job description|mo ta cong viec|jd|we are hiring|hiring)\W*$/.test(first);
  return foldVi((generic ? lines.slice(0, 2).join(" ") : (lines[0] ?? "")).slice(0, 200));
}

/** Đoán cấp bậc: từ khoá ở tiêu đề > số năm kinh nghiệm > từ khoá rõ ràng trong thân JD. */
export function guessSeniority(jd: string): { level: Seniority; reason: string } | null {
  const head = titleLine(jd);
  const body = foldVi(jd);
  for (const p of SENIORITY_PATTERNS) {
    if (p.re.test(head)) return { level: p.level, reason: `Từ khoá "${p.label}" ở tiêu đề JD` };
  }
  const years = extractYears(jd);
  if (years !== null) {
    return { level: yearsToSeniority(years), reason: `JD yêu cầu khoảng ${years} năm kinh nghiệm` };
  }
  // Thân JD: chỉ dùng từ khoá mạnh, đếm số lần, chọn cấp xuất hiện nhiều nhất
  const counts = new Map<Seniority, { n: number; label: string }>();
  for (const p of SENIORITY_PATTERNS) {
    if (p.weak) continue;
    const n = Array.from(body.matchAll(new RegExp(p.re.source, "g"))).length;
    if (!n) continue;
    const cur = counts.get(p.level);
    counts.set(p.level, { n: (cur?.n ?? 0) + n, label: p.label });
  }
  let top: { level: Seniority; n: number; label: string } | null = null;
  for (const [level, v] of counts) if (!top || v.n > top.n) top = { level, ...v };
  return top ? { level: top.level, reason: `Từ khoá "${top.label}" trong nội dung JD` } : null;
}

/* ---------------- công cụ / kỹ năng ---------------- */

/** Từ điển công cụ / kỹ năng phổ biến (tên chuẩn, giữ nguyên tiếng Anh). */
const TOOL_DICTIONARY = [
  // Văn phòng & quản lý
  "Excel",
  "Word",
  "PowerPoint",
  "Google Sheets",
  "Google Workspace",
  "Microsoft Office",
  "Notion",
  "Jira",
  "Confluence",
  "Trello",
  "Asana",
  "Slack",
  "SAP",
  "Oracle",
  "MISA",
  "Odoo",
  "ERP",
  "CRM",
  "Salesforce",
  "HubSpot",
  "KPI",
  "OKR",
  "Agile",
  "Scrum",
  "Kanban",
  "Six Sigma",
  "Lean",
  "PMP",
  // Dữ liệu & phân tích
  "SQL",
  "MySQL",
  "PostgreSQL",
  "SQL Server",
  "MongoDB",
  "Redis",
  "Elasticsearch",
  "Power BI",
  "Tableau",
  "Looker Studio",
  "Google Analytics",
  "GA4",
  "BigQuery",
  "Snowflake",
  "Spark",
  "Hadoop",
  "Kafka",
  "Airflow",
  "dbt",
  "Pandas",
  "NumPy",
  "SPSS",
  "Stata",
  "Machine Learning",
  "Deep Learning",
  "TensorFlow",
  "PyTorch",
  "scikit-learn",
  "NLP",
  "Computer Vision",
  "LLM",
  // Lập trình
  "Python",
  "Java",
  "JavaScript",
  "TypeScript",
  "Golang",
  "Rust",
  "Kotlin",
  "Swift",
  "PHP",
  "Ruby",
  "C++",
  "C#",
  ".NET",
  "Node.js",
  "React",
  "React Native",
  "Next.js",
  "Vue",
  "Angular",
  "Flutter",
  "Laravel",
  "Django",
  "Flask",
  "FastAPI",
  "Spring Boot",
  "Spring",
  "HTML",
  "CSS",
  "Tailwind",
  "GraphQL",
  "REST API",
  "gRPC",
  "Microservices",
  "Docker",
  "Kubernetes",
  "Terraform",
  "Ansible",
  "Jenkins",
  "GitLab CI",
  "GitHub Actions",
  "CI/CD",
  "Git",
  "Linux",
  "AWS",
  "Azure",
  "GCP",
  "Google Cloud",
  "Firebase",
  "Selenium",
  "Cypress",
  "Playwright",
  "Postman",
  "JMeter",
  "Unity",
  "Unreal Engine",
  "Android",
  "iOS",
  "WordPress",
  "Shopify",
  "Magento",
  // Thiết kế & nội dung
  "Figma",
  "Sketch",
  "Adobe XD",
  "Photoshop",
  "Illustrator",
  "InDesign",
  "Premiere",
  "After Effects",
  "Lightroom",
  "Canva",
  "CapCut",
  "Blender",
  "AutoCAD",
  "Revit",
  "SketchUp",
  "3ds Max",
  "SolidWorks",
  "UI/UX",
  // Marketing & bán hàng
  "SEO",
  "SEM",
  "Google Ads",
  "Facebook Ads",
  "Meta Ads",
  "TikTok Ads",
  "Email Marketing",
  "Content Marketing",
  "Performance Marketing",
  "Affiliate",
  "B2B",
  "B2C",
  "E-commerce",
  // Tài chính & chứng chỉ
  "IFRS",
  "VAS",
  "ACCA",
  "CPA",
  "CFA",
  "CMA",
  "IELTS",
  "TOEIC",
  "TOEFL",
  "JLPT",
  "HSK",
];

const TOOL_INDEX = TOOL_DICTIONARY.map((name) => ({ name, phrase: normalizePhrase(name) }));

/** Viết tắt / từ thường gặp trong JD tiếng Việt không phải công cụ. */
const ACRONYM_STOP = new Set([
  "JD",
  "CV",
  "HR",
  "VN",
  "HCM",
  "HN",
  "TP",
  "TPHCM",
  "TNHH",
  "JSC",
  "LTD",
  "CO",
  "CTY",
  "BHXH",
  "BHYT",
  "BHTN",
  "THPT",
  "CN",
  "NV",
  "QL",
  "OT",
  "WFH",
  "PC",
  "USD",
  "VND",
  "AM",
  "PM",
  "MR",
  "MS",
  "FAQ",
  "VS",
  "ETC",
  "NOTE",
  "ID",
  "OK",
  "CEO",
  "CFO",
  "CTO",
  "COO",
  "HRBP",
  "TBD",
  "ASAP",
]);

/** Chỉ ký tự Latin không dấu - tên công cụ thường là tiếng Anh. */
const ASCII_TERM_RE = /(?<![\p{L}\p{N}+#.])([A-Za-z][A-Za-z0-9]*(?:[.+#/-][A-Za-z0-9+#]+)*[+#]*)(?![\p{L}\p{N}])/gu;

function looksLikeTool(t: string): boolean {
  if (t.length < 2 || t.length > 30) return false;
  if (ACRONYM_STOP.has(t.toUpperCase())) return false;
  const hasInnerUpper = /[A-Za-z][A-Z]/.test(t); // JavaScript, PostgreSQL, AWS, iOS
  const hasSymbolOrDigit = /[0-9+#.]/.test(t.slice(1)); // C#, C++, Node.js, S3, ES6
  if (/^\d/.test(t)) return false;
  return hasInnerUpper || hasSymbolOrDigit;
}

/** Ký tự thuộc cùng 1 "từ" thô (tên tài khoản như thao.nguyen92, HR_LinhTran, a@b). */
const RAW_WORD_CHAR = /[^\s,;()[\]{}"'<>|]/;
/** Nhãn đứng trước tên tài khoản / mã số liên hệ (so khớp không dấu, không phân biệt hoa thường). */
const HANDLE_LABEL_RE = /(?:^|[^a-z0-9])(skype|telegram|zalo|facebook|fb|id|mst|stk|tk|ig|instagram)\s*[:.#=-]?\s*$/;
/** Bản thân nhãn liên hệ (SKYPE, ZALO...) không phải công cụ. */
const CONTACT_LABELS = new Set([
  "skype",
  "telegram",
  "zalo",
  "facebook",
  "fb",
  "id",
  "mst",
  "stk",
  "tk",
  "ig",
  "instagram",
]);

/**
 * Từ có dạng tên tài khoản / mã định danh (redact có thể bỏ sót) → không đưa vào danh sách công cụ.
 * Dấu hiệu: có "_" hoặc "@", có "." ngay trước chữ số, kết thúc bằng ≥ 2 chữ số, hoặc đứng ngay sau
 * nhãn skype/telegram/zalo/facebook/fb/id/mst/stk/tk/ig/instagram.
 */
function looksLikeHandle(text: string, index: number, length: number, term: string): boolean {
  let start = index;
  let end = index + length;
  while (start > 0 && RAW_WORD_CHAR.test(text[start - 1])) start--;
  while (end < text.length && RAW_WORD_CHAR.test(text[end])) end++;
  const word = text.slice(start, end).replace(/[.:!?-]+$/, "");
  if (/[_@]/.test(word) || /\.\d/.test(word) || /\d{2,}$/.test(word) || /\d{2,}$/.test(term)) return true;
  const before = foldVi(text.slice(Math.max(0, start - 30), start));
  return HANDLE_LABEL_RE.test(before);
}

/** Công cụ / kỹ năng tiếng Anh xuất hiện trong JD (từ điển + từ có dạng tên công nghệ như AWS, Node.js, C#). */
export function extractTools(jd: string, normText = normalizedText(jd), max = 25): string[] {
  const found = new Map<string, string>(); // khoá chuẩn hoá → tên hiển thị
  for (const t of TOOL_INDEX) {
    if (t.phrase && normText.includes(` ${t.phrase} `)) found.set(t.phrase, t.name);
  }
  // Bỏ mục từ điển là phần của mục dài hơn (vd "Spring" khi đã có "Spring Boot")
  for (const k of Array.from(found.keys())) {
    for (const other of found.keys()) {
      if (other !== k && ` ${other} `.includes(` ${k} `)) {
        found.delete(k);
        break;
      }
    }
  }
  for (const m of jd.matchAll(ASCII_TERM_RE)) {
    const term = m[1].replace(/[.\-/]+$/, "");
    if (!looksLikeTool(term)) continue;
    if (CONTACT_LABELS.has(term.toLowerCase())) continue;
    if (looksLikeHandle(jd, m.index ?? 0, m[0].length, term)) continue;
    const key = normalizePhrase(term);
    if (!key || found.has(key)) continue;
    if (Array.from(found.keys()).some((k) => ` ${k} `.includes(` ${key} `))) continue;
    found.set(key, term);
    if (found.size >= max * 2) break;
  }
  return Array.from(found.values()).slice(0, max);
}

/* ---------------- so khớp ---------------- */

const GENERIC_NAME_TOKENS = new Set([
  "nhan",
  "vien",
  "chuyen",
  "truong",
  "pho",
  "quan",
  "ly",
  "the",
  "and",
  "of",
  "va",
  "cua",
  "staff",
  "specialist",
  "executive",
  "officer",
  "assistant",
  "tro",
  "junior",
  "senior",
  "intern",
  "lead",
]);

function scoreToConfidence(score: number): number {
  return Math.round(Math.min(1, score / 20) * 100) / 100;
}

export function confidenceLabel(c: number): string {
  if (c >= 0.6) return "cao";
  if (c >= 0.3) return "trung bình";
  return "thấp";
}

/** So khớp JD (đã redact) với kho tri thức. */
export function matchJd<R extends KbRole, F extends KbField, C extends KbCompany>(
  jd: string,
  kb: { roles: R[]; fields: F[]; companies: C[]; criteriaKeywords?: string[] },
): JdMatchResult<R, F, C> {
  const norm = normalizedText(jd);
  const headNorm = normalizedText(titleLine(jd));
  const normTokens = new Set(norm.trim().split(" "));

  // Điểm ngành theo từ khoá ngành
  const fieldScore = new Map<string, number>();
  for (const f of kb.fields) {
    let s = 0;
    if (hasPhrase(norm, f.name)) s += 3;
    for (const k of new Set(f.keywords.map(normalizePhrase))) if (k && norm.includes(` ${k} `)) s += 1;
    if (s) fieldScore.set(f.id, s);
  }

  const roleMatches: RoleMatch<R>[] = [];
  for (const r of kb.roles) {
    let score = 0;
    const matched: string[] = [];
    const names = [r.name, ...r.aliases].filter((n) => normalizePhrase(n).length >= 2);
    let nameHits = 0;
    for (const n of names) {
      if (hasPhrase(norm, n)) {
        nameHits++;
        matched.push(n);
        if (hasPhrase(headNorm, n)) score += 3;
      }
    }
    if (nameHits) score += 10 + Math.min(nameHits - 1, 2) * 2;
    else {
      // Tên không xuất hiện trọn cụm: đủ mọi từ đặc trưng của tên → điểm vừa
      const distinctive = normalizePhrase(r.name)
        .split(" ")
        .filter((t) => t.length > 1 && !GENERIC_NAME_TOKENS.has(t));
      if (distinctive.length >= 1 && distinctive.every((t) => normTokens.has(t))) {
        score += distinctive.length >= 2 ? 5 : 3;
        matched.push(r.name);
      }
    }
    let kwHits = 0;
    for (const k of new Set(r.keywords)) {
      if (hasPhrase(norm, k)) {
        kwHits++;
        if (matched.length < 12) matched.push(k);
      }
    }
    score += Math.min(kwHits, 6) * 2;
    if (score > 0) score += Math.min(fieldScore.get(r.fieldId) ?? 0, 3);
    if (score >= 3) roleMatches.push({ role: r, score, confidence: scoreToConfidence(score), matched });
  }
  roleMatches.sort((a, b) => b.score - a.score || a.role.name.localeCompare(b.role.name));
  const roles = roleMatches.slice(0, 3);

  // Ngành: theo vị trí khớp nhất, không thì theo từ khoá ngành
  let field: JdMatchResult<R, F, C>["field"] = null;
  const topRole = roles[0];
  if (topRole) {
    const f = kb.fields.find((x) => x.id === topRole.role.fieldId);
    if (f) field = { field: f, score: topRole.score + (fieldScore.get(f.id) ?? 0) };
  }
  if (!field) {
    let best: { field: F; score: number } | null = null;
    for (const f of kb.fields) {
      const s = fieldScore.get(f.id) ?? 0;
      if (s >= 2 && (!best || s > best.score)) best = { field: f, score: s };
    }
    field = best;
  }

  // Công ty: tên hoặc tên gọi khác (bỏ tên quá ngắn dễ khớp nhầm)
  const companies = kb.companies.filter((c) =>
    [c.name, ...c.aliases].some((n) => normalizePhrase(n).replace(/\s/g, "").length >= 3 && hasPhrase(norm, n)),
  );

  // Từ khoá: tiêu chí + vị trí khớp
  const kwSource = [...(kb.criteriaKeywords ?? []), ...roles.flatMap((m) => m.role.keywords)];
  const keywords: string[] = [];
  const seen = new Set<string>();
  for (const k of kwSource) {
    const p = normalizePhrase(k);
    if (!p || seen.has(p)) continue;
    if (norm.includes(` ${p} `)) {
      seen.add(p);
      keywords.push(k.trim());
    }
    if (keywords.length >= 30) break;
  }
  // Bỏ tên công ty đã nhận ra khỏi danh sách công cụ (vd "FPT")
  const companyNames = companies.flatMap((c) => [c.name, ...c.aliases]).map((n) => ` ${normalizePhrase(n)} `);
  const tools = extractTools(jd, norm).filter((t) => {
    const p = normalizePhrase(t);
    return !seen.has(p) && !companyNames.some((n) => n.includes(` ${p} `));
  });

  return {
    roles,
    field,
    seniority: guessSeniority(jd),
    years: extractYears(jd),
    companies: companies.slice(0, 5),
    keywords,
    tools,
  };
}

/* ---------------- khu vực làm việc (tỉnh/thành) ---------------- */

/** Tỉnh/thành trong danh mục (34 tỉnh/thành + "Làm việc từ xa"). */
export type KbProvince = { id: string; name: string; slug: string; aliases: string[]; isRemote?: boolean };

/** Chuẩn hoá địa danh: bỏ dấu, ký tự đặc biệt; bỏ tiền tố "TP", "thành phố", "tỉnh" và hậu tố "city", "Việt Nam". */
export function normalizePlace(s: string): string {
  let t = foldVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  t = t.replace(/^(thanh pho|tp|t p|tinh|city of|province of)\s+/, "");
  t = t.replace(/\s+(city|province|viet nam|vietnam|vn)$/, "");
  return t;
}

const compact = (s: string) => s.replace(/\s+/g, "");

/** Cụm "toàn quốc" - không giới hạn khu vực (= provinceId null). */
const NATIONWIDE_PHRASES = new Set([
  "toan quoc",
  "ca nuoc",
  "khap ca nuoc",
  "nationwide",
  "viet nam",
  "vietnam",
  "bat ky",
  "bat ki",
  "bat ky dau",
  "o dau cung duoc",
  "dau cung duoc",
  "khong quan trong",
  "moi noi",
  "khap noi",
  "anywhere",
  "all",
]);

/** Các tên dùng để nhận diện 1 tỉnh: tên, slug, tên gọi khác (đã chuẩn hoá, bỏ trùng). */
function placeNames(p: KbProvince): string[] {
  return Array.from(
    new Set([p.name, p.slug.replace(/-/g, " "), ...p.aliases].map(normalizePlace).filter((n) => n.length >= 2)),
  );
}

export type ProvinceMatch<P extends KbProvince = KbProvince> =
  { kind: "province"; province: P } | { kind: "nationwide" } | { kind: "unknown"; suggestions: P[] };

/**
 * Phân giải khu vực người dùng nói ("hcm", "Sài Gòn", "Bình Dương", "remote", "toàn quốc"...) thành 1 tỉnh/thành
 * trong danh mục. Không dấu, không phân biệt hoa thường; tên tỉnh cũ đã sáp nhập nằm trong aliases.
 */
export function matchProvince<P extends KbProvince>(provinces: P[], text: string): ProvinceMatch<P> {
  const q = normalizePlace(text);
  if (!q) return { kind: "unknown", suggestions: [] };
  if (NATIONWIDE_PHRASES.has(q)) return { kind: "nationwide" };
  const cq = compact(q);
  for (const p of provinces) {
    const names = placeNames(p);
    if (names.includes(q) || names.some((n) => compact(n) === cq)) return { kind: "province", province: p };
  }
  // Có chứa trọn tên tỉnh (vd "Quận 1, TP. Hồ Chí Minh", "Hà Nội hoặc lân cận") - tên dài nhất thắng
  const hay = ` ${q} `;
  let best: { p: P; len: number } | null = null;
  for (const p of provinces) {
    for (const n of placeNames(p)) {
      if (compact(n).length < 3) continue;
      if (hay.includes(` ${n} `) && (!best || n.length > best.len)) best = { p, len: n.length };
    }
  }
  if (best) return { kind: "province", province: best.p };
  const qTokens = new Set(q.split(" ").filter((t) => t.length >= 2));
  const suggestions = provinces
    .filter((p) => placeNames(p).some((n) => n.split(" ").some((t) => qTokens.has(t))))
    .slice(0, 5);
  return { kind: "unknown", suggestions };
}

/** Cụm từ báo hiệu nơi làm việc trong JD. */
const LOCATION_CUES = [
  "dia diem",
  "noi lam viec",
  "lam viec tai",
  "dia chi lam viec",
  "khu vuc",
  "van phong",
  "location",
  "work location",
  "workplace",
  "based in",
  "chi nhanh",
  "co so",
];
const CUE_WINDOW = 120;

export type JdProvinceHit<P extends KbProvince = KbProvince> = {
  province: P;
  mentions: number;
  /** Xuất hiện ngay sau cụm "địa điểm / nơi làm việc / location..." */
  cue: boolean;
  /** Khớp tên đầy đủ hiện hành (không chỉ tên gọi khác/tên cũ như "Vinh", "Bình Dương"). */
  fullName: boolean;
};

/**
 * Nhận diện khu vực làm việc nêu trong JD (đã redact). Tên dài được so trước rồi che đi để "Vinh" không khớp
 * trong "Trà Vinh"; bỏ tên gọi khác quá ngắn (HN, HP, ĐN...) dễ khớp nhầm. Trả tối đa `max` tỉnh, ưu tiên có cue.
 */
export function detectJdProvinces<P extends KbProvince>(jd: string, provinces: P[], max = 3): JdProvinceHit<P>[] {
  let text = ` ${foldVi(jd)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
  const cueAt: number[] = [];
  for (const c of LOCATION_CUES) {
    let i = text.indexOf(` ${c} `);
    while (i >= 0) {
      cueAt.push(i + c.length + 1);
      i = text.indexOf(` ${c} `, i + 1);
    }
  }
  const phrases = provinces
    .flatMap((p) => {
      const official = new Set([normalizePlace(p.name), normalizePlace(p.slug.replace(/-/g, " "))]);
      // Cụm "làm việc từ xa / remote" không mơ hồ → coi như tên đầy đủ
      return placeNames(p).map((n) => ({ p, n, full: Boolean(p.isRemote) || official.has(n) }));
    })
    .filter((x) => compact(x.n).length >= 3)
    .sort((a, b) => b.n.length - a.n.length);
  const occurrences: Array<{ p: P; pos: number; full: boolean }> = [];
  for (const { p, n, full } of phrases) {
    const needle = ` ${n} `;
    let i = text.indexOf(needle);
    while (i >= 0) {
      occurrences.push({ p, pos: i + 1, full });
      // che cụm đã khớp (giữ độ dài để vị trí cue không lệch)
      text = `${text.slice(0, i + 1)}${"#".repeat(n.length)}${text.slice(i + 1 + n.length)}`;
      i = text.indexOf(needle, i + 1);
    }
  }
  // Mỗi cụm chỉ địa điểm chỉ áp cho địa danh ĐẦU TIÊN đứng sau nó (trong CUE_WINDOW ký tự)
  const cued = new Set<(typeof occurrences)[number]>();
  for (const c of cueAt) {
    let first: (typeof occurrences)[number] | null = null;
    for (const o of occurrences) if (o.pos >= c && o.pos - c <= CUE_WINDOW && (!first || o.pos < first.pos)) first = o;
    if (first) cued.add(first);
  }
  const hits = new Map<string, JdProvinceHit<P>>();
  for (const o of occurrences) {
    const cur = hits.get(o.p.id) ?? { province: o.p, mentions: 0, cue: false, fullName: false };
    cur.mentions++;
    cur.cue ||= cued.has(o);
    cur.fullName ||= o.full;
    hits.set(o.p.id, cur);
  }
  // Tên gọi khác / tên cũ ("Vinh" trong "vinh danh") chỉ được nhận khi đứng sau cụm chỉ địa điểm
  return Array.from(hits.values())
    .filter((h) => h.cue || h.fullName)
    .sort((a, b) => Number(b.cue) - Number(a.cue) || b.mentions - a.mentions)
    .slice(0, max);
}
