import { JOB_LEVELS, JOB_LEVEL_LABELS, type JobLevel } from "@/lib/jobboard";
import { foldVi } from "@/lib/utils";

/**
 * Phân loại hồ sơ ứng viên BẰNG QUY TẮC (không AI): cấp bậc, nhóm ứng viên theo bốn nhóm dịch vụ của sharejob.vn,
 * và gợi ý lĩnh vực theo từ khoá của danh mục. Đầu vào là hồ sơ ứng viên đã tự kiểm tra và lưu (hoặc bản nháp đọc từ tệp
 * CV, chỉ để hiện cho chính ứng viên). Nhãn là ước lượng để chuyên viên lọc danh sách, không phải đánh giá năng lực:
 * ứng viên xem được nhãn của mình, tự chọn lại cấp bậc và nhóm, hoặc tắt hẳn việc phân loại hồ sơ của mình.
 */

export const CAREER_LEVELS = JOB_LEVELS;
export type CareerLevel = JobLevel;
export const CAREER_LEVEL_LABELS = JOB_LEVEL_LABELS;

/** Cùng mã với bốn nhóm phí tuyển hộ (`PlanId` ở src/lib/fee-schedule.ts). */
export const CANDIDATE_SEGMENTS = ["pro", "early", "worker", "technician"] as const;
export type CandidateSegment = (typeof CANDIDATE_SEGMENTS)[number];
export const CANDIDATE_SEGMENT_LABELS: Record<CandidateSegment, string> = {
  pro: "Chuyên viên",
  early: "Thực tập sinh, mới tốt nghiệp",
  worker: "Lao động phổ thông",
  technician: "Kỹ thuật viên",
};

export const isCareerLevel = (v: unknown): v is CareerLevel =>
  typeof v === "string" && (CAREER_LEVELS as readonly string[]).includes(v);
export const isCandidateSegment = (v: unknown): v is CandidateSegment =>
  typeof v === "string" && (CANDIDATE_SEGMENTS as readonly string[]).includes(v);

export type ClassifyRules = {
  /** Dưới số năm này (và từ 1 năm) là "Nhân viên". */
  juniorMaxYears: number;
  /** Từ số năm này là "Chuyên viên cao cấp". */
  seniorMinYears: number;
  internWords: string[];
  seniorWords: string[];
  leadWords: string[];
  managerWords: string[];
  workerWords: string[];
  technicianWords: string[];
};

export const DEFAULT_CLASSIFY_WORDS = {
  internWords: "thực tập, thực tập sinh, intern, internship, trainee, học việc",
  seniorWords: "senior, cao cấp, chuyên gia, principal, expert",
  leadWords:
    "trưởng nhóm, team lead, team leader, leader, tổ trưởng, chuyền trưởng, tech lead, technical lead, supervisor, ^giám sát",
  managerWords:
    "giám đốc, phó giám đốc, trưởng phòng, phó phòng, trưởng bộ phận, ^quản lý, manager, director, head of, ceo, cto, cfo, coo",
  workerWords:
    "công nhân, lao động phổ thông, tạp vụ, nhân viên bảo vệ, ^bảo vệ, phụ kho, bốc xếp, nhân viên đóng gói, ^đóng gói, phụ bếp, nhân viên giao hàng, ^giao hàng, shipper, lái xe, tài xế, giúp việc, may công nghiệp",
  technicianWords:
    "kỹ thuật viên, thợ điện, thợ hàn, thợ máy, thợ cơ khí, thợ sửa chữa, thợ bảo trì, thợ cơ điện, thợ điện lạnh, vận hành máy, nhân viên bảo trì, ^bảo trì, nhân viên bảo dưỡng, technician, thợ cnc, vận hành cnc, đứng máy cnc",
} as const;

/** Dấu đứng đầu một cụm từ trong Cài đặt: chỉ khớp khi chức danh BẮT ĐẦU bằng cụm đó. */
export const STARTS_WITH_MARK = "^";

/**
 * Tách chuỗi "a, b, c" trong Cài đặt thành danh sách từ đã bỏ dấu, bỏ mục rỗng và trùng. Cụm viết "^quản lý" chỉ khớp
 * chức danh bắt đầu bằng "quản lý" ("Quản lý cửa hàng"), không khớp "Nhân viên quản lý đơn hàng": các từ một nghĩa
 * không rõ nên viết kiểu này hoặc viết thành cụm đầy đủ ("nhân viên bảo vệ").
 */
export function classifyWords(text: string): string[] {
  const out = new Set<string>();
  for (const piece of text.slice(0, 4000).split(/[,\n;]/)) {
    const start = piece.trim().startsWith(STARTS_WITH_MARK);
    const word = foldVi(piece)
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (word.length >= 2 && word.length <= 60) out.add(start ? `${STARTS_WITH_MARK}${word}` : word);
  }
  return [...out];
}

const padded = (s: string) =>
  ` ${foldVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
/** Cụm đầu tiên khớp một trong các chức danh (mỗi chức danh đã qua `padded`). */
const hit = (titles: readonly string[], words: readonly string[]) =>
  words.find((w) =>
    w.startsWith(STARTS_WITH_MARK)
      ? titles.some((t) => t.startsWith(` ${w.slice(1)} `))
      : titles.some((t) => t.includes(` ${w} `)),
  ) ?? null;

export type ClassifyInput = {
  targetTitle: string;
  /** Chức danh các vị trí đã làm, vị trí hiện tại (hoặc mới nhất) đứng đầu. */
  titles: string[];
  /** Số năm kinh nghiệm đã gộp khoảng trùng (xem `yearsOfExperience`). */
  years: number;
};

export type Classification = {
  level: CareerLevel;
  segment: CandidateSegment;
  years: number;
  /** Vì sao ra nhãn này, viết cho ứng viên đọc. */
  reason: string;
};

/**
 * Cấp bậc theo thứ tự ưu tiên: chức danh quản lý → trưởng nhóm → lao động phổ thông (luôn là "Nhân viên") → thực tập →
 * số năm kinh nghiệm.
 * Chức danh xét là chức danh mục tiêu và vị trí hiện tại (không xét vị trí cũ: từng thực tập không có nghĩa là đang thực tập).
 */
export function classifyCandidate(input: ClassifyInput, rules: ClassifyRules): Classification {
  const years = Math.max(0, Math.floor(input.years));
  const current = [input.targetTitle, input.titles[0] ?? ""].filter(Boolean).map((t) => padded(t.slice(0, 200)));

  let level: CareerLevel;
  let reason: string;
  const manager = hit(current, rules.managerWords);
  const lead = hit(current, rules.leadWords);
  const intern = hit(current, rules.internWords);
  const senior = hit(current, rules.seniorWords);
  const worker = !hit(current, rules.technicianWords) && hit(current, rules.workerWords);
  if (manager) {
    level = "manager";
    reason = "chức danh hiện tại hoặc chức danh mục tiêu là vị trí quản lý";
  } else if (lead) {
    level = "lead";
    reason = "chức danh hiện tại hoặc chức danh mục tiêu là vị trí trưởng nhóm";
  } else if (worker) {
    // Lao động phổ thông không xếp theo thang chuyên viên: "Chuyên viên cao cấp" hay "Mới tốt nghiệp" đều sai nghĩa
    level = "junior";
    reason = "chức danh thuộc nhóm lao động phổ thông, không xếp cấp theo số năm";
  } else if (intern && years < 1) {
    level = "intern";
    reason = "chức danh là vị trí thực tập và chưa đủ 1 năm kinh nghiệm";
  } else if (years < 1) {
    level = "fresher";
    reason = "chưa đủ 1 năm kinh nghiệm làm việc";
  } else if (senior || years >= rules.seniorMinYears) {
    level = "senior";
    reason = senior ? "chức danh ghi rõ cấp cao" : `từ ${rules.seniorMinYears} năm kinh nghiệm`;
  } else if (years <= rules.juniorMaxYears) {
    level = "junior";
    reason = `${years} năm kinh nghiệm`;
  } else {
    level = "middle";
    reason = `${years} năm kinh nghiệm`;
  }

  let segment: CandidateSegment;
  if (hit(current, rules.technicianWords)) segment = "technician";
  else if (hit(current, rules.workerWords)) segment = "worker";
  else if (level === "intern" || level === "fresher") segment = "early";
  else segment = "pro";

  return { level, segment, years, reason };
}

type ExperienceLike = { title: string; startDate: string; endDate?: string; isCurrent?: boolean };

/** Chức danh của vị trí hiện tại; không có vị trí hiện tại thì vị trí kết thúc gần nhất (theo "MM/YYYY"). */
export function latestTitle(experience: ExperienceLike[]): string {
  const stamp = (d: string | undefined) => {
    const m = /^(\d{2})\/(\d{4})$/.exec(d ?? "");
    return m ? Number(m[2]) * 12 + Number(m[1]) : 0;
  };
  const current = experience.find((e) => e.isCurrent && e.title);
  if (current) return current.title;
  let best: ExperienceLike | null = null;
  for (const e of experience) {
    if (!e.title) continue;
    if (
      !best ||
      stamp(e.endDate) > stamp(best.endDate) ||
      (stamp(e.endDate) === stamp(best.endDate) && stamp(e.startDate) > stamp(best.startDate))
    )
      best = e;
  }
  return best?.title ?? "";
}

/** Nhãn lưu kèm hồ sơ. `off`: ứng viên chọn không phân loại hồ sơ của mình - khi đó không lưu nhãn nào. */
export type StoredClassification = {
  level: CareerLevel | null;
  levelSelf: boolean;
  segment: CandidateSegment | null;
  segmentSelf: boolean;
  off: boolean;
};

export const CLASSIFICATION_OFF: StoredClassification = {
  level: null,
  levelSelf: false,
  segment: null,
  segmentSelf: false,
  off: true,
};

export type ClassifyChoice = { level?: CareerLevel | ""; segment?: CandidateSegment | "" };

/**
 * Nhãn lưu kèm hồ sơ. `choice` là cấp bậc và nhóm ứng viên tự chọn ("" = để hệ thống tính): tự chọn thì giữ đúng lựa
 * chọn đó. Chỉ tự chọn cấp bậc thì nhóm vẫn theo nghề trong chức danh (xem `segmentForLevel`).
 */
export function classifyProfile(
  profile: { targetTitle: string; experience: ExperienceLike[] },
  years: number,
  rules: ClassifyRules,
  choice: ClassifyChoice = {},
): StoredClassification & { auto: Classification } {
  const title = latestTitle(profile.experience);
  const auto = classifyCandidate({ targetTitle: profile.targetTitle, titles: title ? [title] : [], years }, rules);
  const level = choice.level || auto.level;
  return {
    level,
    levelSelf: Boolean(choice.level),
    segment: choice.segment || (choice.level ? segmentForLevel(auto.segment, level) : auto.segment),
    segmentSelf: Boolean(choice.segment),
    off: false,
    auto,
  };
}

/** Nhóm ứng viên khi cấp bậc do ứng viên tự chọn: giữ nhóm theo nghề, chỉ đổi giữa "mới đi làm" và "chuyên viên". */
export function segmentForLevel(segment: CandidateSegment, level: CareerLevel): CandidateSegment {
  if (segment === "worker" || segment === "technician") return segment;
  return level === "intern" || level === "fresher" ? "early" : "pro";
}

export type FieldKeywords = { id: string; name: string; keywords: string[] };

/**
 * Gợi ý lĩnh vực trong danh mục theo từ khoá (tên lĩnh vực cũng là một từ khoá). Chức danh tính nặng hơn kỹ năng.
 * Chỉ để điền sẵn ô chọn lĩnh vực cho ứng viên xem lại, không tự lưu.
 */
export function suggestFields(
  input: { titles: string[]; skills: string[] },
  fields: FieldKeywords[],
  limit = 3,
): string[] {
  const titles = padded(input.titles.slice(0, 13).join(" | ").slice(0, 2000));
  const skills = padded(input.skills.slice(0, 40).join(" | ").slice(0, 3000));
  const scored: Array<{ id: string; score: number }> = [];
  for (const field of fields) {
    const words = classifyWords([field.name, ...field.keywords].join(","));
    let score = 0;
    for (const w of words) {
      // Từ khoá 2 ký tự ("ai", "hr") chỉ tính khi đứng trong chức danh, tránh khớp nhầm trong kỹ năng
      if (titles.includes(` ${w} `)) score += 3;
      else if (w.length > 2 && skills.includes(` ${w} `)) score += 1;
    }
    if (score > 0) scored.push({ id: field.id, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.id);
}
