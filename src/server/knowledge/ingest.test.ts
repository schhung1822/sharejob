import { beforeEach, describe, expect, it, vi } from "vitest";

/** Nhập liệu AI: job nhận việc nguyên tử, duyệt bản nháp có giữ chỗ (không tạo thực thể trùng). */

const db = vi.hoisted(() => ({
  knowledgeSource: { updateMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  knowledgeDraft: { updateMany: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
}));
const callAi = vi.hoisted(() => vi.fn());
const saveKnowledgeEntity = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn(async () => ({ maxRawChars: 50_000, autoPublish: false })) }));
vi.mock("@/server/ai/router", () => ({ callAi, AllProvidersFailed: class extends Error {} }));
vi.mock("@/server/ai/prompts", () => ({ getActivePrompt: vi.fn(), fillPrompt: vi.fn() }));
vi.mock("./write", async (orig) => ({
  ...(await orig<typeof import("./write")>()),
  saveKnowledgeEntity,
  readEntityForEdit: vi.fn(async () => {
    throw new Error("missing");
  }),
}));

import { ActionError } from "@/lib/action";
import { APPROVE_LEASE_MS, approveKnowledgeDraft, extractKnowledgeJob } from "./ingest";

const draft = {
  id: "d1",
  sourceId: "s1",
  entityType: "role",
  action: "create",
  targetId: null,
  title: "Kế toán",
  status: "PENDING",
  data: { key: "role:ke-toan", entity: { name: "Kế toán", fieldId: "f1" } },
};

beforeEach(() => {
  vi.clearAllMocks();
  db.knowledgeDraft.findUnique.mockResolvedValue(draft);
  db.knowledgeDraft.updateMany.mockResolvedValue({ count: 1 });
  saveKnowledgeEntity.mockResolvedValue({ id: "role-1" });
});

describe("approveKnowledgeDraft - giữ chỗ trước khi ghi", () => {
  it("giữ chỗ nguyên tử (PENDING + chưa ai giữ / giữ chỗ quá hạn) rồi mới ghi vào kho", async () => {
    const r = await approveKnowledgeDraft("d1", { publish: false, actorId: "admin-1", withDeps: false });
    expect(r).toMatchObject({ id: "role-1", action: "create" });
    const claim = db.knowledgeDraft.updateMany.mock.calls[0][0];
    expect(claim.where).toMatchObject({ id: "d1", status: "PENDING" });
    const staleBound = claim.where.OR[1].reviewedAt.lt as Date;
    expect(claim.data.reviewedAt.getTime() - staleBound.getTime()).toBe(APPROVE_LEASE_MS);
    // chốt APPROVED chỉ khi vẫn đang giữ đúng chỗ của mình
    const done = db.knowledgeDraft.updateMany.mock.calls[1][0];
    expect(done.where).toMatchObject({ id: "d1", status: "PENDING", reviewedAt: claim.data.reviewedAt });
    expect(done.data.status).toBe("APPROVED");
  });

  it("đang có người khác duyệt → từ chối, KHÔNG ghi vào kho (không tạo thực thể trùng)", async () => {
    db.knowledgeDraft.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(approveKnowledgeDraft("d1", { publish: false, actorId: "admin-2", withDeps: false })).rejects.toThrow(
      /đang được duyệt/,
    );
    expect(saveKnowledgeEntity).not.toHaveBeenCalled();
  });

  it("ghi lỗi → nhả chỗ để duyệt lại được", async () => {
    saveKnowledgeEntity.mockRejectedValue(new ActionError("Trùng tên"));
    await expect(approveKnowledgeDraft("d1", { publish: false, actorId: "admin-1", withDeps: false })).rejects.toThrow(
      "Trùng tên",
    );
    const release = db.knowledgeDraft.updateMany.mock.calls[1][0];
    expect(release.where).toMatchObject({ id: "d1", status: "PENDING" });
    expect(release.data).toEqual({ reviewedAt: null, reviewedBy: null });
  });
});

describe("extractKnowledgeJob - nhận việc nguyên tử", () => {
  it("nguồn đang được job khác xử lý → thoát, không gọi AI", async () => {
    db.knowledgeSource.updateMany.mockResolvedValue({ count: 0 });
    await extractKnowledgeJob("s1");
    expect(db.knowledgeSource.updateMany.mock.calls[0][0].where.OR[0]).toEqual({ status: "PENDING" });
    expect(db.knowledgeSource.findUnique).not.toHaveBeenCalled();
    expect(callAi).not.toHaveBeenCalled();
  });
});
