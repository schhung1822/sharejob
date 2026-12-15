import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/lib/action";
import { SURVEY_LIMITS } from "@/lib/survey";
import { can } from "@/server/auth/rbac";

/* Admin › Khảo sát: phân quyền, tạo / sửa / sắp xếp / xoá câu hỏi và ghi nhật ký. */

type QRow = {
  id: string;
  role: string;
  key: string;
  sortOrder: number;
  createdAt: Date;
  options?: unknown;
  kind?: string;
  source?: string;
  label?: string;
  enabled?: boolean;
};
/** Một câu hỏi đã có, đủ trường để việc sửa không bị chặn bởi quy tắc khoá kiểu câu hỏi. */
const existingRow = (over: Partial<QRow> = {}): QRow => ({
  id: "q9",
  role: "EMPLOYER",
  key: "size",
  sortOrder: 10,
  createdAt: new Date(),
  kind: "SINGLE",
  source: "CUSTOM",
  label: "Công ty có bao nhiêu người?",
  enabled: true,
  ...over,
});
let rows: QRow[] = [];
let n = 0;
let allowed = true;
const audit = vi.fn(async (_entry: { action: string; meta?: Record<string, unknown> }) => {});
const purge = vi.fn(async () => {});
const refresh = vi.fn();

const surveyQuestion = {
  // Bản sao như DB thật: sửa hàng không làm đổi bản đã đọc
  findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
    const row = rows.find((r) => r.id === where.id);
    return row ? { ...row } : null;
  }),
  findMany: vi.fn(async ({ where }: { where: { role: string } }) => rows.filter((r) => r.role === where.role)),
  create: vi.fn(async ({ data }: { data: Omit<QRow, "id" | "createdAt"> }) => {
    const row = { id: `q${++n}`, createdAt: new Date(), ...data } as QRow;
    rows.push(row);
    return row;
  }),
  update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<QRow> }) =>
    Object.assign(
      rows.find((r) => r.id === where.id)!,
      data,
    ),
  ),
  delete: vi.fn(async ({ where }: { where: { id: string } }) => {
    rows = rows.filter((r) => r.id !== where.id);
  }),
};
const db = {
  surveyQuestion,
  $transaction: vi.fn(async (arg: unknown) =>
    Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => Promise<unknown>)(db),
  ),
};

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: refresh }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/audit", () => ({ audit }));
vi.mock("@/server/survey/repo", () => ({ purgeQuestionAnswers: purge }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => {
    if (!allowed) throw new ActionError("Bạn không có quyền thực hiện thao tác này.");
    return { id: "admin1" };
  }),
}));

const { saveSurveyQuestion, moveSurveyQuestion, deleteSurveyQuestion } = await import("@/server/admin/surveys");

const valid = {
  label: "Bạn đang ở giai đoạn nào?",
  kind: "SINGLE" as const,
  required: true,
  source: "CUSTOM" as const,
  options: [{ label: "Cần việc ngay" }, { label: "Đang xem cơ hội" }],
  enabled: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  rows = [];
  allowed = true;
});

describe("phân quyền", () => {
  it("xem kết quả cho cả chỉ-xem và hỗ trợ; chỉ quản trị và chủ sở hữu được sửa câu hỏi", () => {
    expect(can("VIEWER", "surveys.view")).toBe(true);
    expect(can("SUPPORT", "surveys.view")).toBe(true);
    expect(can("VIEWER", "surveys.manage")).toBe(false);
    expect(can("SUPPORT", "surveys.manage")).toBe(false);
    expect(can("ADMIN", "surveys.manage")).toBe(true);
    expect(can("OWNER", "surveys.manage")).toBe(true);
  });

  it("không có quyền thì không đụng tới dữ liệu", async () => {
    allowed = false;
    for (const r of [
      await saveSurveyQuestion({ ...valid, role: "CANDIDATE" }),
      await moveSurveyQuestion({ id: "x", direction: "up" }),
      await deleteSurveyQuestion({ id: "x" }),
    ])
      expect(r).toMatchObject({ ok: false, error: "Bạn không có quyền thực hiện thao tác này." });
    expect(surveyQuestion.create).not.toHaveBeenCalled();
    expect(surveyQuestion.update).not.toHaveBeenCalled();
    expect(surveyQuestion.delete).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("saveSurveyQuestion", () => {
  it("tạo câu hỏi mới: sinh khoá, gán giá trị đáp án, xếp cuối, ghi nhật ký không kèm nội dung", async () => {
    rows = [{ id: "old", role: "CANDIDATE", key: "giai-doan-nao", sortOrder: 40, createdAt: new Date() }];
    const r = await saveSurveyQuestion({ ...valid, role: "CANDIDATE" });
    expect(r.ok).toBe(true);
    const data = surveyQuestion.create.mock.calls[0]![0].data as Record<string, unknown>;
    expect(data).toMatchObject({ role: "CANDIDATE", sortOrder: 50, maxSelect: null, source: "CUSTOM", required: true });
    expect(String(data.key)).toMatch(/^ban-dang-o-giai-doan-nao/);
    expect(data.options).toEqual([
      { value: "can-viec-ngay", label: "Cần việc ngay" },
      { value: "dang-xem-co-hoi", label: "Đang xem cơ hội" },
    ]);
    const entry = audit.mock.calls[0]![0];
    expect(entry.action).toBe("survey.question.create");
    expect(JSON.stringify(entry)).not.toContain("Cần việc ngay");
  });

  it("sửa câu hỏi: đáp án cũ giữ giá trị khi đổi chữ", async () => {
    rows = [existingRow()];
    const r = await saveSurveyQuestion({
      ...valid,
      id: "q9",
      options: [{ value: "nho", label: "Dưới 10 người (đã đổi chữ)" }, { label: "Từ 10 người" }],
    });
    expect(r.ok).toBe(true);
    expect(surveyQuestion.update.mock.calls[0]![0].data.options).toEqual([
      { value: "nho", label: "Dưới 10 người (đã đổi chữ)" },
      { value: "tu-10-nguoi", label: "Từ 10 người" },
    ]);
    // khoá câu hỏi không đổi khi sửa
    expect(surveyQuestion.update.mock.calls[0]![0].data).not.toHaveProperty("key");
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "survey.question.update", targetId: "q9" }));
  });

  it("đáp án lấy từ danh mục thì không lưu đáp án tự nhập; ô đường dẫn thì không có đáp án", async () => {
    await saveSurveyQuestion({
      ...valid,
      role: "CANDIDATE",
      kind: "MULTI",
      maxSelect: 3,
      source: "FIELDS",
      options: [],
    });
    expect(surveyQuestion.create.mock.calls[0]![0].data).toMatchObject({ source: "FIELDS", options: [], maxSelect: 3 });
    await saveSurveyQuestion({ ...valid, role: "COLLABORATOR", kind: "URL", required: false, options: [] });
    expect(surveyQuestion.create.mock.calls[1]![0].data).toMatchObject({
      kind: "URL",
      source: "CUSTOM",
      options: [],
      maxSelect: null,
    });
  });

  it("chặn số giấy tờ trong câu hỏi hoặc đáp án, vai trò lạ, quá giới hạn câu hỏi, câu không còn", async () => {
    const idNumber = await saveSurveyQuestion({ ...valid, role: "CANDIDATE", label: "Số CCCD 012345678901 của bạn?" });
    expect(idNumber).toMatchObject({ ok: false });
    expect(
      await saveSurveyQuestion({
        ...valid,
        role: "CANDIDATE",
        options: [{ label: "A" }, { label: "CMND số 123456789" }],
      }),
    ).toMatchObject({ ok: false });
    expect((await saveSurveyQuestion({ ...valid, role: "ADMIN" })).ok).toBe(false);
    rows = Array.from({ length: SURVEY_LIMITS.questionsPerRole }, (_, i) => ({
      id: `q${i}`,
      role: "CANDIDATE",
      key: `k${i}`,
      sortOrder: i,
      createdAt: new Date(),
    }));
    expect(await saveSurveyQuestion({ ...valid, role: "CANDIDATE" })).toMatchObject({ ok: false });
    expect(await saveSurveyQuestion({ ...valid, id: "khong-co" })).toMatchObject({ ok: false });
    expect(surveyQuestion.create).not.toHaveBeenCalled();
  });

  it("dữ liệu sai thì trả lỗi theo trường", async () => {
    const r = await saveSurveyQuestion({ ...valid, role: "CANDIDATE", label: "ngắn", options: [{ label: "A" }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors ?? {})).toEqual(expect.arrayContaining(["label", "options"]));
  });
});

describe("quy tắc nội dung câu hỏi", () => {
  it("chặn câu hỏi về chủ đề Chính sách cam kết không hỏi, nhưng đáp án ngành nghề trùng chữ thì được", async () => {
    for (const label of [
      "Tình trạng sức khoẻ của bạn thế nào?",
      "Bạn đã kết hôn chưa? Tình trạng hôn nhân",
      "Giới tính của bạn là gì?",
      "Bạn bao nhiêu tuổi?",
      "Bạn có tiền án tiền sự không?",
    ]) {
      const r = await saveSurveyQuestion({ ...valid, role: "CANDIDATE", label });
      expect(r, label).toMatchObject({ ok: false });
    }
    expect(surveyQuestion.create).not.toHaveBeenCalled();
    // chữ "sức khoẻ", "ngân hàng" trong đáp án ngành là bình thường
    const ok = await saveSurveyQuestion({
      ...valid,
      role: "CANDIDATE",
      label: "Bạn muốn làm ở lĩnh vực nào?",
      options: [{ label: "Y tế - Chăm sóc sức khoẻ" }, { label: "Tài chính - Ngân hàng" }],
    });
    expect(ok.ok).toBe(true);
  });

  it("ô nhập đường dẫn chỉ dùng cho cộng tác viên và không được đặt bắt buộc", async () => {
    const url = { ...valid, kind: "URL" as const, options: [], required: false };
    expect(await saveSurveyQuestion({ ...url, role: "CANDIDATE" })).toMatchObject({ ok: false });
    expect(await saveSurveyQuestion({ ...url, role: "EMPLOYER" })).toMatchObject({ ok: false });
    expect(await saveSurveyQuestion({ ...url, role: "COLLABORATOR", required: true })).toMatchObject({ ok: false });
    expect(surveyQuestion.create).not.toHaveBeenCalled();
    expect((await saveSurveyQuestion({ ...url, role: "COLLABORATOR" })).ok).toBe(true);
  });

  it("câu đã có thì không đổi được kiểu hay nguồn đáp án", async () => {
    rows = [existingRow()];
    expect(await saveSurveyQuestion({ ...valid, id: "q9", kind: "MULTI", maxSelect: 2 })).toMatchObject({ ok: false });
    expect(await saveSurveyQuestion({ ...valid, id: "q9", source: "FIELDS", options: [] })).toMatchObject({
      ok: false,
    });
    expect(surveyQuestion.update).not.toHaveBeenCalled();
  });
});

describe("sửa câu hỏi đã có câu trả lời", () => {
  it("chọn đổi nghĩa thì xoá câu trả lời cũ của câu đó cùng giao dịch; chỉ sửa chữ thì giữ", async () => {
    rows = [existingRow()];
    await saveSurveyQuestion({ ...valid, id: "q9", label: "Công ty bạn có bao nhiêu nhân viên?" });
    expect(purge).not.toHaveBeenCalled();
    await saveSurveyQuestion({ ...valid, id: "q9", label: "Đổi nghĩa hoàn toàn", resetAnswers: true });
    expect(purge).toHaveBeenCalledWith("EMPLOYER", "size", expect.anything());
    expect(db.$transaction).toHaveBeenCalled();
  });

  it("nhật ký ghi nhãn trước và sau khi đổi chữ (để dựng lại người dùng đã thấy gì)", async () => {
    rows = [existingRow({ label: "Cũ?" })];
    await saveSurveyQuestion({ ...valid, id: "q9", label: "Mới thay chữ nhé?" });
    const entry = audit.mock.calls[0]![0];
    expect(entry.meta).toMatchObject({ labelFrom: "Cũ?", labelTo: "Mới thay chữ nhé?" });
  });

  it("tắt câu hỏi kiểu đường dẫn thì xoá các đường dẫn đã lưu", async () => {
    rows = [existingRow({ id: "u1", role: "COLLABORATOR", key: "link", kind: "URL" })];
    const r = await saveSurveyQuestion({
      ...valid,
      id: "u1",
      kind: "URL",
      required: false,
      options: [],
      enabled: false,
    });
    expect(r.ok).toBe(true);
    expect(purge).toHaveBeenCalledWith("COLLABORATOR", "link", expect.anything());
    // câu chọn đáp án bị tắt thì giữ câu trả lời để thống kê
    purge.mockClear();
    rows = [existingRow()];
    await saveSurveyQuestion({ ...valid, id: "q9", enabled: false });
    expect(purge).not.toHaveBeenCalled();
  });
});

describe("moveSurveyQuestion", () => {
  const set = () => {
    rows = ["a", "b", "c"].map((k, i) => ({
      id: k,
      role: "CANDIDATE",
      key: k,
      sortOrder: (i + 1) * 10,
      createdAt: new Date(i),
    }));
  };

  it("hoán đổi với câu liền kề và đánh số lại cả dãy", async () => {
    set();
    expect((await moveSurveyQuestion({ id: "b", direction: "up" })).ok).toBe(true);
    const order = surveyQuestion.update.mock.calls.map((c) => [c[0].where.id, c[0].data.sortOrder]);
    expect(order).toEqual([
      ["b", 10],
      ["a", 20],
      ["c", 30],
    ]);
  });

  it("câu đầu bấm lên, câu cuối bấm xuống thì không làm gì", async () => {
    set();
    expect((await moveSurveyQuestion({ id: "a", direction: "up" })).ok).toBe(true);
    expect((await moveSurveyQuestion({ id: "c", direction: "down" })).ok).toBe(true);
    expect(surveyQuestion.update).not.toHaveBeenCalled();
  });
});

describe("deleteSurveyQuestion", () => {
  it("xoá câu hỏi rồi xoá luôn câu trả lời của câu đó, có nhật ký", async () => {
    rows = [existingRow({ id: "q1", key: "pain" })];
    const r = await deleteSurveyQuestion({ id: "q1" });
    expect(r.ok).toBe(true);
    expect(rows).toHaveLength(0);
    expect(purge).toHaveBeenCalledWith("EMPLOYER", "pain", expect.anything());
    // xoá câu hỏi và dọn câu trả lời cùng một giao dịch, không để câu trả lời mồ côi khi một bước lỗi
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "survey.question.delete", meta: { role: "EMPLOYER", key: "pain" } }),
    );
    expect((await deleteSurveyQuestion({ id: "q1" })).ok).toBe(false);
  });
});
