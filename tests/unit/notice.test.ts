import { describe, expect, it } from "vitest";
import {
  NOTICE_CONTENT_MAX,
  NOTICE_TITLE_MAX,
  hasNoticeBody,
  noticeInputSchema,
  noticeLevelOf,
  noticePhase,
  noticePreview,
  normalizeNoticeContent,
} from "@/lib/notice";

describe("thông báo: kiểm tra dữ liệu nhập", () => {
  it("tiêu đề bắt buộc, gộp khoảng trắng và xuống dòng thành một dòng", () => {
    const r = noticeInputSchema.parse({ title: "  Bảo trì   hệ thống\n23h tối nay  " });
    expect(r.title).toBe("Bảo trì hệ thống 23h tối nay");
    expect(r.content).toBe("");
    expect(r.level).toBe("info");
    expect(r.audience).toBe("ALL");
    expect(r.isActive).toBe(true);
  });

  it("tiêu đề quá ngắn hoặc quá dài bị từ chối kèm lời báo tiếng Việt", () => {
    const short = noticeInputSchema.safeParse({ title: "  ab " });
    expect(short.success).toBe(false);
    if (!short.success) expect(short.error.issues[0]?.message).toBe("Nhập tiêu đề (ít nhất 3 ký tự).");

    const long = noticeInputSchema.safeParse({ title: "a".repeat(NOTICE_TITLE_MAX + 1) });
    expect(long.success).toBe(false);
    if (!long.success) expect(long.error.issues[0]?.message).toContain(String(NOTICE_TITLE_MAX));
    expect(noticeInputSchema.safeParse({ title: "a".repeat(NOTICE_TITLE_MAX) }).success).toBe(true);
  });

  it("nội dung có giới hạn độ dài", () => {
    expect(noticeInputSchema.safeParse({ title: "Tiêu đề", content: "x".repeat(NOTICE_CONTENT_MAX) }).success).toBe(
      true,
    );
    const over = noticeInputSchema.safeParse({ title: "Tiêu đề", content: "x".repeat(NOTICE_CONTENT_MAX + 1) });
    expect(over.success).toBe(false);
    if (!over.success) expect(over.error.issues[0]?.path).toEqual(["content"]);
  });

  it("nội dung chỉ có ký hiệu định dạng trống coi như không có nội dung", () => {
    expect(normalizeNoticeContent("### \n\n- \n")).toBe("");
    expect(hasNoticeBody("### \n\n- ")).toBe(false);
    expect(hasNoticeBody("   ")).toBe(false);
    expect(hasNoticeBody("Có chữ")).toBe(true);
    expect(noticeInputSchema.parse({ title: "Tiêu đề", content: "- \n- " }).content).toBe("");
  });

  it("nội dung chuẩn hoá xuống dòng kiểu Windows và cắt khoảng trắng hai đầu", () => {
    expect(normalizeNoticeContent("\r\n  Dòng một\r\n\r\nDòng hai  \r\n")).toBe("Dòng một\n\nDòng hai");
  });

  it("mức độ và đối tượng lạ bị từ chối, mức độ lạ trong dữ liệu cũ coi là thông tin", () => {
    expect(noticeInputSchema.safeParse({ title: "Tiêu đề", level: "danger" }).success).toBe(false);
    expect(noticeInputSchema.safeParse({ title: "Tiêu đề", audience: "EMPLOYER" }).success).toBe(false);
    expect(noticeLevelOf("warning")).toBe("warning");
    expect(noticeLevelOf("info")).toBe("info");
    expect(noticeLevelOf("whatever")).toBe("info");
  });
});

describe("thông báo: đoạn tóm tắt", () => {
  it("bỏ ký hiệu định dạng, gộp dòng", () => {
    const p = noticePreview("### Lịch bảo trì\n\n**Từ 23h** đến *1h sáng*.\n\n- Web\n- Ứng dụng");
    expect(p).not.toContain("###");
    expect(p).not.toContain("**");
    expect(p).toContain("Lịch bảo trì");
    expect(p).toContain("Từ 23h đến 1h sáng.");
    expect(p).not.toContain("\n");
  });

  it("ngắn thì giữ nguyên, dài thì cắt ở ranh giới từ kèm dấu ba chấm", () => {
    expect(noticePreview("Ngắn gọn thôi")).toBe("Ngắn gọn thôi");
    const long = "từ ".repeat(100).trim();
    const p = noticePreview(long, 50);
    expect(p.endsWith("…")).toBe(true);
    expect(p.length).toBeLessThanOrEqual(51);
    expect(p).not.toMatch(/\s…$/);
  });

  it("nội dung rỗng cho tóm tắt rỗng", () => {
    expect(noticePreview("")).toBe("");
  });
});

describe("thông báo: tình trạng hiển thị", () => {
  const now = new Date("2026-12-22T05:00:00Z");
  const hour = 3600_000;
  const at = (h: number) => new Date(now.getTime() + h * hour);

  it("tắt tay luôn thắng mọi lịch", () => {
    expect(noticePhase({ isActive: false, startsAt: null, endsAt: null }, now)).toBe("off");
    expect(noticePhase({ isActive: false, startsAt: at(-5), endsAt: at(5) }, now)).toBe("off");
  });

  it("chưa tới giờ là hẹn giờ, quá hạn là hết hạn, còn lại đang hiển thị", () => {
    expect(noticePhase({ isActive: true, startsAt: at(2), endsAt: null }, now)).toBe("scheduled");
    expect(noticePhase({ isActive: true, startsAt: at(-5), endsAt: at(-1) }, now)).toBe("expired");
    expect(noticePhase({ isActive: true, startsAt: at(-5), endsAt: at(5) }, now)).toBe("live");
    expect(noticePhase({ isActive: true, startsAt: null, endsAt: null }, now)).toBe("live");
  });
});
