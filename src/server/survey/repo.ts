import "server-only";
import type { AccountRole, Prisma } from "@prisma/client";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { EXPERIENCE_BUCKETS } from "@/lib/jobboard";
import {
  SURVEY_CONSENT_CHANGED_MESSAGE,
  SURVEY_CONSENT_REQUIRED_MESSAGE,
  SURVEY_DOCS_OUTDATED_MESSAGE,
  experienceOptions,
  maskTallies,
  parseStoredChoices,
  parseStoredOptions,
  prefillAnswers,
  salaryOptions,
  surveyFingerprint,
  tallyResponses,
  validateAnswers,
  type MaskedTally,
  type SurveyAnswerInput,
  type SurveyChoices,
  type SurveyLinks,
  type SurveyOption,
  type SurveyQuestionView,
  type SurveySource,
} from "@/lib/survey";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent, recordConsent } from "@/server/legal";
import { getSetting } from "@/server/settings";
import { loadSurveyDocs } from "./docs";

/**
 * Khảo sát theo vai trò. Câu hỏi nằm trong DB (sửa ở Admin › Khảo sát, bản mặc định ở prisma/seed/surveys.ts).
 * Không có AI trong luồng này; mã ở đây không import gì từ `src/server/ai`.
 */

type QuestionRow = Prisma.SurveyQuestionGetPayload<object>;

/** Đáp án của câu hỏi: tự nhập hoặc lấy từ danh mục đang bật, để luôn khớp với bộ lọc việc làm. */
async function optionsFor(row: Pick<QuestionRow, "source" | "options">): Promise<SurveyOption[]> {
  const source: SurveySource = row.source;
  switch (source) {
    case "CUSTOM":
      return parseStoredOptions(row.options);
    case "FIELDS":
      return (await getJobCatalog()).fields.map((f) => ({ value: f.slug, label: f.name }));
    case "PROVINCES":
      return (await getJobCatalog()).provinces.map((p) => ({ value: p.slug, label: p.name }));
    case "EXPERIENCE":
      return experienceOptions();
    case "SALARY":
      return salaryOptions();
  }
}

async function toView(row: QuestionRow): Promise<SurveyQuestionView> {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    hint: row.hint,
    kind: row.kind,
    required: row.required,
    maxSelect: row.kind === "MULTI" ? row.maxSelect : null,
    source: row.source,
    options: row.kind === "URL" ? [] : await optionsFor(row),
  };
}

/** Câu hỏi đang bật của một vai trò, theo thứ tự hiển thị, kèm đáp án đã được hiểu ra. */
export async function loadQuestions(role: AccountRole): Promise<SurveyQuestionView[]> {
  const rows = await db.surveyQuestion.findMany({
    where: { role, enabled: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return Promise.all(rows.map(toView));
}

/** Tất cả câu hỏi của một vai trò (cả câu đã tắt), cho màn Admin. */
export async function loadAllQuestions(role: AccountRole): Promise<Array<SurveyQuestionView & { enabled: boolean }>> {
  const rows = await db.surveyQuestion.findMany({
    where: { role },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return Promise.all(rows.map(async (r) => ({ ...(await toView(r)), enabled: r.enabled })));
}

export type OwnSurvey = {
  status: "COMPLETED" | "SKIPPED";
  choices: SurveyChoices;
  links: SurveyLinks;
  updatedAt: Date;
  completedAt: Date | null;
};

function readLinks(enc: string | null): SurveyLinks {
  const raw = decryptJson<unknown>(enc);
  const out: SurveyLinks = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw))
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
  return out;
}

export async function getOwnSurvey(userId: string, role: AccountRole): Promise<OwnSurvey | null> {
  const r = await db.surveyResponse.findUnique({ where: { userId_role: { userId, role } } });
  if (!r) return null;
  return {
    status: r.status,
    choices: parseStoredChoices(r.answers),
    links: readLinks(r.linksEnc),
    updatedAt: r.updatedAt,
    completedAt: r.completedAt,
  };
}

/**
 * Trạng thái để nhắc ở trang đầu khu: có câu hỏi để trả lời mà chưa trả lời xong. Chưa có Chính sách bảo mật đủ mới
 * (khảo sát chưa mở) thì không nhắc.
 */
export async function surveyReminder(userId: string, role: AccountRole): Promise<"none" | "todo"> {
  if (!(await loadSurveyDocs()).ok) return "none";
  const [questions, response] = await Promise.all([
    db.surveyQuestion.count({ where: { role, enabled: true } }),
    db.surveyResponse.findUnique({ where: { userId_role: { userId, role } }, select: { status: true } }),
  ]);
  if (questions === 0) return "none";
  return response?.status === "COMPLETED" ? "none" : "todo";
}

/**
 * Điền sẵn từ hồ sơ CV cho người chưa trả lời: lĩnh vực đang làm → câu chọn ngành, số năm kinh nghiệm → mức kinh nghiệm.
 * Chỉ dùng khi hồ sơ đã hoàn tất, chỉ cho khu ứng viên, và chỉ lấy giá trị có trong danh sách đáp án hiện tại.
 */
export async function profilePrefill(
  userId: string,
  questions: readonly SurveyQuestionView[],
): Promise<Record<string, string | string[]>> {
  const profile = await db.candidateProfile.findUnique({
    where: { userId },
    select: { isComplete: true, yearsExperience: true, fields: { select: { field: { select: { slug: true } } } } },
  });
  const out: Record<string, string | string[]> = {};
  if (!profile?.isComplete) return out;
  const slugs = profile.fields.map((f) => f.field.slug);
  const bucket = EXPERIENCE_BUCKETS.find((b) => profile.yearsExperience >= b.min && profile.yearsExperience <= b.max);
  for (const q of questions) {
    const allowed = new Set(q.options.map((o) => o.value));
    if (q.source === "FIELDS" && q.kind === "MULTI") {
      const kept = slugs.filter((s) => allowed.has(s)).slice(0, q.maxSelect ?? slugs.length);
      if (kept.length) out[q.key] = kept;
    }
    if (q.source === "EXPERIENCE" && q.kind === "SINGLE" && bucket && allowed.has(bucket.key)) out[q.key] = bucket.key;
  }
  return out;
}

/** Giá trị ban đầu của form: câu trả lời đã lưu, nếu chưa có thì điền sẵn từ hồ sơ (khu ứng viên). */
export async function initialAnswers(
  userId: string,
  role: AccountRole,
  questions: readonly SurveyQuestionView[],
): Promise<{ values: Record<string, string | string[]>; own: OwnSurvey | null; prefilled: boolean }> {
  const own = await getOwnSurvey(userId, role);
  if (own?.status === "COMPLETED")
    return { values: prefillAnswers(questions, own.choices, own.links), own, prefilled: false };
  if (role === "CANDIDATE") {
    const values = await profilePrefill(userId, questions);
    return { values, own, prefilled: Object.keys(values).length > 0 };
  }
  return { values: {}, own, prefilled: false };
}

/** Mã băm nội dung form (lời giải thích, câu đồng ý, bộ câu hỏi đang bật) - cũng là `contentHash` của bản ghi đồng ý. */
export function surveyFormVersion(role: AccountRole, questions: readonly SurveyQuestionView[]): string {
  return hashContent(surveyFingerprint(role, questions));
}

/**
 * Người này có phải đồng ý lại với đúng nội dung form hiện tại không? Chỉ khi bản ghi đồng ý gần nhất của vai trò này còn
 * hiệu lực (không phải bản rút) và mã băm trùng nội dung đang hiển thị thì mới khỏi hỏi lại; chưa từng đồng ý, đã rút, hay
 * nội dung đã đổi (thêm câu hỏi, thêm ô nhập đường dẫn, đổi lời giải thích) thì phải tích ô đồng ý.
 */
export async function needsSurveyConsent(userId: string, role: AccountRole, formVersion: string): Promise<boolean> {
  const last = await db.consentRecord.findFirst({
    where: { userId, type: "SURVEY_RESPONSE", refId: { startsWith: `${role}:` } },
    orderBy: { createdAt: "desc" },
    select: { granted: true, contentHash: true },
  });
  return !(last?.granted && last.contentHash === formVersion);
}

export type SurveySubmitMeta = {
  /** Ô đồng ý đã được tích */
  consent: boolean;
  /** Mã băm nội dung form lúc người dùng mở trang (`surveyFormVersion`) */
  formVersion: string;
};

/**
 * Lưu câu trả lời (đã đủ các câu có dấu *). Chính sách bảo mật đã công bố phải từ `SURVEY_MIN_DOC_VERSION`. Mã băm form gửi
 * lên phải trùng mã băm dựng lại từ DB (nội dung đổi giữa chừng thì từ chối, người dùng tải lại để đọc lại). Khi người dùng
 * cần đồng ý (`needsSurveyConsent`) thì bắt buộc tích ô và ghi `ConsentRecord` loại SURVEY_RESPONSE kèm mã băm nội dung, mã
 * vai trò. Trả về `true` nếu đây là lần hoàn thành đầu tiên (để chuyển tiếp người dùng vào bước sau).
 */
export async function submitSurvey(
  userId: string,
  role: AccountRole,
  input: SurveyAnswerInput,
  meta: SurveySubmitMeta,
): Promise<boolean> {
  const docs = await loadSurveyDocs();
  if (!docs.ok) throw new ActionError(SURVEY_DOCS_OUTDATED_MESSAGE);
  const questions = await loadQuestions(role);
  if (questions.length === 0) throw new ActionError("Khảo sát hiện chưa có câu hỏi nào.");
  const formVersion = surveyFormVersion(role, questions);
  if (meta.formVersion !== formVersion) throw new ActionError(SURVEY_CONSENT_CHANGED_MESSAGE);
  const consentNeeded = await needsSurveyConsent(userId, role, formVersion);
  if (consentNeeded && !meta.consent) throw new ActionError(SURVEY_CONSENT_REQUIRED_MESSAGE);
  const { choices, links, errors } = validateAnswers(questions, input);
  if (Object.keys(errors).length) throw new ActionError("Bạn kiểm tra lại các câu được đánh dấu.", errors);
  const now = new Date();
  const linksEnc = Object.keys(links).length ? encryptJson(links) : null;
  return db.$transaction(async (tx) => {
    const before = await tx.surveyResponse.findUnique({
      where: { userId_role: { userId, role } },
      select: { status: true },
    });
    const saved = await tx.surveyResponse.upsert({
      where: { userId_role: { userId, role } },
      create: { userId, role, status: "COMPLETED", answers: choices, linksEnc, completedAt: now },
      update: { status: "COMPLETED", answers: choices, linksEnc, completedAt: now },
    });
    if (consentNeeded)
      await recordConsent(
        userId,
        "SURVEY_RESPONSE",
        true,
        { version: docs.privacyVersion, contentHash: formVersion },
        tx,
        `${role}:${saved.id}`,
      );
    return before?.status !== "COMPLETED";
  });
}

/** "Để sau": ghi nhận đã bỏ qua để không hỏi lại ngay; không ghi đè câu trả lời đã có. */
export async function skipSurvey(userId: string, role: AccountRole): Promise<void> {
  await db.surveyResponse.upsert({
    where: { userId_role: { userId, role } },
    create: { userId, role, status: "SKIPPED" },
    update: {},
  });
}

/**
 * Xoá câu trả lời khảo sát của người dùng (của một vai trò, hoặc mọi vai trò nếu không nêu) và ghi lại việc rút đồng ý.
 * Trả về số bản ghi đã xoá.
 */
export async function deleteOwnSurveys(userId: string, role?: AccountRole): Promise<number> {
  return db.$transaction(async (tx) => {
    const rows = await tx.surveyResponse.findMany({
      where: { userId, ...(role ? { role } : {}) },
      select: { id: true, role: true, status: true },
    });
    for (const r of rows)
      if (r.status === "COMPLETED")
        await recordConsent(userId, "SURVEY_RESPONSE", false, null, tx, `${r.role}:${r.id}`);
    const del = await tx.surveyResponse.deleteMany({ where: { userId, ...(role ? { role } : {}) } });
    return del.count;
  });
}

/* ---------- Thống kê cho Admin ---------- */

export type SurveyResults = {
  /** null = ít hơn ngưỡng `minGroupSize` nên không hiện số */
  completed: number | null;
  skipped: number | null;
  /** Số tài khoản đang có vai trò này - mẫu số của tỉ lệ trả lời */
  members: number;
  /** Ngưỡng đang áp (Admin › Cài đặt › Khảo sát) */
  minGroupSize: number;
  /** Cả vai trò chưa đủ số người trả lời: không hiện số liệu từng câu */
  hidden: boolean;
  tallies: MaskedTally[];
};

/** Giới hạn số bản ghi đọc để thống kê; vượt thì kết quả chỉ tính trên phần đã đọc (đã báo trên màn hình). */
export const RESULTS_ROW_LIMIT = 20000;

/**
 * Thống kê cho Admin: chỉ tính tài khoản đang hoạt động (người đã yêu cầu xoá nhưng chờ job thì không tính) và áp ngưỡng
 * tối thiểu ở máy chủ, trước khi số liệu đến trình duyệt (`maskTallies`).
 */
export async function surveyResults(
  role: AccountRole,
  questions: readonly SurveyQuestionView[],
): Promise<SurveyResults & { truncated: boolean }> {
  const k = (await getSetting("survey")).minGroupSize;
  const active = { role, user: { status: "ACTIVE" as const } };
  const [completed, skipped, members, rows] = await Promise.all([
    db.surveyResponse.count({ where: { ...active, status: "COMPLETED" } }),
    db.surveyResponse.count({ where: { ...active, status: "SKIPPED" } }),
    db.userRole.count({ where: { role, user: { status: "ACTIVE" } } }),
    db.surveyResponse.findMany({
      where: { ...active, status: "COMPLETED" },
      select: { answers: true },
      orderBy: { completedAt: "desc" },
      take: RESULTS_ROW_LIMIT,
    }),
  ]);
  const small = (n: number) => (n > 0 && n < k ? null : n);
  return {
    completed: small(completed),
    skipped: small(skipped),
    members,
    minGroupSize: k,
    hidden: completed < k,
    tallies: maskTallies(
      tallyResponses(
        questions,
        rows.map((r) => parseStoredChoices(r.answers)),
      ),
      completed,
      k,
    ),
    truncated: completed > rows.length,
  };
}

/**
 * Xoá câu trả lời cho một câu hỏi vừa bị xoá khỏi bộ câu hỏi, để không giữ dữ liệu không còn mục đích.
 * Đường dẫn được lưu mã hoá nên giải mã, bỏ khoá, mã hoá lại.
 */
export async function purgeQuestionAnswers(
  role: AccountRole,
  key: string,
  client: Prisma.TransactionClient | typeof db = db,
): Promise<void> {
  await client.$executeRaw`UPDATE "SurveyResponse" SET "answers" = "answers" - ${key} WHERE "role" = ${role}::"AccountRole"`;
  const withLinks = await client.surveyResponse.findMany({
    where: { role, linksEnc: { not: null } },
    select: { id: true, linksEnc: true },
  });
  for (const r of withLinks) {
    const links = readLinks(r.linksEnc);
    if (!(key in links)) continue;
    delete links[key];
    await client.surveyResponse.update({
      where: { id: r.id },
      data: { linksEnc: Object.keys(links).length ? encryptJson(links) : null },
    });
  }
}

/** Câu trả lời của một người ở dạng đọc được (câu hỏi + đáp án bằng chữ) cho bản tải dữ liệu cá nhân. */
export async function exportSurveys(userId: string) {
  const rows = await db.surveyResponse.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  const out = [];
  for (const r of rows) {
    const questions = await loadAllQuestions(r.role);
    const choices = parseStoredChoices(r.answers);
    const links = readLinks(r.linksEnc);
    const answers = questions.flatMap((q) => {
      const raw = q.kind === "URL" ? links[q.key] : choices[q.key];
      if (!raw || raw.length === 0) return [];
      const list = typeof raw === "string" ? [raw] : raw;
      const text = q.kind === "URL" ? list : list.map((v) => q.options.find((o) => o.value === v)?.label ?? v);
      return [{ question: q.label, answer: q.kind === "MULTI" ? text : (text[0] ?? "") }];
    });
    out.push({ role: r.role, status: r.status, completedAt: r.completedAt, updatedAt: r.updatedAt, answers });
  }
  return out;
}
