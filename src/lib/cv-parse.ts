import { containsIdNumber } from "@/lib/sensitive-id";
import { foldVi } from "@/lib/utils";

/**
 * Đọc chữ của một tệp CV (PDF, Word, ảnh đã nhận dạng chữ) thành hồ sơ có cấu trúc BẰNG QUY TẮC, chạy tại chỗ.
 * Không gọi AI, không gọi mạng, không lưu gì. Kết quả chỉ là bản nháp để ứng viên kiểm tra rồi mới lưu:
 * mọi dữ kiện đều chép từ chữ trong tệp, thiếu thì để trống (không đoán tháng, không tự đặt tên công ty).
 *
 * Chữ trong tệp do người dùng quyết định: mỗi dòng bị cắt ở `LINE_MAX`, số dòng ở `CV_PARSE_MAX_LINES`, và không có
 * biểu thức chính quy nào lồng vòng lặp hay có nhiều `\s*` liền nhau (xem tests/unit/cv-parse.test.ts, phần thời gian).
 */

export const CV_PARSE_MAX_LINES = 2500;
const LINE_MAX = 400;

export type CvSection =
  | "contact"
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "languages"
  | "certificates"
  | "projects"
  | "activities";
type AnySection = CvSection | "awards" | "references" | "interests" | "other";

export type ParsedExperience = {
  company: string;
  title: string;
  /** "MM/YYYY", hoặc rỗng khi tệp chỉ ghi năm (xem `startYear`) - không tự đặt tháng. */
  startDate: string;
  endDate: string;
  startYear: number | null;
  endYear: number | null;
  isCurrent: boolean;
  location: string;
  bullets: string[];
};
export type ParsedEducation = {
  schoolName: string;
  major: string;
  degree: string;
  startYear: number | null;
  endYear: number | null;
  gpa: string;
};
export type ParsedProject = { name: string; role: string; link: string; bullets: string[] };
export type ParsedActivity = { name: string; role: string; bullets: string[] };
export type ParsedLanguage = { name: string; level: string };
export type ParsedCertificate = { name: string; issuer: string; year: number | null };

export type ParsedCv = {
  lang: "vi" | "en";
  fullName: string;
  email: string;
  phone: string;
  city: string;
  birthYear: number | null;
  targetTitle: string;
  /** Tệp không ghi chức danh mục tiêu: lấy chức danh của vị trí hiện tại (hoặc đầu tiên) */
  targetTitleInferred: boolean;
  /** Tên nơi ở đúng như tệp ghi khi nó là tên cũ / tên gọi khác đã được đổi sang tên trong danh mục (`city`) */
  cityAlias: string;
  links: { linkedin: string; portfolio: string; github: string };
  experience: ParsedExperience[];
  education: ParsedEducation[];
  projects: ParsedProject[];
  activities: ParsedActivity[];
  skills: string[];
  languages: ParsedLanguage[];
  certificates: ParsedCertificate[];
  /** Các mục nhận ra được theo tiêu đề trong tệp. */
  sections: CvSection[];
  /** Tệp có dòng chứa số giấy tờ tuỳ thân: dòng đó đã bị bỏ, không vào bản nháp. */
  droppedIdNumber: boolean;
  /** Tệp có mục người tham chiếu: bỏ qua cả mục (dữ liệu của người khác). */
  skippedReferences: boolean;
};

export type ProvinceName = { name: string; aliases: string[] };
export type ParseOptions = { provinces?: ProvinceName[]; now?: Date };

type Line = { raw: string; fold: string };

const HEADINGS: Record<AnySection, string[]> = {
  contact: [
    "thong tin lien he",
    "thong tin ca nhan",
    "lien he",
    "contact",
    "contacts",
    "contact information",
    "contact info",
    "contact details",
    "personal information",
    "personal details",
    "personal info",
  ],
  summary: [
    "muc tieu nghe nghiep",
    "muc tieu",
    "gioi thieu",
    "gioi thieu ban than",
    "tom tat",
    "tom tat ban than",
    "tong quan",
    "ve toi",
    "summary",
    "professional summary",
    "career objective",
    "career objectives",
    "objective",
    "objectives",
    "about me",
    "about",
    "profile",
    "career summary",
    "overview",
    "dinh huong nghe nghiep",
  ],
  experience: [
    "kinh nghiem lam viec",
    "kinh nghiem",
    "kinh nghiem nghe nghiep",
    "kinh nghiem cong tac",
    "qua trinh cong tac",
    "qua trinh lam viec",
    "lich su lam viec",
    "work experience",
    "work experiences",
    "experience",
    "experiences",
    "professional experience",
    "employment history",
    "work history",
    "working experience",
    "employment",
    "career history",
  ],
  education: [
    "hoc van",
    "trinh do hoc van",
    "qua trinh hoc tap",
    "dao tao",
    "qua trinh dao tao",
    "education",
    "academic background",
    "education training",
    "academic",
    "educational background",
  ],
  skills: [
    "ky nang",
    "ky nang chuyen mon",
    "cac ky nang",
    "ky nang mem",
    "ky nang cong viec",
    "ky nang nghe nghiep",
    "ky nang tin hoc",
    "tin hoc",
    "skills",
    "skill",
    "technical skills",
    "key skills",
    "core skills",
    "professional skills",
    "soft skills",
    "hard skills",
    "core competencies",
    "competencies",
    "expertise",
    "tech stack",
    "technologies",
  ],
  languages: [
    "ngoai ngu",
    "ngon ngu",
    "trinh do ngoai ngu",
    "languages",
    "language",
    "language skills",
    "foreign languages",
  ],
  certificates: [
    "chung chi",
    "chung nhan",
    "bang cap",
    "chung chi khoa hoc",
    "khoa hoc",
    "certificates",
    "certifications",
    "certification",
    "certificate",
    "licenses",
    "licenses certifications",
    "courses",
    "training",
  ],
  projects: [
    "du an",
    "du an ca nhan",
    "du an tieu bieu",
    "du an da tham gia",
    "du an noi bat",
    "projects",
    "project",
    "personal projects",
    "key projects",
    "side projects",
  ],
  activities: [
    "hoat dong",
    "hoat dong ngoai khoa",
    "hoat dong xa hoi",
    "hoat dong tinh nguyen",
    "tinh nguyen",
    "activities",
    "extracurricular activities",
    "extracurricular",
    "volunteer",
    "volunteering",
    "volunteer experience",
  ],
  awards: [
    "giai thuong",
    "thanh tich",
    "danh hieu",
    "danh hieu giai thuong",
    "giai thuong thanh tich",
    "awards",
    "honors",
    "achievements",
    "honors awards",
    "awards honors",
  ],
  references: [
    "nguoi tham chieu",
    "thong tin nguoi tham chieu",
    "nguoi gioi thieu",
    "thong tin nguoi gioi thieu",
    "nguoi xac nhan",
    "tham chieu",
    "nguoi lien he khan cap",
    "lien he khan cap",
    "references",
    "reference",
    "referees",
    "referee",
    "professional references",
    "emergency contact",
  ],
  interests: ["so thich", "interests", "hobbies", "hobbies interests"],
  other: ["thong tin them", "thong tin khac", "thong tin bo sung", "additional information", "additional info"],
};

/** Khoá so tiêu đề: chỉ chữ cái, bỏ "và" / "and", bỏ khoảng trắng (tiêu đề giãn chữ "K I N H N G H I Ệ M" cũng khớp). */
const headingKey = (fold: string) =>
  fold
    .replace(/[^a-z ]+/g, " ")
    .split(" ")
    .filter((w) => w && w !== "va" && w !== "and")
    .join("");

const HEADING_KEYS = new Map<string, AnySection>();
for (const [section, names] of Object.entries(HEADINGS) as Array<[AnySection, string[]]>)
  for (const name of names) HEADING_KEYS.set(headingKey(name), section);

/** Mục có thể viết ngay trên dòng tiêu đề ("Kỹ năng: Excel, Word"). */
const INLINE_SECTIONS = new Set<AnySection>(["skills", "languages", "certificates", "interests"]);

const BULLET = /^(?:[-–—•·●▪◦*+✓✔➢➤►■□○◆❖»>]|\d{1,2}[.)])\s+/u;
const isBullet = (raw: string) => BULLET.test(raw);
const unbullet = (raw: string) => raw.replace(BULLET, "").trim();

/**
 * Bỏ dấu, chữ thường, GIỮ NGUYÊN ĐỘ DÀI: vị trí tìm được trên chuỗi đã bỏ dấu dùng để cắt chuỗi gốc. Chữ tiếng Việt
 * (đã chuẩn hoá NFC) luôn giữ độ dài; chữ khác (ví dụ Hangul) bị tách khi bỏ dấu nên xử lý từng ký tự.
 */
function fold(s: string): string {
  const f = foldVi(s);
  if (f.length === s.length) return f;
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = foldVi(s[i]);
    out += c.length === 1 ? c : s[i];
  }
  return out;
}
/** Chuỗi đã bỏ dấu, mọi ký tự không phải chữ/số thành khoảng trắng, có khoảng trắng hai đầu: dò từ nguyên vẹn bằng includes. */
const wordsOf = (folded: string) => ` ${folded.replace(/[^a-z0-9]+/g, " ").trim()} `;
const hasAny = (padded: string, words: readonly string[]) => words.some((w) => padded.includes(` ${w} `));
const countAny = (padded: string, words: readonly string[]) =>
  words.reduce((n, w) => n + (padded.includes(` ${w} `) ? 1 : 0), 0);

function cut(s: string, max: number): string {
  const t = s.trim();
  if (t.length <= max) return t;
  const head = t.slice(0, max);
  const at = head.lastIndexOf(" ");
  return (at > max * 0.6 ? head.slice(0, at) : head).trim();
}

// ---------- Chuẩn bị dòng và tách mục ----------

const ID_LABEL =
  /(?:cccd|cmnd|cmtnd|can cuoc|chung minh nhan dan|chung minh thu|so dinh danh|dinh danh ca nhan|ho chieu|passport|id card|national id|identity card)/;
/** Dòng chỉ có số (hoặc mã hộ chiếu kiểu B1234567), đứng ngay sau dòng nhãn giấy tờ */
const BARE_NUMBER = /^[A-Za-z]?[\d .-]{6,24}$/;

/**
 * Dòng có số giấy tờ tuỳ thân, dò RỘNG hơn `containsIdNumber` (bộ dò chung của các ô tự do) vì chữ rút từ PDF / ảnh hay
 * bị chèn khoảng trắng: "0010 9901 2345", "0 0 1 0 ...", "CMND: 123 456 789". Chỉ dùng để BỎ dòng khỏi bản nháp, nên
 * bắt nhầm một dòng thường cũng không hại (ứng viên tự gõ lại), còn bắt sót thì số đó vào hồ sơ.
 */
function hasIdNumber(raw: string, folded: string): boolean {
  if (containsIdNumber(raw)) return true;
  const compact = raw.replace(/(\d)[ .-]+(?=\d)/g, "$1");
  if (/(?<!\d)0\d{11}(?!\d)/.test(compact)) return true;
  return ID_LABEL.test(folded) && /\d{6}|[A-Za-z]\d{6}/.test(compact);
}

function prepare(text: string): { lines: Line[]; droppedIdNumber: boolean } {
  const out: Line[] = [];
  let droppedIdNumber = false;
  let afterIdLabel = false;
  const rows = text.normalize("NFC").replace(/\r/g, "").split("\n");
  for (const row of rows) {
    if (out.length >= CV_PARSE_MAX_LINES) break;
    let raw = row.replace(/\t/g, " ").trim().slice(0, LINE_MAX);
    if (!raw) continue;
    // Chữ giãn cách "K I N H  N G H I Ệ M": ghép lại để còn nhận ra tiêu đề
    if (raw.length <= 80 && /^\p{L}(?: \p{L}){3,}$/u.test(raw)) raw = raw.replace(/ /g, "");
    const folded = fold(raw);
    // Nhãn giấy tờ đứng riêng một dòng ("Số CMND" / "Hộ chiếu:"), số nằm ở dòng kế: bỏ cả hai
    const labelOnly = raw.length <= 40 && ID_LABEL.test(folded) && !/\d/.test(raw);
    if (hasIdNumber(raw, folded) || labelOnly || (afterIdLabel && BARE_NUMBER.test(raw))) {
      droppedIdNumber = true;
      afterIdLabel = labelOnly;
      continue;
    }
    afterIdLabel = false;
    out.push({ raw, fold: folded });
  }
  return { lines: out, droppedIdNumber };
}

function headingOf(line: Line): { section: AnySection; rest: string } | null {
  if (line.raw.length <= 48) {
    const section = HEADING_KEYS.get(headingKey(line.fold));
    if (section) return { section, rest: "" };
  }
  const colon = line.raw.indexOf(":");
  if (colon > 1 && colon <= 40) {
    const section = HEADING_KEYS.get(headingKey(line.fold.slice(0, colon)));
    const rest = line.raw.slice(colon + 1).trim();
    if (section && INLINE_SECTIONS.has(section) && rest) return { section, rest };
    // "Người tham chiếu: Ông ... - 09..." viết trên một dòng: vẫn là mục người tham chiếu, bỏ luôn phần sau dấu hai chấm
    if (section === "references") return { section, rest: "" };
  }
  return null;
}

function splitSections(lines: Line[]): { header: Line[]; sections: Map<AnySection, Line[]> } {
  const header: Line[] = [];
  const sections = new Map<AnySection, Line[]>();
  let current: Line[] = header;
  for (const line of lines) {
    const h = headingOf(line);
    if (!h) {
      current.push(line);
      continue;
    }
    current = sections.get(h.section) ?? [];
    sections.set(h.section, current);
    if (h.rest) current.push({ raw: h.rest, fold: fold(h.rest) });
    // Dòng tiêu đề của mục người tham chiếu có thể mang luôn tên và liên hệ của họ: xếp cả dòng vào mục đó để bị bỏ
    else if (h.section === "references") current.push(line);
  }
  return { header, sections };
}

// ---------- Ngày tháng ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAME =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const YEAR = "(?:19|20)\\d{2}";
const P_NUM = `(?:\\d{1,2}[/.\\-])?(?:0?[1-9]|1[0-2])[/.\\-]${YEAR}`;
const P_VI = `(?:thang|thg|t)\\.? ?(?:0?[1-9]|1[0-2])[ ,/\\-]{1,2}(?:nam )?${YEAR}`;
const P_EN = `${MONTH_NAME}\\.?,? ?${YEAR}`;
const POINT = `(?:${P_VI}|${P_EN}|${P_NUM}|${YEAR})`;
const PRESENT = "(?:nay|hien tai|hien nay|present|now|current|today|ongoing)";
const SEP = " ?(?:-|–|—|~|→|to|den|toi|until|till) ?";
const RANGE = new RegExp(`(?<![\\d/.a-z])(${POINT})${SEP}(${POINT}|${PRESENT})(?![\\da-z])`);
const SINGLE_YEAR = new RegExp(`(?<![\\d/.])(${YEAR})(?![\\d])`);

type Point = { month: number | null; year: number };
type Range = { start: Point; end: Point | null; current: boolean; index: number; length: number };

function parsePoint(s: string): Point | null {
  const years = s.match(/(?:19|20)\d{2}/g);
  if (!years) return null;
  const year = Number(years[years.length - 1]);
  const name = MONTHS.findIndex((m) => s.includes(m));
  // "may" cũng là chữ tiếng Việt không dấu: chỉ nhận tên tháng khi không có số tháng
  const nums = s.slice(0, s.lastIndexOf(String(year))).match(/\d{1,2}/g);
  let month: number | null = null;
  if (nums?.length) month = Number(nums[nums.length - 1]);
  else if (name >= 0) month = name + 1;
  if (month !== null && (month < 1 || month > 12)) month = null;
  return { month, year };
}

function findRange(folded: string, maxYear: number): Range | null {
  const m = RANGE.exec(folded);
  if (!m) return null;
  const start = parsePoint(m[1]);
  if (!start || start.year < 1950 || start.year > maxYear) return null;
  const current = !/\d/.test(m[2]);
  const end = current ? null : parsePoint(m[2]);
  if (!current && (!end || end.year < start.year || end.year > maxYear)) return null;
  return { start, end, current, index: m.index, length: m[0].length };
}

const monthYear = (p: Point | null) => (p && p.month !== null ? `${String(p.month).padStart(2, "0")}/${p.year}` : "");

/** Bỏ khoảng ngày khỏi dòng, gọn dấu phân cách thừa ở hai đầu. */
function withoutRange(raw: string, r: Range): string {
  return `${raw.slice(0, r.index)} ${raw.slice(r.index + r.length)}`
    .replace(/[()[\]]/g, " ")
    .replace(/ {2,}/g, " ")
    .replace(/^[\s|:,;–—-]+|[\s|:,;–—-]+$/g, "")
    .trim();
}

// ---------- Từ nhận diện ----------

const COMPANY_WORDS = [
  "cong ty",
  "cty",
  "tnhh",
  "co phan",
  "cp",
  "jsc",
  "ltd",
  "corp",
  "corporation",
  "inc",
  "llc",
  "group",
  "tap doan",
  "ngan hang",
  "bank",
  "company",
  "studio",
  "agency",
  "technologies",
  "technology",
  "solutions",
  "software",
  "holdings",
  "chi nhanh",
  "xi nghiep",
  "nha may",
  "benh vien",
  "sieu thi",
  "cua hang",
  "trung tam",
  "dai hoc",
  "cao dang",
  "hoc vien",
  "university",
  "media",
  "logistics",
  "global",
  "international",
  "services",
  "tong cong ty",
  "van phong",
  "hop tac xa",
  "doanh nghiep",
  "co so",
  "khach san",
  "nha hang",
  "hotel",
  "restaurant",
  "shop",
  "store",
  "clinic",
  "phong kham",
];

const TITLE_WORDS = [
  "nhan vien",
  "chuyen vien",
  "truong phong",
  "truong nhom",
  "truong bo phan",
  "pho phong",
  "giam doc",
  "pho giam doc",
  "quan ly",
  "thuc tap",
  "thuc tap sinh",
  "intern",
  "internship",
  "trainee",
  "developer",
  "engineer",
  "manager",
  "lead",
  "leader",
  "executive",
  "specialist",
  "designer",
  "ke toan",
  "lap trinh vien",
  "ky su",
  "tu van",
  "tu van vien",
  "analyst",
  "assistant",
  "officer",
  "director",
  "head",
  "staff",
  "associate",
  "consultant",
  "tester",
  "tro ly",
  "thu ky",
  "giao vien",
  "giang vien",
  "cong nhan",
  "ky thuat vien",
  "le tan",
  "phuc vu",
  "ban hang",
  "writer",
  "editor",
  "bien tap vien",
  "phien dich",
  "bien dich",
  "kiem toan",
  "recruiter",
  "supervisor",
  "giam sat",
  "coordinator",
  "dieu phoi",
  "freelancer",
  "cong tac vien",
  "founder",
  "ceo",
  "cto",
  "cfo",
  "accountant",
  "teacher",
  "programmer",
  "architect",
  "administrator",
  "operator",
  "telesales",
  "sales",
  "marketer",
  "bao ve",
  "lai xe",
  "tai xe",
  "dau bep",
  "pha che",
  "thu ngan",
  "thu kho",
  "representative",
  "technician",
  "to truong",
  "chuyen gia",
  "nhan su",
  "content creator",
  "copywriter",
  "product owner",
  "scrum master",
  "business analyst",
  "data analyst",
  "data engineer",
  "data scientist",
  "devops",
  "qa",
  "qc",
  "kcs",
  "cskh",
  "cham soc khach hang",
];

const SCHOOL_WORDS = [
  "dai hoc",
  "cao dang",
  "hoc vien",
  "university",
  "college",
  "institute",
  "academy",
  "school",
  "thpt",
  "trung cap",
  "polytechnic",
  "dh",
  "hv",
];

/** "trường" và "trưởng" bỏ dấu giống nhau: chữ "truong" chỉ tính là trường học khi dòng gốc viết "trường" hoặc không dấu. */
function hasSchoolWord(raw: string, folded: string): boolean {
  const padded = wordsOf(folded);
  if (hasAny(padded, SCHOOL_WORDS)) return true;
  if (!padded.includes(" truong ")) return false;
  return raw.toLocaleLowerCase("vi").includes("trường") || raw === folded || raw.toLowerCase() === folded;
}

/** Từ chỉ bằng cấp, xếp cụm dài trước để "thạc sĩ quản trị kinh doanh" không bị bắt thành "thạc sĩ" rồi sót. */
const DEGREE_WORDS = [
  "bachelor of science",
  "bachelor of arts",
  "bachelor of engineering",
  "master of science",
  "master of arts",
  "master of business administration",
  "bachelor",
  "master",
  "doctor",
  "engineer",
  "associate degree",
  "diploma",
  "cu nhan",
  "ky su",
  "thac si",
  "tien si",
  "cao dang",
  "trung cap",
  "mba",
  "phd",
  "bsc",
  "msc",
  "b.sc",
  "m.sc",
];

/** `enOnly`: từ chỉ được coi là tên ngôn ngữ trong CV tiếng Anh ("thai" trong CV tiếng Việt là "thái độ", "Thái Nguyên"). */
const LANGUAGE_NAMES: Array<{ words: string[]; exams: string[]; enOnly?: string[] }> = [
  { words: ["tieng anh", "anh van", "anh ngu", "english"], exams: ["ielts", "toeic", "toefl", "vstep", "aptis"] },
  { words: ["tieng nhat", "nhat ngu", "japanese"], exams: ["jlpt", "nat test"] },
  { words: ["tieng han", "han ngu", "korean"], exams: ["topik"] },
  { words: ["tieng trung", "hoa ngu", "trung van", "chinese", "mandarin"], exams: ["hsk", "tocfl"] },
  { words: ["tieng phap", "french"], exams: ["delf", "dalf", "tcf"] },
  { words: ["tieng duc", "german"], exams: ["testdaf", "goethe"] },
  { words: ["tieng nga", "russian"], exams: [] },
  { words: ["tieng tay ban nha", "spanish"], exams: ["dele"] },
  { words: ["tieng thai"], exams: [], enOnly: ["thai"] },
  { words: ["tieng viet", "vietnamese"], exams: [] },
];
const LANGUAGE_LABEL_VI = [
  "Tiếng Anh",
  "Tiếng Nhật",
  "Tiếng Hàn",
  "Tiếng Trung",
  "Tiếng Pháp",
  "Tiếng Đức",
  "Tiếng Nga",
  "Tiếng Tây Ban Nha",
  "Tiếng Thái",
  "Tiếng Việt",
];
const LANGUAGE_LABEL_EN = [
  "English",
  "Japanese",
  "Korean",
  "Chinese",
  "French",
  "German",
  "Russian",
  "Spanish",
  "Thai",
  "Vietnamese",
];

const TITLE_LABEL = /^(?:vi tri|chuc danh|chuc vu|position|job title|title|role|vai tro) ?: ?/;
const COMPANY_LABEL = /^(?:cong ty|company|don vi|noi lam viec|employer|to chuc|organization) ?: ?/;
/** Nhãn mở đầu phần mô tả: bỏ nhãn, giữ phần sau (nếu có). */
const BODY_LABEL =
  /^(?:mo ta cong viec|mo ta|nhiem vu|trach nhiem|cong viec chinh|cong viec|thanh tich|ket qua|responsibilities|responsibility|achievements|description|duties|key achievements|main tasks|tasks) ?: ?/;

const PART_SPLIT = /\s[|–—·•]\s|\s-\s|\s@\s|\sat\s|\stại\s|\stai\s/i;
const splitParts = (s: string) =>
  s
    .split(PART_SPLIT)
    .map((p) => p.replace(/^[\s,;:]+|[\s,;:]+$/g, ""))
    .filter(Boolean);

type ProvinceKey = { name: string; key: string; label: string; alias: boolean };
const PROVINCE_KEYS = new WeakMap<ProvinceName[], ProvinceKey[]>();
/** Khoá so của tên tỉnh/thành và tên gọi khác, tính một lần cho mỗi danh mục (không tính lại ở từng dòng). */
function provinceKeys(provinces: ProvinceName[]): ProvinceKey[] {
  let keys = PROVINCE_KEYS.get(provinces);
  if (!keys) {
    keys = provinces.flatMap((p) =>
      [p.name, ...p.aliases].map((label, i) => ({
        name: p.name,
        key: wordsOf(fold(label)).trim(),
        label,
        alias: i > 0,
      })),
    );
    PROVINCE_KEYS.set(provinces, keys);
  }
  return keys;
}

function matchProvince(folded: string, provinces: ProvinceName[], loose: boolean): ProvinceKey | null {
  const padded = wordsOf(folded);
  let best: ProvinceKey | null = null;
  for (const k of provinceKeys(provinces)) {
    // Chữ viết tắt ngắn (HN, HP...) chỉ nhận ở dòng đã ghi rõ là địa chỉ
    if (k.key.length < (loose ? 2 : 5)) continue;
    if (k.key.length > (best?.key.length ?? 0) && padded.includes(` ${k.key} `)) best = k;
  }
  return best;
}

const findProvince = (folded: string, provinces: ProvinceName[], loose: boolean) =>
  matchProvince(folded, provinces, loose)?.name ?? "";

/**
 * Tên gọi trong tệp là một NƠI KHÁC với tên trong danh mục (tỉnh cũ đã sáp nhập: "Bình Dương" → "TP. Hồ Chí Minh"): trả
 * tên gọi đó để báo cho ứng viên kiểm tra. Cách viết khác của cùng một tên ("Hanoi", "HCM", "Hồ Chí Minh") thì không báo.
 */
function aliasOf(k: ProvinceKey | null): string {
  if (!k || !k.alias || k.label === k.label.toUpperCase()) return "";
  const squash = (s: string) => s.replace(/ /g, "");
  return squash(wordsOf(fold(k.name))).includes(squash(k.key)) ? "" : k.label;
}

const PLACE_PREFIX = [
  "tinh",
  "thanh pho",
  "tp",
  "quan",
  "huyen",
  "thi xa",
  "phuong",
  "xa",
  "city",
  "province",
  "district",
];

// ---------- Phần đầu tệp: họ tên, liên hệ ----------

const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,4}/;
const PHONE = /(?<![\d+])(?:\+?84|0)[\d .()-]{8,15}/g;
const URL_LIKE = /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,4}(?:\/[^\s,;|)]{0,200})?/gi;

function findPhone(lines: Line[]): string {
  for (const line of lines) {
    for (const m of line.raw.matchAll(PHONE)) {
      const digits = m[0].replace(/\D/g, "");
      const local = digits.startsWith("84") ? `0${digits.slice(2)}` : digits;
      if (/^0[35789]\d{8}$/.test(local)) return local;
    }
  }
  return "";
}

function findLinks(lines: Line[]): ParsedCv["links"] {
  const links = { linkedin: "", portfolio: "", github: "" };
  const withScheme = (u: string) => cut(/^https?:\/\//i.test(u) ? u : `https://${u}`, 300).replace(/[.,;]+$/, "");
  for (const line of lines) {
    if (!line.fold.includes(".")) continue;
    for (const m of line.raw.matchAll(URL_LIKE)) {
      const url = m[0];
      const low = url.toLowerCase();
      // Phần đứng ngay sau "@" là tên miền của email, không phải liên kết
      if (m.index > 0 && line.raw[m.index - 1] === "@") continue;
      if (low.includes("linkedin.com/")) links.linkedin ||= withScheme(url);
      else if (low.includes("github.com/")) links.github ||= withScheme(url);
      else if (/behance\.net\/|dribbble\.com\/|\.github\.io|gitlab\.com\//.test(low) || /^https?:\/\//i.test(url)) {
        if (!/facebook\.com|fb\.com|zalo\.me|instagram\.com|tiktok\.com|youtube\.com|t\.me\//.test(low))
          links.portfolio ||= withScheme(url);
      }
    }
  }
  return links;
}

const NAME_STOP = [
  "curriculum vitae",
  "resume",
  "cv",
  "so yeu ly lich",
  "ho so",
  "ung tuyen",
  "thong tin",
  "profile",
  "portfolio",
  "viet nam",
  "vietnam",
];

function titleCase(s: string): string {
  return s
    .toLocaleLowerCase("vi")
    .split(" ")
    .map((w) => (w ? w[0].toLocaleUpperCase("vi") + w.slice(1) : w))
    .join(" ");
}

function looksLikeName(line: Line, provinces: ProvinceName[]): boolean {
  const raw = line.raw;
  if (raw.length < 4 || raw.length > 40) return false;
  if (!/^[\p{L} .'-]+$/u.test(raw)) return false;
  const words = raw.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 6) return false;
  const padded = wordsOf(line.fold);
  if (hasAny(padded, NAME_STOP) || hasAny(padded, TITLE_WORDS) || hasAny(padded, COMPANY_WORDS)) return false;
  // Dòng là tên một tỉnh/thành ("Hà Nội", "TP. Hồ Chí Minh") thì không phải họ tên. Họ tên có tên đệm, tên gọi trùng tên
  // tỉnh ("Trần Khánh Hòa") vẫn là họ tên: tên tỉnh đứng sau ít nhất một từ không phải "tỉnh", "thành phố"...
  const place = matchProvince(line.fold, provinces, false);
  if (place && (padded.trim().startsWith(place.key) || hasAny(padded, PLACE_PREFIX))) return false;
  // Mỗi từ viết hoa chữ đầu (hoặc cả dòng viết hoa)
  return words.every((w) => /^\p{Lu}/u.test(w));
}

const NAME_LABEL = /^(?:ho va ten|ho ten|full name|name|ten) ?: ?/;
const TARGET_LABEL =
  /^(?:vi tri ung tuyen|vi tri mong muon|ung tuyen vi tri|vi tri|position applied for|position applied|applying for|apply for|desired position|job title|chuc danh|position) ?: ?/;
const ADDRESS_LABEL = /^(?:dia chi|address|noi o|noi song|cho o hien tai|cho o|thuong tru|location|que quan) ?:? ?/;
const BIRTH =
  /(?:ngay sinh|nam sinh|sinh ngay|sinh nam|date of birth|dob|birthday|born)[^\d]{0,12}(?:\d{1,2}[/.\- ]){0,2}((?:19|20)\d{2})/;

function labelled(line: Line, label: RegExp): string | null {
  const m = label.exec(line.fold);
  if (!m || !m[0].includes(":")) return null;
  return line.raw.slice(m[0].length).trim();
}

function parseHeader(
  header: Line[],
  contact: Line[],
  all: Line[],
  provinces: ProvinceName[],
  now: Date,
): Pick<ParsedCv, "fullName" | "email" | "phone" | "city" | "cityAlias" | "birthYear" | "targetTitle" | "links"> {
  const near = [...header, ...contact];
  let fullName = "";
  let targetTitle = "";
  let city = "";
  let cityAlias = "";
  let nameLine = "";
  let birthYear: number | null = null;

  for (const line of near) {
    const name = labelled(line, NAME_LABEL);
    if (name && !fullName && /^[\p{L} .'-]{4,60}$/u.test(name)) fullName = name;
    const target = labelled(line, TARGET_LABEL);
    if (target && !targetTitle) targetTitle = cut(target, 120);
    if (!city && ADDRESS_LABEL.test(line.fold)) {
      const place = matchProvince(line.fold, provinces, true);
      city = place?.name ?? "";
      cityAlias = aliasOf(place);
    }
    const b = BIRTH.exec(line.fold);
    if (b && birthYear === null) {
      const y = Number(b[1]);
      if (y >= 1940 && y <= now.getFullYear() - 16) birthYear = y;
    }
  }
  const top = (header.length ? header : near).slice(0, 10);
  if (!fullName) {
    const hit = top.find((l) => looksLikeName(l, provinces));
    if (hit) {
      fullName = hit.raw;
      nameLine = hit.raw;
    }
  }
  if (fullName && fullName === fullName.toLocaleUpperCase("vi")) fullName = titleCase(fullName);
  if (!targetTitle) {
    const hit = top.find(
      (l) =>
        l.raw !== fullName &&
        l.raw.length <= 60 &&
        !/[\d@:]/.test(l.raw) &&
        !l.fold.includes("http") &&
        hasAny(wordsOf(l.fold), TITLE_WORDS) &&
        !hasAny(wordsOf(l.fold), NAME_STOP),
    );
    if (hit) targetTitle = hit.raw;
  }
  if (!city) {
    for (const line of near) {
      // Không suy nơi ở từ chính dòng họ tên (tên người trùng tên tỉnh)
      if (line.raw.length > 120 || line.raw === nameLine) continue;
      const place = matchProvince(line.fold, provinces, false);
      if (!place) continue;
      city = place.name;
      cityAlias = aliasOf(place);
      break;
    }
  }
  const emailLine = near.find((l) => EMAIL.test(l.raw)) ?? all.find((l) => EMAIL.test(l.raw));
  const email = emailLine ? (EMAIL.exec(emailLine.raw)?.[0] ?? "").toLowerCase() : "";
  return {
    fullName: cut(fullName, 80),
    email: email.length <= 160 ? email : "",
    phone: findPhone(near) || findPhone(all),
    city,
    cityAlias,
    birthYear,
    targetTitle,
    links: findLinks(near.length ? [...near, ...all] : all),
  };
}

// ---------- Phần mô tả thành các ý ----------

function toBullets(lines: Line[], max = 8): string[] {
  const out: string[] = [];
  let lastWasBullet = false;
  for (const line of lines) {
    const bullet = isBullet(line.raw);
    let text = bullet ? unbullet(line.raw) : line.raw;
    const label = BODY_LABEL.exec(fold(text));
    if (label) text = text.slice(label[0].length).trim();
    if (!text) continue;
    // Dòng thường bắt đầu bằng chữ thường ngay sau một ý: phần tiếp theo của ý đó
    if (!bullet && out.length && /^\p{Ll}/u.test(text) && (lastWasBullet || !/[.!?:;]$/.test(out[out.length - 1]))) {
      out[out.length - 1] = cut(`${out[out.length - 1]} ${text}`, 300);
      continue;
    }
    out.push(cut(text, 300));
    lastWasBullet = bullet;
  }
  return out.filter(Boolean).slice(0, max);
}

// ---------- Kinh nghiệm ----------

const isShortText = (line: Line, range: Range | null) =>
  !range && !isBullet(line.raw) && line.raw.length <= 90 && !/[.!?;]$/.test(line.raw);

function assignParts(parts: string[], provinces: ProvinceName[]): { company: string; title: string; location: string } {
  let company = "";
  let title = "";
  let location = "";
  const rest: Array<{ text: string; c: number; t: number }> = [];
  for (const part of parts) {
    const f = fold(part);
    const tl = TITLE_LABEL.exec(f);
    const cl = COMPANY_LABEL.exec(f);
    if (tl) title ||= part.slice(tl[0].length).trim();
    else if (cl) company ||= part.slice(cl[0].length).trim();
    else {
      const padded = wordsOf(f);
      rest.push({ text: part, c: countAny(padded, COMPANY_WORDS), t: countAny(padded, TITLE_WORDS) });
    }
  }
  const take = (pick: (r: (typeof rest)[number]) => number) => {
    let best = -1;
    let score = 0;
    rest.forEach((r, i) => {
      const s = pick(r);
      if (s > score) {
        score = s;
        best = i;
      }
    });
    return best >= 0 ? rest.splice(best, 1)[0].text : "";
  };
  if (!company) company = take((r) => r.c - r.t);
  if (!title) title = take((r) => r.t - r.c);
  for (const r of rest) {
    if (!location && r.text.length <= 40 && findProvince(fold(r.text), provinces, false)) location = r.text;
    else if (!company) company = r.text;
    else if (!title) title = r.text;
  }
  return { company: cut(company, 160), title: cut(title, 120), location: cut(location, 80) };
}

function parseExperience(lines: Line[], provinces: ProvinceName[], maxYear: number): ParsedExperience[] {
  const ranges = lines.map((l) => findRange(l.fold, maxYear));
  const isStart = (i: number, allowBullet: boolean) => {
    const r = ranges[i];
    if (!r) return false;
    if (!allowBullet && isBullet(lines[i].raw)) return false;
    return lines[i].raw.length - r.length <= 90;
  };
  let starts = lines.map((_, i) => i).filter((i) => isStart(i, false));
  if (!starts.length) starts = lines.map((_, i) => i).filter((i) => isStart(i, true));
  if (!starts.length) return [];

  // Kiểu trình bày: mấy dòng ngắn đứng TRƯỚC dòng ngày đầu tiên là tên công ty / chức danh (tối đa 2)
  let before = 0;
  for (let i = starts[0] - 1; i >= 0 && before < 2 && isShortText(lines[i], ranges[i]); i--) before++;

  const headerStart = starts.map((s, n) => {
    let from = s;
    const floor = n === 0 ? 0 : starts[n - 1] + 1;
    for (let k = 0; k < before && from - 1 >= floor && isShortText(lines[from - 1], ranges[from - 1]); k++) from--;
    return from;
  });

  const out: ParsedExperience[] = [];
  for (let n = 0; n < starts.length && out.length < 12; n++) {
    const s = starts[n];
    const range = ranges[s] as Range;
    const dateLine = lines[s];
    const rawDate = isBullet(dateLine.raw) ? unbullet(dateLine.raw) : dateLine.raw;
    const shift = dateLine.raw.length - rawDate.length;
    const remainder = withoutRange(rawDate, { ...range, index: Math.max(0, range.index - shift) });

    const parts: string[] = [];
    for (let i = headerStart[n]; i < s; i++) parts.push(...splitParts(lines[i].raw));
    if (remainder) parts.push(...splitParts(remainder));

    const end = n + 1 < starts.length ? headerStart[n + 1] : lines.length;
    let bodyFrom = s + 1;
    // Chưa đủ công ty + chức danh: lấy thêm dòng ngắn ngay sau dòng ngày
    while (parts.length < 2 && bodyFrom < end && isShortText(lines[bodyFrom], ranges[bodyFrom])) {
      const f = lines[bodyFrom].fold;
      const padded = wordsOf(f);
      const known =
        TITLE_LABEL.test(f) || COMPANY_LABEL.test(f) || hasAny(padded, TITLE_WORDS) || hasAny(padded, COMPANY_WORDS);
      // Đã có dòng đứng trước làm tiêu đề thì chỉ nhận thêm dòng nhận ra được, tránh ăn mất câu mô tả
      if ((before > 0 || parts.length > 0) && !known && lines[bodyFrom].raw.split(" ").length > 8) break;
      if (BODY_LABEL.test(f)) break;
      parts.push(...splitParts(lines[bodyFrom].raw));
      bodyFrom++;
    }

    const body: Line[] = [];
    const assigned = assignParts(parts.slice(0, 6), provinces);
    for (let i = bodyFrom; i < end; i++) {
      const line = lines[i];
      const text = isBullet(line.raw) ? unbullet(line.raw) : line.raw;
      const f = fold(text);
      const tl = TITLE_LABEL.exec(f);
      const cl = COMPANY_LABEL.exec(f);
      if (tl && !assigned.title) assigned.title = cut(text.slice(tl[0].length), 120);
      else if (cl && !assigned.company) assigned.company = cut(text.slice(cl[0].length), 160);
      else body.push(line);
    }

    out.push({
      ...assigned,
      startDate: monthYear(range.start),
      endDate: range.current ? "" : monthYear(range.end),
      startYear: range.start.year,
      endYear: range.end?.year ?? null,
      isCurrent: range.current,
      bullets: toBullets(body),
    });
  }
  return out;
}

// ---------- Học vấn ----------

const MAJOR_LABEL = /^(?:chuyen nganh|nganh hoc|nganh|khoa|major|field of study|specialization|specialisation) ?: ?/;
const SCHOOL_LABEL = /^(?:truong|school|university) ?: ?/;
const DEGREE_LABEL = /^(?:bang cap|trinh do|he dao tao|degree|loai hinh) ?: ?/;
const GPA = /(?:gpa|cpa|diem trung binh|diem tb|dtb)[^\d]{0,12}(\d{1,2}(?:[.,]\d{1,2})?(?: ?\/ ?\d{1,2}(?:[.,]\d)?)?)/;

function degreeIn(text: string): { degree: string; rest: string } | null {
  const f = fold(text);
  for (const word of DEGREE_WORDS) {
    const at = f.indexOf(word);
    if (at < 0) continue;
    const before = at === 0 ? " " : f[at - 1];
    const after = f[at + word.length] ?? " ";
    if (/[a-z0-9]/.test(before) || /[a-z0-9]/.test(after)) continue;
    const degree = text.slice(at, at + word.length);
    const rest = `${text.slice(0, at)} ${text.slice(at + word.length)}`
      .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
      .replace(/^(?:of|in|nganh|ngành|chuyen nganh|chuyên ngành)\s+/i, "")
      .trim();
    return { degree, rest };
  }
  return null;
}

function parseEducation(lines: Line[], maxYear: number): ParsedEducation[] {
  const isSchool = (l: Line) =>
    !isBullet(l.raw) && l.raw.length <= 160 && hasSchoolWord(l.raw, l.fold) && !MAJOR_LABEL.test(l.fold);
  let starts = lines.map((_, i) => i).filter((i) => isSchool(lines[i]));
  const anySchool = starts.length > 0;
  if (!starts.length) starts = lines.map((_, i) => i).filter((i) => findRange(lines[i].fold, maxYear));
  if (!starts.length && lines.length) starts = [0];

  const out: ParsedEducation[] = [];
  for (let n = 0; n < starts.length && out.length < 5; n++) {
    let from = starts[n];
    const floor = n === 0 ? 0 : starts[n - 1] + 1;
    // Dòng chỉ có năm đứng ngay trước tên trường thuộc về trường này
    if (from - 1 >= floor) {
      const prev = lines[from - 1];
      const r = findRange(prev.fold, maxYear);
      if ((r && prev.raw.length - r.length <= 3) || /^(?:19|20)\d{2}$/.test(prev.raw)) from--;
    }
    const nextStart = n + 1 < starts.length ? starts[n + 1] : lines.length;
    let end = nextStart;
    if (n + 1 < starts.length && end - 1 > starts[n]) {
      const prev = lines[end - 1];
      const r = findRange(prev.fold, maxYear);
      if ((r && prev.raw.length - r.length <= 3) || /^(?:19|20)\d{2}$/.test(prev.raw)) end--;
    }
    const block = lines.slice(from, end);
    const item: ParsedEducation = { schoolName: "", major: "", degree: "", startYear: null, endYear: null, gpa: "" };
    const loose: string[] = [];

    for (const line of block) {
      let text = isBullet(line.raw) ? unbullet(line.raw) : line.raw;
      let f = fold(text);
      const g = GPA.exec(f);
      if (g && !item.gpa) {
        item.gpa = cut(g[1].replace(/\s/g, ""), 20);
        text = `${text.slice(0, g.index)} ${text.slice(g.index + g[0].length)}`.trim();
        f = fold(text);
      }
      const r = findRange(f, maxYear);
      if (r) {
        if (item.startYear === null) {
          item.startYear = r.start.year;
          item.endYear = r.end?.year ?? null;
        }
        text = withoutRange(text, r);
        f = fold(text);
      } else if (item.startYear === null && item.endYear === null) {
        const y = SINGLE_YEAR.exec(f);
        if (y && Number(y[1]) >= 1950 && Number(y[1]) <= maxYear) {
          item.endYear = Number(y[1]);
          text = `${text.slice(0, y.index)} ${text.slice(y.index + 4)}`.replace(/^[\s|:,;()–—-]+|[\s|:,;()–—-]+$/g, "");
          f = fold(text);
        }
      }
      if (!text.trim()) continue;
      const ml = MAJOR_LABEL.exec(f);
      if (ml) {
        item.major ||= cut(text.slice(ml[0].length), 120);
        continue;
      }
      const dl = DEGREE_LABEL.exec(f);
      if (dl) {
        item.degree ||= cut(text.slice(dl[0].length), 80);
        continue;
      }
      const sl = SCHOOL_LABEL.exec(f);
      if (sl && sl[0].includes(":")) {
        item.schoolName ||= cut(text.slice(sl[0].length), 160);
        continue;
      }
      for (const part of splitParts(text)) {
        const pf = fold(part);
        if (!item.schoolName && hasSchoolWord(part, pf)) item.schoolName = cut(part, 160);
        else loose.push(part);
      }
    }
    // Không dòng nào có chữ "trường / đại học": dòng chữ đầu tiên của khối là tên trường
    if (!anySchool && !item.schoolName && loose.length) item.schoolName = cut(loose.shift() as string, 160);
    for (const part of loose) {
      const d = degreeIn(part);
      if (d && !item.degree) {
        item.degree = cut(d.degree, 80);
        if (d.rest && !item.major && d.rest.length <= 120) item.major = d.rest;
      } else if (!item.major && part.length <= 120 && part.split(" ").length <= 10 && !/[.!?]$/.test(part)) {
        item.major = part;
      }
    }
    if (item.schoolName) out.push(item);
  }
  return out;
}

// ---------- Kỹ năng, ngoại ngữ, chứng chỉ ----------

function parseSkills(lines: Line[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    let text = isBullet(line.raw) ? unbullet(line.raw) : line.raw;
    const colon = text.indexOf(":");
    if (colon > 0 && colon <= 40) text = text.slice(colon + 1);
    const pieces = text.split(/[,;|·•]|\s\/\s/);
    // Một câu dài không có dấu phân cách không phải danh sách kỹ năng
    if (pieces.length === 1 && text.trim().split(" ").length > 6) continue;
    for (const piece of pieces) {
      const name = piece
        .replace(/\(.*$/, "")
        .split(/\s[-–—:]\s/)[0]
        .replace(/[.\s]+$/, "")
        .trim();
      if (name.length < 1 || name.length > 60 || !/\p{L}/u.test(name) || name.split(" ").length > 6) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(name);
      if (out.length >= 40) return out;
    }
  }
  return out;
}

/**
 * `strict`: đang đọc ngoài mục Ngoại ngữ (kỹ năng, chứng chỉ) nên chỉ nhận khi dòng ghi rõ tên ngôn ngữ, hoặc tên kỳ thi
 * kèm điểm số - không suy ra ngoại ngữ ứng viên không khai. Tên kỳ thi luôn so theo từ nguyên vẹn ("Delegation" không
 * phải kỳ thi DELE).
 */
function parseLanguages(lines: Line[], lang: "vi" | "en", strict = false): ParsedLanguage[] {
  const labels = lang === "vi" ? LANGUAGE_LABEL_VI : LANGUAGE_LABEL_EN;
  const wordsFor = (l: (typeof LANGUAGE_NAMES)[number]) =>
    lang === "en" && !strict ? [...l.words, ...(l.enOnly ?? [])] : l.words;
  const out: ParsedLanguage[] = [];
  for (const line of lines) {
    const text = isBullet(line.raw) ? unbullet(line.raw) : line.raw;
    const linePadded = wordsOf(fold(text));
    const many = LANGUAGE_NAMES.filter((l) => hasAny(linePadded, wordsFor(l))).length >= 2;
    for (const piece of text.split(many ? /[;|•,]/ : /[;|•]/)) {
      const f = fold(piece);
      const padded = wordsOf(f);
      const idx = LANGUAGE_NAMES.findIndex(
        (l) => hasAny(padded, wordsFor(l)) || (hasAny(padded, l.exams) && (!strict || /\d/.test(piece))),
      );
      if (idx < 0) continue;
      const word = wordsFor(LANGUAGE_NAMES[idx]).find((w) => padded.includes(` ${w} `));
      let level = piece.trim();
      if (word) {
        const at = f.indexOf(word);
        level = `${piece.slice(0, at)} ${piece.slice(at + word.length)}`;
      }
      level = level.replace(/^[\s:,()–—-]+|[\s:,()–—-]+$/g, "").replace(/ {2,}/g, " ");
      const name = labels[idx];
      if (out.some((o) => o.name === name)) continue;
      out.push({ name, level: cut(level, 60) });
      if (out.length >= 10) return out;
    }
  }
  return out;
}

function parseCertificates(lines: Line[], maxYear: number): ParsedCertificate[] {
  const out: ParsedCertificate[] = [];
  for (const line of lines) {
    let text = isBullet(line.raw) ? unbullet(line.raw) : line.raw;
    if (text.length > 200) continue;
    let year: number | null = null;
    const f = fold(text);
    const r = findRange(f, maxYear);
    if (r) {
      year = r.end?.year ?? r.start.year;
      text = withoutRange(text, r);
    } else {
      const y = /(?<![\d])(?:(?:0?[1-9]|1[0-2])[/.-])?((?:19|20)\d{2})(?![\d])/.exec(f);
      if (y && Number(y[1]) >= 1950 && Number(y[1]) <= maxYear) {
        year = Number(y[1]);
        text = `${text.slice(0, y.index)} ${text.slice(y.index + y[0].length)}`;
      }
    }
    text = text.replace(/[()[\]]/g, " ").replace(/ {2,}/g, " ");
    const [name, issuer = ""] = splitParts(text);
    if (!name || name.length < 2) continue;
    out.push({ name: cut(name, 160), issuer: cut(issuer, 120), year });
    if (out.length >= 15) break;
  }
  return out;
}

// ---------- Dự án, hoạt động ----------

const ROLE_LABEL = /^(?:vai tro|vi tri|chuc vu|role|position) ?: ?/;
const LINK_LABEL = /^(?:link|url|website|demo|github|source|ma nguon|lien ket) ?: ?/;
const SKIP_LABEL =
  /^(?:cong nghe|cong cu|technologies|technology|tech stack|tools|khach hang|client|quy mo|team size|thoi gian|time|duration) ?: ?/;

function parseBlocks(lines: Line[], maxYear: number, maxItems: number): ParsedProject[] {
  const out: ParsedProject[] = [];
  let item: ParsedProject | null = null;
  let body: Line[] = [];
  const flush = () => {
    if (!item) return;
    item.bullets = toBullets(body);
    if (item.name) out.push(item);
    item = null;
    body = [];
  };
  for (const line of lines) {
    const bullet = isBullet(line.raw);
    const text = bullet ? unbullet(line.raw) : line.raw;
    const f = fold(text);
    const url = /https?:\/\/[^\s,;|)]{4,200}/i.exec(text)?.[0] ?? "";
    const role = ROLE_LABEL.exec(f);
    const link = LINK_LABEL.exec(f);
    if (item && role) {
      item.role ||= cut(text.slice(role[0].length), 100);
      continue;
    }
    if (item && (link || (url && text.length - url.length <= 12))) {
      item.link ||= cut(url, 300);
      continue;
    }
    if (item && SKIP_LABEL.test(f)) continue;
    const last = body[body.length - 1];
    const continues = Boolean(last) && !isBullet(last.raw) && !/[.!?]$/.test(last.raw);
    const startsNew =
      !bullet &&
      text.length <= 110 &&
      text.split(" ").length <= 12 &&
      !/[.!?;,:]$/.test(text) &&
      !BODY_LABEL.test(f) &&
      (!item || (body.length > 0 && !continues));
    if (startsNew) {
      flush();
      if (out.length >= maxItems) break;
      const r = findRange(f, maxYear);
      const [name, second = ""] = splitParts(r ? withoutRange(text, r) : text);
      item = { name: cut(name ?? "", 160), role: cut(second, 100), link: "", bullets: [] };
      continue;
    }
    if (!item) continue;
    if (url) item.link ||= cut(url, 300);
    body.push(line);
  }
  flush();
  return out.slice(0, maxItems);
}

// ---------- Tổng hợp ----------

function detectLang(lines: Line[]): "vi" | "en" {
  let marked = 0;
  let letters = 0;
  for (const line of lines.slice(0, 400)) {
    for (let i = 0; i < line.raw.length; i++) {
      const c = line.raw[i];
      if (c === line.fold[i] || c.toLowerCase() === line.fold[i]) {
        if (/[a-z]/i.test(c)) letters++;
      } else {
        marked++;
        letters++;
      }
    }
  }
  return letters > 0 && marked / letters >= 0.03 ? "vi" : "en";
}

const SECTION_ORDER: CvSection[] = [
  "contact",
  "summary",
  "experience",
  "education",
  "skills",
  "languages",
  "certificates",
  "projects",
  "activities",
];

/** Đọc chữ của một CV thành bản nháp hồ sơ. `text` nên đã gộp khoảng trắng (xem `tidy` ở src/server/cv/upload.ts). */
export function parseCvText(text: string, options: ParseOptions = {}): ParsedCv {
  const provinces = options.provinces ?? [];
  const now = options.now ?? new Date();
  const maxYear = now.getFullYear() + 1;
  const { lines, droppedIdNumber } = prepare(text);
  const { header, sections } = splitSections(lines);
  const get = (key: AnySection) => sections.get(key) ?? [];
  const lang = detectLang(lines);

  // Liên hệ không bao giờ lấy từ mục người tham chiếu, cũng không lấy từ các mục nội dung (kinh nghiệm, dự án, hoạt
  // động, học vấn): số điện thoại, email ở đó thường là của người khác (quản lý cũ, khách hàng, nhà trường)
  const notOwn = new Set<Line>(
    (["references", "experience", "projects", "activities", "education"] as AnySection[]).flatMap((k) => get(k)),
  );
  const own = lines.filter((l) => !notOwn.has(l));
  const head = parseHeader(header, get("contact"), own, provinces, now);
  const experience = parseExperience(get("experience"), provinces, maxYear);
  // Học vấn cho phép năm tốt nghiệp dự kiến
  const education = parseEducation(get("education"), now.getFullYear() + 6);
  const projects = parseBlocks(get("projects"), maxYear, 10);
  const activities = parseBlocks(get("activities"), maxYear, 10).map(({ name, role, bullets }) => ({
    name,
    role,
    bullets,
  }));
  let languages = parseLanguages(get("languages"), lang);
  if (!languages.length) languages = parseLanguages([...get("skills"), ...get("certificates")], lang, true);

  let targetTitle = head.targetTitle;
  let targetTitleInferred = false;
  if (!targetTitle) {
    const current = experience.find((e) => e.isCurrent && e.title) ?? experience.find((e) => e.title);
    targetTitle = current?.title ?? "";
    targetTitleInferred = Boolean(targetTitle);
  }

  return {
    lang,
    ...head,
    targetTitle: cut(targetTitle, 120),
    targetTitleInferred,
    experience,
    education,
    projects,
    activities,
    skills: parseSkills(get("skills")),
    languages,
    certificates: parseCertificates(get("certificates"), maxYear),
    sections: SECTION_ORDER.filter((key) => sections.has(key)),
    droppedIdNumber,
    skippedReferences: sections.has("references"),
  };
}
