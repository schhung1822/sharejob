/**
 * Chấm hồ sơ theo 6 tiêu chí bằng quy tắc - chạy LOCAL trên máy chủ, KHÔNG gọi AI.
 * Chỉ đọc nội dung nghề nghiệp (vị trí mục tiêu, kinh nghiệm, dự án, kỹ năng...). Không đọc họ tên, tuổi,
 * quê quán, ảnh hay thông tin liên hệ. Gợi ý viết lại chỉ sắp xếp câu của ứng viên và chừa chỗ trống [...]
 * cho người dùng tự điền - không tự thêm dữ kiện.
 */
import type { Profile } from "@/server/profile/schema";
import { containsTerm, norm } from "./matcher";
import type { MatchReport } from "./types";

export type ReviewInput = Pick<
  Profile,
  "targetTitle" | "fieldIds" | "education" | "experience" | "projects" | "skills" | "certificates" | "activities"
>;

export type ReviewRules = { resultWords: string[]; weakStarters: string[] };

/** "a, b, c" trong Cài đặt → danh sách cụm từ viết thường. */
export function parseWordList(text: string): string[] {
  return text
    .split(/[,\n;]/)
    .map((w) => w.normalize("NFC").trim().toLowerCase())
    .filter(Boolean);
}

export const CRITERIA_TITLES = {
  position: "Rõ vị trí ứng tuyển",
  relevance: "Mức liên quan",
  evidence: "Bằng chứng, số liệu",
  outcome: "Kết quả tạo ra",
  positioning: "Định vị",
  language: "Ngôn ngữ",
} as const;
export type CriterionKey = keyof typeof CRITERIA_TITLES;

export type ReviewCriterion = { key: CriterionKey; title: string; score: number; summary: string; tips: string[] };
export type ReviewLine = { where: string; line: string; issues: string[]; suggestion: string };
export type CvReview = { total: number; criteria: ReviewCriterion[]; lines: ReviewLine[]; lineCount: number };

/** So với một tin tuyển dụng cụ thể (độ khớp do matcher tính). */
export type ReviewTarget = { title: string; report: MatchReport };

const MIN_WORDS = 5;
const MAX_WORDS = 40;
const MAX_LINES = 12;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const lower = (s: string) => s.normalize("NFC").toLowerCase();

/** Cụm từ đứng trọn vẹn trong câu (đúng cả dấu tiếng Việt: "tăng" khác "tầng"). */
function hasPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(text);
}

/** Có con số không tính năm (2021, 2023...) - năm không phải bằng chứng thành tích. */
export function hasMetric(line: string): boolean {
  return /\d/.test(line.replace(/(?<!\d)(?:19|20)\d{2}(?!\d)/g, ""));
}

const hasResult = (line: string, rules: ReviewRules) => {
  const l = lower(line);
  return rules.resultWords.some((w) => hasPhrase(l, w));
};

/** Cụm mở đầu chung chung mà dòng đang dùng, ví dụ "chịu trách nhiệm". */
function weakStart(line: string, rules: ReviewRules): string | null {
  const l = lower(line).replace(/^(?:tôi|mình|em)\s+(?:đã\s+)?/, "");
  return rules.weakStarters.find((w) => l === w || l.startsWith(`${w} `)) ?? null;
}

const firstPerson = (line: string) => hasPhrase(lower(line), "tôi") || /^(?:mình|em)\s/.test(lower(line));
const shouting = (line: string) => {
  const letters = line.match(/\p{L}/gu) ?? [];
  return letters.length > 12 && letters.filter((c) => c !== c.toLowerCase()).length / letters.length > 0.8;
};

function languageIssues(line: string, rules: ReviewRules): string[] {
  const issues: string[] = [];
  const count = words(line).length;
  if (weakStart(line, rules)) issues.push("Mở đầu chung chung");
  if (count < MIN_WORDS) issues.push("Quá ngắn");
  if (count > MAX_WORDS) issues.push("Quá dài");
  if (firstPerson(line)) issues.push('Có xưng "tôi"');
  if (shouting(line)) issues.push("Viết hoa toàn bộ");
  if (/[!?]{2,}|\.{4,}/.test(line)) issues.push("Dấu câu thừa");
  return issues;
}

/**
 * Khung viết lại: giữ nguyên ý của ứng viên, chỗ thiếu để trong ngoặc vuông cho họ tự điền.
 * Trả chuỗi rỗng khi không có gì để đổi (vd dòng chỉ bị quá dài).
 */
function suggest(line: string, rules: ReviewRules): string {
  const core = line
    .trim()
    .replace(/^(?:tôi|mình|em)\s+(?:đã\s+)?/i, "")
    .replace(/[\s.;,!?]+$/, "");
  let out = core.charAt(0).toUpperCase() + core.slice(1);
  // Giữ nguyên "hỗ trợ", "tham gia"... - bỏ đi là biến phần phụ giúp thành việc do ứng viên làm
  if (weakStart(core, rules)) out += ", cụ thể là [việc bạn trực tiếp làm]";
  if (!hasMetric(line)) out += " [con số: bao nhiêu, trong bao lâu]";
  if (!hasResult(line, rules)) out += ", giúp [kết quả bạn tạo ra]";
  const bare = (s: string) => lower(s).replace(/[\s.;,!?]+$/, "");
  return bare(out) === bare(line) ? "" : `${out}.`;
}

type Bullet = { where: string; line: string };

function allBullets(p: ReviewInput): Bullet[] {
  return [
    ...p.experience.flatMap((e) => e.bullets.map((line) => ({ where: `${e.title} · ${e.company}`, line }))),
    ...p.projects.flatMap((x) => x.bullets.map((line) => ({ where: `Dự án ${x.name}`, line }))),
    ...p.activities.flatMap((a) => a.bullets.map((line) => ({ where: `Hoạt động ${a.name}`, line }))),
  ];
}

const NO_LINES = "Thêm 3-5 dòng mô tả việc đã làm cho mỗi công việc hoặc dự án.";
const quote = (list: string[]) => list.map((s) => `"${s}"`).join(", ");

type Part = Omit<ReviewCriterion, "key" | "title">;

function position(p: ReviewInput): Part {
  const title = p.targetTitle.trim();
  if (!title)
    return {
      score: 0,
      summary: "Hồ sơ chưa nói bạn muốn làm vị trí nào.",
      tips: ["Ghi chức danh mục tiêu trong Hồ sơ, ví dụ tên vị trí đúng như tin tuyển dụng."],
    };
  const tips: string[] = [];
  let score = 100;
  if (words(title).length < 2) {
    score -= 40;
    tips.push("Chức danh mục tiêu còn chung chung. Thêm lĩnh vực hoặc chuyên môn vào.");
  }
  // Có kinh nghiệm / dự án nào chung từ khoá chức danh không
  const roles = norm([...p.experience.map((e) => e.title), ...p.projects.map((x) => x.role)].join(" "));
  const keys = words(norm(title)).filter((w) => w.length >= 3);
  const related = keys.length ? keys.some((k) => containsTerm(roles, k)) : containsTerm(roles, title);
  if (!related) {
    score -= 30;
    tips.push(
      `Chưa có công việc hay dự án nào mang chức danh gần với "${title}". Nêu rõ phần việc liên quan bạn đã làm.`,
    );
  }
  return { score: clamp(score), summary: `Vị trí mục tiêu: ${title}.`, tips };
}

function relevance(p: ReviewInput, target: ReviewTarget | null): Part {
  if (target) {
    const missing = target.report.criteria
      .filter((c) => !c.covered)
      .sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || b.weight - a.weight)
      .slice(0, 4)
      .map((c) => c.label);
    return {
      score: clamp(target.report.score),
      summary: `So với "${target.title}": đáp ứng ${target.report.covered}/${target.report.total} tiêu chí.`,
      tips: missing.length ? [`Tin còn cần: ${quote(missing)}. Nếu bạn thật sự có, hãy bổ sung vào hồ sơ.`] : [],
    };
  }
  const skills = p.skills.map((s) => s.name);
  if (!skills.length)
    return { score: 0, summary: "Chưa khai kỹ năng nào.", tips: ["Thêm các kỹ năng bạn dùng được trong công việc."] };
  const body = norm(
    [
      ...p.experience.flatMap((e) => [e.title, ...e.bullets, ...e.skills]),
      ...p.projects.flatMap((x) => [x.name, x.role, ...x.bullets, ...x.skills]),
    ].join(" "),
  );
  const unused = skills.filter((s) => !containsTerm(body, s));
  const shown = skills.length - unused.length;
  return {
    score: clamp((shown / skills.length) * 100),
    summary: `${shown}/${skills.length} kỹ năng được thể hiện trong kinh nghiệm hoặc dự án.`,
    tips: unused.length ? [`Cho thấy bạn đã dùng ${quote(unused.slice(0, 4))} ở công việc hay dự án nào.`] : [],
  };
}

/** Đạt điểm tối đa khi tỷ lệ dòng thoả điều kiện từ `full` trở lên. */
function share(bullets: Bullet[], test: (line: string) => boolean, full: number, label: string, tip: string): Part {
  if (!bullets.length) return { score: 0, summary: "Chưa có dòng mô tả công việc nào.", tips: [NO_LINES] };
  const hit = bullets.filter((b) => test(b.line)).length;
  const score = clamp((hit / bullets.length / full) * 100);
  return { score, summary: `${hit}/${bullets.length} dòng ${label}.`, tips: score < 100 ? [tip] : [] };
}

function positioning(p: ReviewInput): Part {
  const tips: string[] = [];
  let score = 0;
  if (p.targetTitle.trim()) score += 25;
  else tips.push("Ghi chức danh mục tiêu.");
  if (p.fieldIds.length >= 1 && p.fieldIds.length <= 3) score += 25;
  else if (p.fieldIds.length > 3) {
    score += 10;
    tips.push("Chọn tối đa 3 lĩnh vực để người đọc thấy rõ thế mạnh của bạn.");
  } else tips.push("Chọn lĩnh vực làm việc.");
  const n = p.skills.length;
  if (n >= 5 && n <= 15) score += 25;
  else if (n > 15) {
    score += 10;
    tips.push(`Bạn liệt kê ${n} kỹ năng. Giữ lại khoảng 5-15 kỹ năng mạnh nhất.`);
  } else {
    score += n * 5;
    tips.push("Nêu ít nhất 5 kỹ năng chính.");
  }
  if (p.experience.length || p.projects.length || p.certificates.length) score += 25;
  else tips.push("Thêm kinh nghiệm, dự án hoặc chứng chỉ làm điểm tựa.");
  return {
    score: clamp(score),
    summary: "Người đọc có thấy ngay bạn mạnh ở đâu không: chức danh, lĩnh vực, bộ kỹ năng.",
    tips,
  };
}

function language(bullets: Bullet[], rules: ReviewRules): Part {
  if (!bullets.length) return { score: 0, summary: "Chưa có dòng mô tả công việc nào.", tips: [NO_LINES] };
  const found = bullets.flatMap((b) => languageIssues(b.line, rules));
  const clean = bullets.filter((b) => !languageIssues(b.line, rules).length).length;
  const tips: string[] = [];
  if (found.includes("Mở đầu chung chung"))
    tips.push('Mở đầu bằng động từ nói rõ bạn làm gì, thay cho "phụ trách", "tham gia", "hỗ trợ".');
  if (found.includes("Quá ngắn")) tips.push("Viết đủ ý: làm gì, bằng cách nào, kết quả ra sao.");
  if (found.includes("Quá dài")) tips.push(`Tách các dòng dài hơn ${MAX_WORDS} từ.`);
  if (found.includes('Có xưng "tôi"')) tips.push('Bỏ chữ "tôi" - CV ngầm hiểu là nói về bạn.');
  if (found.includes("Viết hoa toàn bộ") || found.includes("Dấu câu thừa"))
    tips.push("Không viết hoa cả câu, không dùng dấu câu lặp.");
  return {
    score: clamp((clean / bullets.length) * 100),
    summary: `${clean}/${bullets.length} dòng viết gọn, rõ.`,
    tips,
  };
}

export function reviewProfile(profile: ReviewInput, rules: ReviewRules, target: ReviewTarget | null = null): CvReview {
  const bullets = allBullets(profile);
  const parts: Record<CriterionKey, Part> = {
    position: position(profile),
    relevance: relevance(profile, target),
    evidence: share(
      bullets,
      hasMetric,
      0.6,
      "có con số",
      "Thêm số vào các dòng chính: bao nhiêu khách, doanh số bao nhiêu, trong bao lâu.",
    ),
    outcome: share(
      bullets,
      (l) => hasResult(l, rules),
      0.5,
      "nêu kết quả",
      "Viết cả kết quả, không chỉ việc được giao: tăng, giảm, đạt hay hoàn thành điều gì.",
    ),
    positioning: positioning(profile),
    language: language(bullets, rules),
  };
  const criteria = (Object.keys(CRITERIA_TITLES) as CriterionKey[]).map((key) => ({
    key,
    title: CRITERIA_TITLES[key],
    ...parts[key],
  }));
  const lines = bullets
    .map(({ where, line }) => {
      const issues = [
        ...(hasMetric(line) ? [] : ["Chưa có con số"]),
        ...(hasResult(line, rules) ? [] : ["Chưa nêu kết quả"]),
        ...languageIssues(line, rules),
      ];
      return { where, line, issues, suggestion: suggest(line, rules) };
    })
    .filter((l) => l.issues.length)
    .sort((a, b) => b.issues.length - a.issues.length)
    .slice(0, MAX_LINES);
  return {
    total: clamp(criteria.reduce((s, c) => s + c.score, 0) / criteria.length),
    criteria,
    lines,
    lineCount: bullets.length,
  };
}

// ── Chấm tệp CV tải lên ────────────────────────────────────────────────────────
// Tệp chỉ cho ra chữ, không có trường dữ liệu, nên chấm ít tiêu chí và thô hơn chấm hồ sơ.

export type TextCriterionKey = "contact" | "sections" | "evidence" | "outcome" | "language" | "length";
export type TextCriterion = Omit<ReviewCriterion, "key"> & { key: TextCriterionKey };
export type TextReview = Omit<CvReview, "criteria"> & { criteria: TextCriterion[] };

const BULLET = /^(?:[•●○◦▪▫■□‣⁃∙·➢➤✓✔\-–—*+>]|\d{1,2}[.)])\s+/u;
// Độ dài có chặn trên: dạng không chặn chạy theo bình phương độ dài khi chuỗi không có "@"
const EMAIL = /[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}/i;
/** Dòng và ý dài hơn mức này được cắt trước khi dò (một gạch đầu dòng thật ngắn hơn nhiều). */
const MAX_TEXT_LINE = 600;
const PHONE = /(?<!\d)(?:\+84|0)(?:[\s.-]?\d){9}(?!\d)/;
const LINK = /https?:\/\/|www\./i;

const SECTIONS: Array<{ label: string; terms: string[] }> = [
  { label: "Mục tiêu / giới thiệu", terms: ["muc tieu", "gioi thieu", "tom tat", "objective", "summary", "profile"] },
  { label: "Kinh nghiệm hoặc dự án", terms: ["kinh nghiem", "du an", "experience", "projects", "employment"] },
  { label: "Học vấn", terms: ["hoc van", "trinh do", "dao tao", "education"] },
  { label: "Kỹ năng", terms: ["ky nang", "skills"] },
];

/** Dòng mô tả trong chữ trích từ tệp: ưu tiên dòng có gạch đầu dòng, không có thì lấy các câu đủ dài. */
function textBullets(lines: string[]): string[] {
  const marked: string[] = [];
  let open = false;
  for (const line of lines) {
    if (BULLET.test(line)) {
      marked.push(line.replace(BULLET, ""));
      open = true;
    } else if (open && /^\p{Ll}/u.test(line)) {
      // Câu dài bị ngắt dòng trong PDF: nối vào dòng trước
      marked[marked.length - 1] += ` ${line}`;
    } else open = false;
  }
  if (marked.length >= 3) return marked;
  return lines.filter((l) => words(l).length >= 7 && !EMAIL.test(l) && !PHONE.test(l) && !LINK.test(l));
}

export function reviewCvText(text: string, rules: ReviewRules, pages: number | null = null): TextReview {
  const lines = text
    .split("\n")
    .map((l) => l.trim().slice(0, MAX_TEXT_LINE))
    .filter(Boolean);
  const bullets = textBullets(lines).map((line) => ({ where: "Trong tệp", line: line.slice(0, MAX_TEXT_LINE) }));
  const headings = lines.filter((l) => words(l).length <= 6).map((l) => ` ${norm(l)} `);
  const missing = SECTIONS.filter((s) => !headings.some((h) => s.terms.some((t) => containsTerm(h.trim(), t))));
  const hasEmail = EMAIL.test(text);
  const hasPhone = PHONE.test(text);
  const wordCount = words(text).length;
  const long = wordCount > 900 || (pages ?? 0) > 3;

  const parts: Array<[TextCriterionKey, string, Part]> = [
    [
      "contact",
      "Thông tin liên hệ",
      {
        score: (hasEmail ? 50 : 0) + (hasPhone ? 50 : 0),
        summary: hasEmail && hasPhone ? "Có email và số điện thoại." : "Chưa thấy đủ email và số điện thoại.",
        tips: [...(hasEmail ? [] : ["Ghi email ở đầu CV."]), ...(hasPhone ? [] : ["Ghi số điện thoại ở đầu CV."])],
      },
    ],
    [
      "sections",
      "Đủ mục cơ bản",
      {
        score: clamp(((SECTIONS.length - missing.length) / SECTIONS.length) * 100),
        summary: `Thấy ${SECTIONS.length - missing.length}/${SECTIONS.length} mục qua tiêu đề trong tệp.`,
        tips: missing.length
          ? [`Đặt tiêu đề rõ cho: ${missing.map((s) => s.label).join(", ")}. Bỏ qua nếu tệp đã có mà máy đọc không ra.`]
          : [],
      },
    ],
    [
      "evidence",
      CRITERIA_TITLES.evidence,
      share(bullets, hasMetric, 0.6, "có con số", "Thêm số vào các dòng chính: bao nhiêu, trong bao lâu."),
    ],
    [
      "outcome",
      CRITERIA_TITLES.outcome,
      share(
        bullets,
        (l) => hasResult(l, rules),
        0.5,
        "nêu kết quả",
        "Viết cả kết quả, không chỉ việc được giao: tăng, giảm, đạt hay hoàn thành điều gì.",
      ),
    ],
    ["language", CRITERIA_TITLES.language, language(bullets, rules)],
    [
      "length",
      "Độ dài",
      {
        score: long ? 60 : clamp((wordCount / 200) * 100),
        summary: `Khoảng ${wordCount} từ${pages ? `, ${pages} trang` : ""}.`,
        tips: long
          ? ["Rút còn 1-2 trang, giữ phần liên quan nhất tới vị trí bạn nộp."]
          : wordCount < 200
            ? ["CV còn ngắn. Kể rõ hơn việc đã làm và kết quả."]
            : [],
      },
    ],
  ];
  const criteria = parts.map(([key, title, part]) => ({ key, title, ...part }));
  const flagged = bullets
    .map(({ where, line }) => ({
      where,
      line,
      issues: [
        ...(hasMetric(line) ? [] : ["Chưa có con số"]),
        ...(hasResult(line, rules) ? [] : ["Chưa nêu kết quả"]),
        ...languageIssues(line, rules),
      ],
      suggestion: suggest(line, rules),
    }))
    .filter((l) => l.issues.length)
    .sort((a, b) => b.issues.length - a.issues.length)
    .slice(0, MAX_LINES);
  return {
    total: clamp(criteria.reduce((s, c) => s + c.score, 0) / criteria.length),
    criteria,
    lines: flagged,
    lineCount: bullets.length,
  };
}
