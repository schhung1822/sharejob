import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A3: action CV - ảnh đại diện tuỳ ý (SSRF qua <img> khi render PDF), Thử lại khi đang xử lý / đã xong,
 * bấm Tạo CV 2 lần chỉ đưa 1 job; job lặp lại không ghi đè CV đã xong; hạn mức tạo CV nguyên tử.
 */

type Row = Record<string, unknown> & { id: string; userId: string; status: string };
const rows = new Map<string, Row>();
const enqueued: Array<{ name: string; data: unknown }> = [];
const sent: string[] = [];
let quotaOk = true;

function matches(row: Row, where: Record<string, unknown>) {
  for (const [k, v] of Object.entries(where)) {
    if (k === "status" && v && typeof v === "object" && "notIn" in v) {
      if ((v as { notIn: string[] }).notIn.includes(row.status)) return false;
    } else if (row[k] !== v) return false;
  }
  return true;
}

vi.mock("@/lib/db", () => ({
  db: {
    cvDocument: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => rows.get(where.id) ?? null),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const r = rows.get(where.id);
        if (!r) throw new Error("P2025");
        Object.assign(r, data);
        return r;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        let count = 0;
        for (const r of rows.values())
          if (matches(r, where)) {
            Object.assign(r, data);
            count++;
          }
        return { count };
      }),
      count: vi.fn(async () => 0),
    },
    jobDescription: { updateMany: vi.fn(async () => ({ count: 1 })) },
  },
}));
vi.mock("@/server/auth/session", () => ({ assertUser: vi.fn(async () => ({ id: "user_aaaaaaaa1" })) }));
vi.mock("@/server/queue", () => ({
  enqueue: vi.fn(async (name: string, data: unknown) => void enqueued.push({ name, data })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/tracking/server-events", () => ({ trackServerEvent: vi.fn(async () => "evt") }));
vi.mock("@/server/profile/repo", () => ({ getProfile: vi.fn(async () => ({ isComplete: true })) }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async () => ({ maxCvPerDay: 2, maxJdChars: 15000 })) }));
vi.mock("@/server/rate-limit", () => ({
  hitRateLimit: vi.fn(async () => ({ ok: quotaOk, count: 0, limit: 0, retryAfterSec: 0 })),
}));
vi.mock("@/server/messaging/transactional", () => ({
  sendTransactional: vi.fn(async (_u: string, kind: string) => void sent.push(kind)),
}));
vi.mock("@/server/cv/own-data-guard", () => ({ assertNotOwnProfile: vi.fn(async () => {}) }));

const { encryptJson } = await import("@/lib/crypto");
const { cvContentSchema } = await import("@/server/cv/types");
const actions = await import("@/server/cv/actions");
const pipeline = await import("@/server/cv/pipeline");

const ANALYSIS = {
  jobTitle: "Dev",
  seniority: "junior",
  tone: "formal",
  criteria: [{ id: "c1", label: "React", weight: 1, type: "skill", keywords: ["react"] }],
  designSuggestion: {
    accentColor: "#1e3a8a",
    fontPairing: "inter",
    density: "normal",
    showPhoto: false,
    headerStyle: "classic",
  },
};
const CV_ID = "cv_aaaaaaaaaa1";
const content = cvContentSchema.parse({
  profile: { fullName: "A", links: {}, avatar: "data:image/webp;base64,AAAA" },
});

beforeEach(() => {
  rows.clear();
  enqueued.length = 0;
  sent.length = 0;
  quotaOk = true;
  rows.set(CV_ID, {
    id: CV_ID,
    userId: "user_aaaaaaaa1",
    status: "READY",
    analysis: ANALYSIS,
    contentEnc: encryptJson(content),
    overridesEnc: null,
    title: "CV",
    templateId: null,
  });
});

describe("saveCvContentAction - ảnh đại diện", () => {
  it("từ chối avatar là URL tuỳ ý (sẽ được Chromium tải khi xuất PDF)", async () => {
    const bad = { ...content, profile: { ...content.profile, avatar: "http://169.254.169.254/latest/meta-data/" } };
    const r = await actions.saveCvContentAction({ cvId: CV_ID, content: bad });
    expect(r.ok).toBe(false);
    expect(rows.get(CV_ID)?.overridesEnc).toBeNull();
  });
  it("cho giữ nguyên ảnh gốc hoặc bỏ ảnh", async () => {
    expect((await actions.saveCvContentAction({ cvId: CV_ID, content })).ok).toBe(true);
    const none = { ...content, profile: { ...content.profile, avatar: "" } };
    expect((await actions.saveCvContentAction({ cvId: CV_ID, content: none })).ok).toBe(true);
  });
});

describe("retry / build - không đưa job trùng", () => {
  it("Thử lại khi đang tạo → không thêm job", async () => {
    rows.get(CV_ID)!.status = "BUILDING";
    const r = await actions.retryCvAction(CV_ID);
    expect(r.ok && r.data.status).toBe("BUILDING");
    expect(enqueued).toHaveLength(0);
  });
  it("Thử lại khi CV đã xong → từ chối (không xoá bản sửa tay)", async () => {
    const r = await actions.retryCvAction(CV_ID);
    expect(r.ok).toBe(false);
    expect(enqueued).toHaveLength(0);
  });
  it("Thử lại CV lỗi → 1 job", async () => {
    rows.get(CV_ID)!.status = "FAILED";
    await actions.retryCvAction(CV_ID);
    expect(enqueued).toEqual([{ name: "cv.build", data: { cvId: CV_ID } }]);
  });
  it("bấm Tạo CV 2 lần → 1 job", async () => {
    rows.get(CV_ID)!.status = "WAITING_TEMPLATE";
    await Promise.all([actions.buildCvAction(CV_ID), actions.buildCvAction(CV_ID)]);
    expect(enqueued).toHaveLength(1);
  });
  it("vượt hạn mức tạo lại trong ngày → từ chối", async () => {
    rows.get(CV_ID)!.status = "FAILED";
    quotaOk = false;
    const r = await actions.retryCvAction(CV_ID);
    expect(r.ok).toBe(false);
    expect(enqueued).toHaveLength(0);
  });
  it("không sửa CV của người khác", async () => {
    rows.get(CV_ID)!.userId = "other_user_1";
    rows.get(CV_ID)!.status = "FAILED";
    expect((await actions.retryCvAction(CV_ID)).ok).toBe(false);
    expect((await actions.saveCvContentAction({ cvId: CV_ID, content })).ok).toBe(false);
  });
});

describe("job lặp lại (BullMQ retry/stalled) không ghi đè CV đã xong", () => {
  it("buildJob bỏ qua CV không ở trạng thái BUILDING", async () => {
    rows.get(CV_ID)!.overridesEnc = "giu-nguyen";
    await pipeline.buildJob(CV_ID);
    expect(rows.get(CV_ID)).toMatchObject({ status: "READY", overridesEnc: "giu-nguyen" });
    expect(sent).toHaveLength(0);
  });
  it("analyzeJob bỏ qua CV không ở trạng thái ANALYZING", async () => {
    rows.get(CV_ID)!.status = "BUILDING";
    await pipeline.analyzeJob(CV_ID);
    expect(rows.get(CV_ID)?.status).toBe("BUILDING");
  });
});

describe("hạn mức tạo CV mỗi ngày", () => {
  it("bộ đếm nguyên tử từ chối dù đếm DB còn dưới hạn mức (xoá CV rồi tạo lại / gửi song song)", async () => {
    quotaOk = false;
    await expect(pipeline.createCvFromJd("user_aaaaaaaa1", "x".repeat(200), "paste")).rejects.toThrow(/hôm nay/);
  });
});
