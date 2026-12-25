import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getPublishedDoc: vi.fn(), getSetting: vi.fn(), program: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/legal", () => ({ getPublishedDoc: mocks.getPublishedDoc }));
vi.mock("@/server/settings", () => ({ getSetting: mocks.getSetting }));
vi.mock("@/server/collaborator/gate", () => ({ loadCollaboratorGate: mocks.program }));

import { HEADHUNT_MIN_COOKIE_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_TERMS_VERSION } from "@/lib/headhunt";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { loadHeadhuntGate } from "@/server/collaborator/headhunt-gate";
import { isExcludedPath } from "@/server/tracking/events";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const docs = (terms: string, privacy: string, cookie: string | null) => {
  mocks.program.mockResolvedValue({ open: true, cfg: {}, termsVersion: terms, privacyVersion: privacy });
  mocks.getPublishedDoc.mockResolvedValue(cookie ? { version: cookie } : null);
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSetting.mockResolvedValue({ enabled: true });
  docs(HEADHUNT_MIN_TERMS_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_COOKIE_VERSION);
});

describe("cổng kênh Tuyển hộ - mặc định ĐÓNG", () => {
  it("đủ công tắc, chương trình và ba văn bản thì mở", async () => {
    expect(await loadHeadhuntGate()).toMatchObject({ open: true, termsVersion: HEADHUNT_MIN_TERMS_VERSION });
  });

  it("thiếu công tắc, chương trình đóng, hoặc MỘT văn bản thấp hơn thì đóng", async () => {
    docs("2.4.0", HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_COOKIE_VERSION);
    expect((await loadHeadhuntGate()).open).toBe(false);
    docs(HEADHUNT_MIN_TERMS_VERSION, "2.5.0", HEADHUNT_MIN_COOKIE_VERSION);
    expect((await loadHeadhuntGate()).open).toBe(false);
    docs(HEADHUNT_MIN_TERMS_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, "1.3.0");
    expect((await loadHeadhuntGate()).open).toBe(false);
    docs(HEADHUNT_MIN_TERMS_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, null);
    expect((await loadHeadhuntGate()).open).toBe(false);
    docs(HEADHUNT_MIN_TERMS_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_COOKIE_VERSION);
    mocks.getSetting.mockResolvedValue({ enabled: false });
    expect((await loadHeadhuntGate()).open).toBe(false);
    mocks.getSetting.mockResolvedValue({ enabled: true });
    mocks.program.mockResolvedValue({ open: false });
    expect((await loadHeadhuntGate()).open).toBe(false);
  });

  it("văn bản trong dự án đã đủ phiên bản để mở", () => {
    const version = (file: string) =>
      read(`docs/legal/${file}`)
        .match(/^version: (.+)$/m)![1]!
        .trim();
    expect(isDocVersionAtLeast(version("terms-of-service.md"), HEADHUNT_MIN_TERMS_VERSION)).toBe(true);
    expect(isDocVersionAtLeast(version("privacy-policy.md"), HEADHUNT_MIN_PRIVACY_VERSION)).toBe(true);
    expect(isDocVersionAtLeast(version("cookie-policy.md"), HEADHUNT_MIN_COOKIE_VERSION)).toBe(true);
    expect(read("docs/legal/cookie-policy.md")).toContain("| aicv_invite |");
  });
});

describe("mã lời mời không lọt ra công cụ đo lường", () => {
  it("trang lời mời bị loại trừ, kể cả khi ghi nguồn truy cập", () => {
    expect(isExcludedPath("/moi/abcdefgh23456789")).toBe(true);
    expect(isExcludedPath("/moi/abcdefgh23456789/ung-tuyen")).toBe(true);
    expect(read("src/components/tracking/analytics.tsx")).toMatch(
      /function captureFirstTouch[\s\S]{0,300}isExcludedPath\(location\.pathname\)\) return;/,
    );
  });
});

describe("email cho người duyệt", () => {
  it("dẫn đúng tab có thật trong Admin › Cộng tác viên", () => {
    const tabs = read("src/app/admin/cong-tac-vien/page.tsx").match(/const TABS = \[[\s\S]*?\]/)![0];
    const links = [...read("src/server/collaborator/notify.ts").matchAll(/cong-tac-vien\?tab=([a-z-]+)/g)];
    expect(links.length).toBeGreaterThan(0);
    for (const [, id] of links) expect(tabs).toContain(`id: "${id}"`);
  });
});
