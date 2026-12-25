import sharp from "sharp";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  assertUser: vi.fn(),
  assertAdmin: vi.fn(),
  getViewer: vi.fn(),
  gate: vi.fn(),
  save: vi.fn(),
  addImage: vi.fn(),
  unpublish: vi.fn(),
  audit: vi.fn(),
  notify: vi.fn(),
  findProfile: vi.fn(),
  updateProfile: vi.fn(),
  deleteImages: vi.fn(),
  findImage: vi.fn(),
  editProfile: vi.fn(),
  reconsent: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => {
  const db = {
    companyProfile: { findUnique: m.findProfile, updateMany: m.updateProfile, update: m.editProfile },
    companyImage: { findUnique: m.findImage, deleteMany: m.deleteImages },
    $transaction: (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db };
});
vi.mock("@/server/auth/session", () => ({
  assertUser: m.assertUser,
  assertAdmin: m.assertAdmin,
  getViewer: m.getViewer,
}));
vi.mock("@/server/audit", () => ({ audit: m.audit }));
vi.mock("@/server/legal", () => ({ hashContent: (s: string) => `h${s.length}`, needsReconsent: m.reconsent }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/server/jobboard", () => ({
  getJobCatalog: vi.fn(async () => ({
    fields: [{ slug: "cong-nghe", name: "Công nghệ" }],
    provinces: [{ slug: "ha-noi", name: "Hà Nội" }],
  })),
}));
vi.mock("@/server/company/gate", () => ({ loadCompanyPageGate: m.gate }));
vi.mock("@/server/company/notify", () => ({ notifyCompanyPage: m.notify }));
vi.mock("@/server/company/repo", () => ({
  addCompanyImage: m.addImage,
  deleteCompanyPage: vi.fn(),
  saveCompanyPage: m.save,
  startCompany: vi.fn(),
  unpublishCompanyPage: m.unpublish,
}));

import { GET } from "@/app/api/cong-ty/anh/[id]/route";
import { companyContentSchema, companyPageConsentText } from "@/lib/company-page";
import { saveCompanyPageAction, unpublishCompanyPageAction, uploadCompanyImageAction } from "@/server/company/actions";
import { removeCompanyImageAction, reviewCompanyPageAction } from "@/server/company/admin";
import { normalizeCompanyImage } from "@/server/company/image";

const EMP = "employer0001";
const OPEN = {
  enabled: true,
  canSubmit: true,
  privacyVersion: "2.8.0",
  termsVersion: "2.7.0",
  aboutMin: 50,
  maxPhotos: 2,
};
const GOOD = { about: "Chúng tôi làm phần mềm quản lý. ".repeat(4), fieldSlug: "cong-nghe", sizeBand: "10-49" };
const png = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#0a7" } })
    .withMetadata({ exif: { IFD0: { Copyright: "bi mat" } } })
    .png()
    .toBuffer();

beforeEach(() => {
  vi.clearAllMocks();
  m.assertUser.mockResolvedValue({ id: "u1", roles: ["EMPLOYER"] });
  m.assertAdmin.mockResolvedValue({ id: "admin1" });
  m.getViewer.mockResolvedValue(null);
  m.gate.mockResolvedValue(OPEN);
  m.save.mockResolvedValue({ id: EMP, name: "ABC", slug: "abc" });
  m.unpublish.mockResolvedValue({ id: EMP, name: "ABC", slug: "abc" });
  m.updateProfile.mockResolvedValue({ count: 1 });
  m.deleteImages.mockResolvedValue({ count: 1 });
  m.reconsent.mockResolvedValue([]);
});

describe("lưu và gửi duyệt", () => {
  const save = (patch: object = {}) =>
    saveCompanyPageAction({
      employerId: EMP,
      submit: true,
      confirmed: true,
      publicConsent: true,
      consentHash: `h${companyPageConsentText().length}`,
      content: GOOD,
      ...patch,
    });

  it("gửi duyệt đủ điều kiện: lưu kèm phiên bản Chính sách bảo mật", async () => {
    expect(await save()).toMatchObject({ ok: true });
    expect(m.save).toHaveBeenCalledWith("u1", EMP, expect.objectContaining({ fieldSlug: "cong-nghe" }), {
      privacyVersion: "2.8.0",
    });
  });

  it("thiếu ô đồng ý hoặc nội dung chưa đủ thì không lưu", async () => {
    expect(await save({ publicConsent: false })).toMatchObject({
      ok: false,
      fieldErrors: { publicConsent: expect.any(String) },
    });
    expect(await save({ confirmed: false })).toMatchObject({
      ok: false,
      fieldErrors: { confirmed: expect.any(String) },
    });
    expect(await save({ content: {} })).toMatchObject({ ok: false, fieldErrors: { about: expect.any(String) } });
    expect(m.save).not.toHaveBeenCalled();
  });

  it("văn bản chưa công bố đủ phiên bản: lưu nháp được, gửi duyệt thì không", async () => {
    m.gate.mockResolvedValue({ ...OPEN, canSubmit: false });
    expect(await save()).toMatchObject({ ok: false });
    expect(await save({ submit: false, content: {} })).toMatchObject({ ok: true });
    expect(m.save).toHaveBeenCalledTimes(1);
    expect(m.save.mock.calls[0]![3]).toBeNull();
  });

  it("câu cam kết trên form đã cũ, hoặc còn văn bản phải đồng ý lại: không gửi duyệt", async () => {
    expect(await save({ consentHash: "cu" })).toMatchObject({ ok: false });
    m.reconsent.mockResolvedValue(["TERMS"]);
    expect(await save()).toMatchObject({ ok: false });
    expect(m.save).not.toHaveBeenCalled();
  });

  it("chưa công bố văn bản nêu ảnh thì không nhận ảnh", async () => {
    m.gate.mockResolvedValue({ ...OPEN, canSubmit: false });
    const fd = new FormData();
    fd.set("employerId", EMP);
    fd.set("kind", "PHOTO");
    fd.set("file", new File([new Uint8Array(await png(1200, 800))], "a.png"));
    expect(await uploadCompanyImageAction(fd)).toMatchObject({ ok: false });
    expect(m.addImage).not.toHaveBeenCalled();
    m.gate.mockResolvedValue(OPEN);
    m.addImage.mockResolvedValue("photo00001");
    expect(await uploadCompanyImageAction(fd)).toMatchObject({ ok: true });
  });

  it("tính năng tắt: không lưu, không tải ảnh, nhưng vẫn ngừng hiển thị được", async () => {
    m.gate.mockResolvedValue({ ...OPEN, enabled: false, canSubmit: false });
    expect(await save({ submit: false })).toMatchObject({ ok: false });
    expect(await uploadCompanyImageAction(new FormData())).toMatchObject({ ok: false });
    expect(await unpublishCompanyPageAction(EMP)).toMatchObject({ ok: true });
  });

  it("quá số ảnh cho phép, lĩnh vực hay nơi làm việc ngoài danh mục thì từ chối", async () => {
    const photos = ["photo00001", "photo00002", "photo00003"].map((id) => ({ id, caption: "" }));
    for (const patch of [{ photos }, { fieldSlug: "la" }, { provinceSlugs: ["la"] }])
      expect(await save({ submit: false, content: { ...GOOD, ...patch } })).toMatchObject({ ok: false });
    expect(m.save).not.toHaveBeenCalled();
  });
});

describe("ảnh", () => {
  it("mã hoá lại thành WebP, thu nhỏ và bỏ thông tin ẩn", async () => {
    const out = await normalizeCompanyImage(new Uint8Array(await png(2400, 1200)), "PHOTO");
    const meta = await sharp(out.data).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 1600, height: 800 });
    expect(meta.exif).toBeUndefined();
    expect(out).toMatchObject({ width: 1600, height: 800 });
  });

  it("logo luôn vuông; ảnh quá nhỏ hoặc không phải ảnh thì từ chối", async () => {
    expect(await normalizeCompanyImage(new Uint8Array(await png(300, 100)), "LOGO")).toMatchObject({
      width: 400,
      height: 400,
    });
    await expect(normalizeCompanyImage(new Uint8Array(await png(300, 200)), "COVER")).rejects.toThrow("quá nhỏ");
    await expect(normalizeCompanyImage(new TextEncoder().encode("<svg onload=alert(1)>"), "LOGO")).rejects.toThrow(
      "PNG",
    );
  });

  const image = (patch: { live?: unknown; liveAt?: Date | null; employer?: object } = {}) => ({
    profile: {
      live: companyContentSchema.parse({ coverId: "cover00001" }),
      liveAt: new Date(),
      ...patch,
      employer: {
        ownerId: "u1",
        managed: false,
        verifiedAt: new Date(),
        owner: { status: "ACTIVE" },
        ...patch.employer,
      },
    },
    data: new Uint8Array([1, 2]),
  });
  const get = (id = "cover00001") => GET({} as NextRequest, { params: Promise.resolve({ id }) });

  it("ảnh của bản đang hiển thị thì ai cũng xem được", async () => {
    m.findImage.mockResolvedValue(image());
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("public");
  });

  it.each([
    ["ảnh chỉ có trong bản nháp", image({ live: companyContentSchema.parse({}) })],
    ["trang chưa duyệt", image({ live: null, liveAt: null })],
    ["doanh nghiệp mất xác minh", image({ employer: { verifiedAt: null } })],
    ["tài khoản đã khoá", image({ employer: { owner: { status: "DELETED" } } })],
  ])("%s: khách và người khác nhận 404, chủ trang xem được và không bị lưu đệm chung", async (_n, row) => {
    m.findImage.mockResolvedValue(row);
    expect((await get()).status).toBe(404);
    m.getViewer.mockResolvedValue({ id: "khac", admin: null });
    expect((await get()).status).toBe(404);
    m.getViewer.mockResolvedValue({ id: "u1", admin: null });
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("duyệt", () => {
  const SAVED = new Date("2026-12-25T03:00:00.000Z");
  const profile = (patch: object = {}) => ({
    status: "PENDING",
    draft: companyContentSchema.parse(GOOD),
    liveAt: null,
    savedAt: SAVED,
    employer: { slug: "abc", verifiedAt: new Date(), owner: { status: "ACTIVE" } },
    ...patch,
  });
  const review = (patch: object) =>
    reviewCompanyPageAction({ employerId: EMP, version: SAVED.toISOString(), decision: "approve", ...patch } as never);

  it("duyệt: chép bản gửi sang bản hiển thị, chỉ khi người đăng chưa sửa", async () => {
    m.findProfile.mockResolvedValue(profile());
    expect(await review({})).toMatchObject({ ok: true });
    expect(m.assertAdmin).toHaveBeenCalledWith("jobs.moderate");
    const arg = m.updateProfile.mock.calls[0]![0];
    expect(arg.where).toEqual({ employerId: EMP, savedAt: SAVED, status: "PENDING" });
    expect(arg.data).toMatchObject({ status: "PUBLISHED", live: { fieldSlug: "cong-nghe" } });
    expect(m.notify).toHaveBeenCalledWith(EMP, { kind: "approved" });
  });

  it("không duyệt khi chưa xác minh, đã đổi nội dung hoặc không còn chờ", async () => {
    m.findProfile.mockResolvedValue(
      profile({ employer: { slug: "abc", verifiedAt: null, owner: { status: "ACTIVE" } } }),
    );
    expect(await review({})).toMatchObject({ ok: false });
    m.findProfile.mockResolvedValue(profile({ savedAt: new Date() }));
    expect(await review({})).toMatchObject({ ok: false });
    m.findProfile.mockResolvedValue(profile({ status: "DRAFT" }));
    expect(await review({})).toMatchObject({ ok: false });
    expect(m.updateProfile).not.toHaveBeenCalled();
  });

  it("trả về bắt buộc có lời nhắn và giữ bản đang hiển thị; gỡ thì bỏ bản đó; nhật ký không có lời nhắn", async () => {
    m.findProfile.mockResolvedValue(profile({ liveAt: new Date() }));
    expect(await review({ decision: "reject", note: "" })).toMatchObject({ ok: false });
    expect(await review({ decision: "reject", note: "Ảnh số 2 có trẻ em" })).toMatchObject({ ok: true });
    expect(m.updateProfile.mock.calls[0]![0].data).not.toHaveProperty("live");
    expect(await review({ decision: "remove", note: "Ảnh số 2 có trẻ em" })).toMatchObject({ ok: true });
    expect(m.updateProfile.mock.calls[1]![0].data).toMatchObject({ status: "REJECTED", liveAt: null });
    expect(JSON.stringify(m.audit.mock.calls)).not.toContain("trẻ em");
  });

  it("xoá riêng một ảnh: rời cả bản hiển thị lẫn bản nháp, giữ phần còn lại, báo người đăng", async () => {
    const photos = ["photo00001", "photo00002"].map((id) => ({ id, caption: "" }));
    const both = companyContentSchema.parse({ ...GOOD, coverId: "cover00001", photos });
    m.findProfile.mockResolvedValue(profile({ draft: both, live: both }));
    expect(await removeCompanyImageAction({ employerId: EMP, imageId: "photo00002" })).toMatchObject({ ok: true });
    expect(m.assertAdmin).toHaveBeenCalledWith("jobs.moderate");
    expect(m.deleteImages).toHaveBeenCalledWith({ where: { id: "photo00002", employerId: EMP } });
    const { data } = m.editProfile.mock.calls[0]![0];
    for (const c of [data.live, data.draft])
      expect(c).toMatchObject({ coverId: "cover00001", photos: [{ id: "photo00001" }] });
    expect(m.notify).toHaveBeenCalledWith(EMP, expect.objectContaining({ kind: "image" }));

    m.deleteImages.mockResolvedValue({ count: 0 });
    expect(await removeCompanyImageAction({ employerId: EMP, imageId: "photo00009" })).toMatchObject({ ok: false });
  });
});
