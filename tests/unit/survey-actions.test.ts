import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountRole } from "@/lib/account-role";
import { decryptJson, encryptJson } from "@/lib/crypto";

/* Khảo sát: lưu, bỏ qua, xoá, xuất dữ liệu và nhắc ở trang đầu khu - với DB giả lưu trong bộ nhớ. */

type Row = {
  id: string;
  userId: string;
  role: AccountRole;
  status: "COMPLETED" | "SKIPPED";
  answers: unknown;
  linksEnc: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
type QRow = {
  id: string;
  role: AccountRole;
  key: string;
  label: string;
  hint: string | null;
  kind: "SINGLE" | "MULTI" | "URL";
  required: boolean;
  maxSelect: number | null;
  source: "CUSTOM" | "FIELDS" | "PROVINCES" | "EXPERIENCE" | "SALARY";
  options: unknown;
  enabled: boolean;
  sortOrder: number;
  createdAt: Date;
};

const viewer = {
  id: "u1",
  roles: ["CANDIDATE"] as AccountRole[],
  hasProfile: false,
  admin: null,
};
let responses: Row[] = [];
let questions: QRow[] = [];
let n = 0;
type Consent = {
  userId: string;
  type: string;
  granted: boolean;
  contentHash: string | null;
  refId: string | null;
};
let consents: Consent[] = [];
const recordConsent = vi.fn(
  async (
    userId: string,
    type: string,
    granted: boolean,
    doc: { version: string; contentHash: string } | null | undefined,
    _tx?: unknown,
    refId?: string,
  ) => {
    consents.push({ userId, type, granted, contentHash: doc?.contentHash ?? null, refId: refId ?? null });
  },
);
const consentRecord = {
  findFirst: vi.fn(
    async ({ where }: { where: { userId: string; type: string; refId: { startsWith: string } } }) =>
      [...consents]
        .reverse()
        .find(
          (c) =>
            c.userId === where.userId && c.type === where.type && (c.refId ?? "").startsWith(where.refId.startsWith),
        ) ?? null,
  ),
};
const getPublishedDoc = vi.fn(async () => ({ version: "1.5.0", contentHash: "h-privacy" }));
let minGroupSize = 5;
const getSetting = vi.fn(async () => ({ minGroupSize }));
let resumeCookie: string | undefined;

const key = (w: { userId_role: { userId: string; role: AccountRole } }) => w.userId_role;
const surveyResponse = {
  findUnique: vi.fn(
    async ({ where }: { where: { userId_role: { userId: string; role: AccountRole } } }) =>
      responses.find((r) => r.userId === key(where).userId && r.role === key(where).role) ?? null,
  ),
  findMany: vi.fn(async ({ where }: { where: { userId?: string; role?: AccountRole; status?: string } }) =>
    responses.filter(
      (r) =>
        (!where.userId || r.userId === where.userId) &&
        (!where.role || r.role === where.role) &&
        (!where.status || r.status === where.status),
    ),
  ),
  upsert: vi.fn(
    async ({
      where,
      create,
      update,
    }: {
      where: { userId_role: { userId: string; role: AccountRole } };
      create: Partial<Row>;
      update: Partial<Row>;
    }) => {
      const found = responses.find((r) => r.userId === key(where).userId && r.role === key(where).role);
      if (found) return Object.assign(found, update);
      const row = {
        id: `r${++n}`,
        answers: {},
        linksEnc: null,
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...create,
      } as Row;
      responses.push(row);
      return row;
    },
  ),
  deleteMany: vi.fn(async ({ where }: { where: { userId: string; role?: AccountRole } }) => {
    const before = responses.length;
    responses = responses.filter((r) => !(r.userId === where.userId && (!where.role || r.role === where.role)));
    return { count: before - responses.length };
  }),
  update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) =>
    Object.assign(
      responses.find((r) => r.id === where.id)!,
      data,
    ),
  ),
  count: vi.fn(async () => 0),
};
const surveyQuestion = {
  findMany: vi.fn(async ({ where }: { where: { role: AccountRole; enabled?: boolean } }) =>
    questions.filter((q) => q.role === where.role && (where.enabled === undefined || q.enabled === where.enabled)),
  ),
  count: vi.fn(
    async ({ where }: { where: { role: AccountRole; enabled: boolean } }) =>
      questions.filter((q) => q.role === where.role && q.enabled === where.enabled).length,
  ),
};
const db = {
  surveyResponse,
  surveyQuestion,
  consentRecord,
  userRole: { count: vi.fn(async () => 5) },
  $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(db)),
  $executeRaw: vi.fn(async () => 1),
};

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => (resumeCookie ? { value: resumeCookie } : undefined) })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/legal", async () => {
  const { createHash } = await import("node:crypto");
  return {
    recordConsent,
    getPublishedDoc,
    hashContent: (s: string) => createHash("sha256").update(s).digest("hex"),
  };
});
vi.mock("@/server/settings", () => ({ getSetting }));
vi.mock("@/server/auth/session", () => ({ assertUser: vi.fn(async () => viewer) }));
vi.mock("@/server/jobboard", () => ({
  getJobCatalog: async () => ({
    fields: [
      { slug: "it", name: "IT" },
      { slug: "sales", name: "Kinh doanh" },
    ],
    provinces: [
      { slug: "ha-noi", name: "Hà Nội", region: "NORTH", isRemote: false },
      { slug: "da-nang", name: "Đà Nẵng", region: "CENTRAL", isRemote: false },
    ],
  }),
}));

const q = (over: Partial<QRow>): QRow => ({
  id: `q${++n}`,
  role: "CANDIDATE",
  key: "k",
  label: "Câu hỏi",
  hint: null,
  kind: "SINGLE",
  required: false,
  maxSelect: null,
  source: "CUSTOM",
  options: [],
  enabled: true,
  sortOrder: 10,
  createdAt: new Date(),
  ...over,
});

const { submitSurveyAction, skipSurveyAction, deleteMySurveysAction } = await import("@/server/survey/actions");
const { exportSurveys, loadQuestions, purgeQuestionAnswers, surveyFormVersion, surveyReminder, surveyResults } =
  await import("@/server/survey/repo");

type Over = { firstTime?: boolean; consent?: boolean; formVersion?: string };
/** Gửi form như trình duyệt: đúng mã băm nội dung đang hiển thị và ô đồng ý đã tích (trừ khi nêu khác). */
async function send(role: AccountRole, answers: Record<string, string | string[]>, over: Over = {}) {
  const formVersion = over.formVersion ?? surveyFormVersion(role, await loadQuestions(role));
  return submitSurveyAction({ role, answers, consent: true, formVersion, ...over });
}

beforeEach(() => {
  vi.clearAllMocks();
  responses = [];
  consents = [];
  minGroupSize = 5;
  viewer.roles = ["CANDIDATE"];
  viewer.hasProfile = false;
  resumeCookie = undefined;
  questions = [
    q({
      key: "stage",
      label: "Giai đoạn?",
      required: true,
      options: [
        { value: "need", label: "Cần việc ngay" },
        { value: "look", label: "Đang xem cơ hội" },
      ],
      sortOrder: 10,
    }),
    q({ key: "fields", label: "Ngành?", kind: "MULTI", maxSelect: 2, source: "FIELDS", sortOrder: 20 }),
    q({ key: "link", label: "Link?", kind: "URL", sortOrder: 30 }),
  ];
});

describe("submitSurveyAction", () => {
  it("lưu câu trả lời, mã hoá đường dẫn, ghi đồng ý kèm mã băm nội dung và đi tiếp như luồng đăng ký", async () => {
    const formVersion = surveyFormVersion("CANDIDATE", await loadQuestions("CANDIDATE"));
    const r = await send(
      "CANDIDATE",
      { stage: "need", fields: ["it"], link: "linkedin.com/in/ban" },
      { firstTime: true },
    );
    expect(r).toMatchObject({ ok: true, data: { redirectTo: "/app/ho-so?lan-dau=1" } });
    const saved = responses[0]!;
    expect(saved).toMatchObject({ status: "COMPLETED", answers: { stage: "need", fields: ["it"] } });
    // đường dẫn không nằm ở cột thống kê và được mã hoá
    expect(JSON.stringify(saved.answers)).not.toContain("linkedin");
    expect(saved.linksEnc).not.toContain("linkedin");
    expect(decryptJson(saved.linksEnc)).toEqual({ link: "https://linkedin.com/in/ban" });
    // bằng chứng: phiên bản Chính sách, mã băm của chính nội dung đã hiển thị, và mã vai trò trong refId
    expect(recordConsent).toHaveBeenCalledWith(
      "u1",
      "SURVEY_RESPONSE",
      true,
      { version: "1.5.0", contentHash: formVersion },
      expect.anything(),
      `CANDIDATE:${saved.id}`,
    );
  });

  it("chưa tích ô đồng ý thì không lưu và không ghi đồng ý", async () => {
    const r = await send("CANDIDATE", { stage: "need" }, { consent: false });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("tích ô đồng ý") });
    expect(responses).toHaveLength(0);
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("nội dung form đổi giữa chừng (mã băm lệch) thì từ chối để người dùng đọc lại", async () => {
    const r = await send("CANDIDATE", { stage: "need" }, { formVersion: "0".repeat(64) });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("vừa được cập nhật") });
    expect(responses).toHaveLength(0);
    expect(recordConsent).not.toHaveBeenCalled();
    // mã băm sai dạng bị chặn ngay ở bước kiểm tra dữ liệu
    expect((await send("CANDIDATE", { stage: "need" }, { formVersion: "abc" })).ok).toBe(false);
  });

  it("sửa lại với nội dung không đổi thì không phải đồng ý lại và không ghi thêm bản ghi", async () => {
    await send("CANDIDATE", { stage: "need" });
    recordConsent.mockClear();
    const r = await send("CANDIDATE", { stage: "look" }, { consent: false });
    expect(r).toMatchObject({ ok: true, data: { redirectTo: "/app" } });
    expect(responses).toHaveLength(1);
    expect(responses[0]?.answers).toEqual({ stage: "look" });
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("nội dung khảo sát đổi sau khi đã đồng ý (thêm câu hỏi, đổi nhãn) thì phải đồng ý lại và ghi bản ghi mới", async () => {
    await send("CANDIDATE", { stage: "need" });
    questions.push(
      q({
        key: "extra",
        label: "Câu mới thêm",
        sortOrder: 40,
        options: [
          { value: "x", label: "X" },
          { value: "y", label: "Y" },
        ],
      }),
    );
    expect((await send("CANDIDATE", { stage: "need" }, { consent: false })).ok).toBe(false);
    recordConsent.mockClear();
    expect((await send("CANDIDATE", { stage: "need" })).ok).toBe(true);
    expect(recordConsent).toHaveBeenCalledTimes(1);
    questions[0]!.label = "Giai đoạn của bạn?";
    expect((await send("CANDIDATE", { stage: "need" }, { consent: false })).ok).toBe(false);
  });

  it("sau khi rút đồng ý (xoá câu trả lời) thì lần sau phải đồng ý lại", async () => {
    await send("CANDIDATE", { stage: "need" });
    await deleteMySurveysAction({ role: "CANDIDATE" });
    expect((await send("CANDIDATE", { stage: "need" }, { consent: false })).ok).toBe(false);
    expect((await send("CANDIDATE", { stage: "need" })).ok).toBe(true);
  });

  it("Chính sách bảo mật đã công bố cũ hơn 1.5.0 thì không nhận câu trả lời", async () => {
    getPublishedDoc.mockResolvedValueOnce({ version: "1.4.0", contentHash: "old" });
    const r = await send("CANDIDATE", { stage: "need" });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Chính sách bảo mật đang được cập nhật") });
    expect(responses).toHaveLength(0);
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("câu đã trả lời mà bỏ trống lần sau thì xoá đường dẫn cũ", async () => {
    await send("CANDIDATE", { stage: "need", link: "linkedin.com/in/ban" });
    await send("CANDIDATE", { stage: "need" }, { consent: false });
    expect(responses[0]?.linksEnc).toBeNull();
  });

  it("thiếu câu bắt buộc hoặc đáp án lạ thì báo lỗi theo khoá câu hỏi và không lưu", async () => {
    const r = await send("CANDIDATE", { fields: ["khong-co"] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors ?? {}).sort()).toEqual(["fields", "stage"]);
    expect(responses).toHaveLength(0);
    expect(recordConsent).not.toHaveBeenCalled();
  });

  it("đáp án lấy từ danh mục được kiểm tra theo danh mục hiện tại và giới hạn số lượng", async () => {
    expect((await send("CANDIDATE", { stage: "need", fields: ["it", "sales"] })).ok).toBe(true);
    questions[1]!.maxSelect = 1;
    const r = await send("CANDIDATE", { stage: "need", fields: ["it", "sales"] }, { consent: false });
    expect(r.ok).toBe(false);
  });

  it("chỉ người có vai trò đó mới lưu được (quản trị viên xem thử không ghi dữ liệu)", async () => {
    viewer.roles = ["EMPLOYER"];
    const r = await send("CANDIDATE", { stage: "need" });
    expect(r).toMatchObject({ ok: false, error: "Bạn chưa có vai trò này." });
    expect(responses).toHaveLength(0);
  });

  it("không có câu hỏi nào đang bật thì không lưu", async () => {
    questions = [];
    expect((await send("CANDIDATE", {})).ok).toBe(false);
  });

  it("từ chối vai trò lạ và dữ liệu sai dạng", async () => {
    expect((await send("OWNER" as AccountRole, {}, { formVersion: "a".repeat(64) })).ok).toBe(false);
    expect((await send("CANDIDATE", { stage: 5 as unknown as string })).ok).toBe(false);
  });

  it("việc đang dở của đúng khu được giữ khi xong khảo sát lần đầu", async () => {
    viewer.roles = ["EMPLOYER"];
    questions = [
      q({
        role: "EMPLOYER",
        key: "p",
        required: true,
        options: [
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ],
      }),
    ];
    resumeCookie = "/app/tin-tuyen-dung/moi";
    const r = await send("EMPLOYER", { p: "a" }, { firstTime: true });
    expect(r).toMatchObject({ data: { redirectTo: "/app/tin-tuyen-dung/moi" } });
  });
});

describe("skipSurveyAction", () => {
  it("ghi nhận để sau nhưng không ghi đè câu trả lời đã có", async () => {
    await send("CANDIDATE", { stage: "need" });
    const r = await skipSurveyAction({ role: "CANDIDATE", firstTime: true });
    expect(r).toMatchObject({ ok: true });
    expect(responses[0]).toMatchObject({ status: "COMPLETED", answers: { stage: "need" } });
  });

  it("lần đầu bỏ qua thì tạo bản ghi SKIPPED, không ghi đồng ý, đi tiếp bình thường", async () => {
    const r = await skipSurveyAction({ role: "CANDIDATE", firstTime: true });
    expect(r).toMatchObject({ ok: true, data: { redirectTo: "/app/ho-so?lan-dau=1" } });
    expect(responses[0]).toMatchObject({ status: "SKIPPED", answers: {} });
    expect(recordConsent).not.toHaveBeenCalled();
  });
});

describe("nhắc khảo sát ở trang đầu khu", () => {
  it("nhắc khi có câu hỏi mà chưa hoàn thành (kể cả đã bấm Để sau)", async () => {
    expect(await surveyReminder("u1", "CANDIDATE")).toBe("todo");
    await skipSurveyAction({ role: "CANDIDATE" });
    expect(await surveyReminder("u1", "CANDIDATE")).toBe("todo");
    await send("CANDIDATE", { stage: "need" });
    expect(await surveyReminder("u1", "CANDIDATE")).toBe("none");
  });

  it("không nhắc khi Chính sách bảo mật đã công bố chưa đủ mới (khảo sát chưa mở)", async () => {
    getPublishedDoc.mockResolvedValueOnce({ version: "1.3.0", contentHash: "old" });
    expect(await surveyReminder("u1", "CANDIDATE")).toBe("none");
  });

  it("không nhắc khi vai trò không có câu hỏi đang bật", async () => {
    expect(await surveyReminder("u1", "EMPLOYER")).toBe("none");
  });
});

describe("deleteMySurveysAction", () => {
  it("xoá mọi câu trả lời và ghi việc rút đồng ý (kèm mã vai trò) cho các khảo sát đã hoàn thành", async () => {
    viewer.roles = ["CANDIDATE", "EMPLOYER"];
    await send("CANDIDATE", { stage: "need" });
    await skipSurveyAction({ role: "EMPLOYER" });
    recordConsent.mockClear();
    const completedId = responses.find((r) => r.status === "COMPLETED")!.id;
    const r = await deleteMySurveysAction();
    expect(r).toMatchObject({ ok: true, data: { count: 2 } });
    expect(responses).toHaveLength(0);
    expect(recordConsent).toHaveBeenCalledTimes(1);
    expect(recordConsent).toHaveBeenCalledWith(
      "u1",
      "SURVEY_RESPONSE",
      false,
      null,
      expect.anything(),
      `CANDIDATE:${completedId}`,
    );
  });

  it("xoá theo từng vai trò thì khảo sát vai trò khác còn nguyên", async () => {
    viewer.roles = ["CANDIDATE", "EMPLOYER"];
    questions.push(
      q({
        role: "EMPLOYER",
        key: "p",
        options: [
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ],
      }),
    );
    await send("CANDIDATE", { stage: "need" });
    await send("EMPLOYER", { p: "a" });
    const r = await deleteMySurveysAction({ role: "EMPLOYER" });
    expect(r).toMatchObject({ ok: true, data: { count: 1 } });
    expect(responses.map((x) => x.role)).toEqual(["CANDIDATE"]);
    expect(consents.filter((c) => !c.granted).map((c) => c.refId?.split(":")[0])).toEqual(["EMPLOYER"]);
    // đồng ý của vai trò ứng viên vẫn còn hiệu lực: sửa lại không phải tích ô
    expect((await send("CANDIDATE", { stage: "look" }, { consent: false })).ok).toBe(true);
  });

  it("vai trò lạ bị từ chối", async () => {
    expect((await deleteMySurveysAction({ role: "OWNER" as AccountRole })).ok).toBe(false);
  });
});

describe("xuất dữ liệu cá nhân", () => {
  it("câu hỏi và đáp án bằng chữ, đường dẫn được giải mã, câu bỏ trống không có mặt", async () => {
    await send("CANDIDATE", { stage: "need", fields: ["it", "sales"], link: "linkedin.com/in/ban" });
    const out = await exportSurveys("u1");
    expect(out).toHaveLength(1);
    expect(out[0]?.answers).toEqual([
      { question: "Giai đoạn?", answer: "Cần việc ngay" },
      { question: "Ngành?", answer: ["IT", "Kinh doanh"] },
      { question: "Link?", answer: "https://linkedin.com/in/ban" },
    ]);
  });
});

describe("kết quả cho Admin", () => {
  it("tổng hợp theo đáp án, không trả câu trả lời của từng người", async () => {
    surveyResponse.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    const views = questions.map((x) => ({
      id: x.id,
      key: x.key,
      label: x.label,
      hint: x.hint,
      kind: x.kind,
      required: x.required,
      maxSelect: x.maxSelect,
      source: x.source,
      options: Array.isArray(x.options) ? (x.options as Array<{ value: string; label: string }>) : [],
    }));
    responses = [
      {
        id: "a",
        userId: "u1",
        role: "CANDIDATE",
        status: "COMPLETED",
        answers: { stage: "need" },
        linksEnc: null,
        completedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "b",
        userId: "u2",
        role: "CANDIDATE",
        status: "COMPLETED",
        answers: { stage: "need" },
        linksEnc: null,
        completedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    minGroupSize = 2;
    const r = await surveyResults("CANDIDATE", views);
    // 1 người "để sau" ít hơn ngưỡng 2 nên bị ẩn, 2 người đã trả lời thì hiện
    expect(r).toMatchObject({ completed: 2, skipped: null, members: 5, truncated: false, hidden: false });
    expect(r.tallies[0]?.rows[0]).toMatchObject({ value: "need", count: 2 });
    expect(JSON.stringify(r)).not.toContain("u1");
  });

  it("vai trò có ít người trả lời hơn ngưỡng thì ẩn mọi con số (không suy ra được từng người)", async () => {
    surveyResponse.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    responses = ["a", "b"].map((id) => ({
      id,
      userId: id,
      role: "CANDIDATE" as const,
      status: "COMPLETED" as const,
      answers: { stage: "need" },
      linksEnc: null,
      completedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    const views = (await loadQuestions("CANDIDATE")).filter((x) => x.kind !== "URL");
    const r = await surveyResults("CANDIDATE", views);
    expect(r).toMatchObject({ completed: null, skipped: null, hidden: true, minGroupSize: 5 });
    for (const tally of r.tallies) {
      expect(tally.answered).toBeNull();
      for (const row of tally.rows) expect(row.count).toBeNull();
    }
  });
});

describe("xoá câu trả lời của câu hỏi đã bị xoá", () => {
  it("bỏ khoá khỏi cột thống kê và khỏi đường dẫn mã hoá, giữ các khoá khác", async () => {
    const mk = (id: string, links: Record<string, string> | null): Row => ({
      id,
      userId: id,
      role: "COLLABORATOR",
      status: "COMPLETED",
      answers: {},
      linksEnc: links ? encryptJson(links) : null,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    responses = [
      mk("a", { link: "https://a.com/", other: "https://b.com/" }),
      mk("b", { link: "https://c.com/" }),
      mk("c", null),
    ];
    await purgeQuestionAnswers("COLLABORATOR", "link");
    expect(db.$executeRaw).toHaveBeenCalledTimes(1);
    expect(decryptJson(responses[0]!.linksEnc)).toEqual({ other: "https://b.com/" });
    // hết đường dẫn thì bỏ hẳn cột mã hoá
    expect(responses[1]!.linksEnc).toBeNull();
    expect(responses[2]!.linksEnc).toBeNull();
  });
});
