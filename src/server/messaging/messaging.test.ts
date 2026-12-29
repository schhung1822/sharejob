import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildZnsData, firstNameOf, htmlToText, renderEmail, validateTemplate, type RenderContext } from "./render";
import { isWithinWindow, nextSendTime, startOfVnDay, throttleDelay, vnMinuteOfDay } from "./window";
import { createUnsubscribeToken, unsubscribeUrls, verifyUnsubscribeToken } from "./unsubscribe";
import { selectRecipients, type AudienceUser } from "./audience";

const ctx: RenderContext = {
  site: { name: "AI-CV", url: "https://ai-cv.example" },
  company: { name: "Công ty ABC", address: "1 Đường A, Hà Nội", email: "hi@example.com" },
  marketingPrefix: "[QC]",
};

describe("renderEmail", () => {
  it("email marketing có tiền tố tiêu đề, link huỷ và header one-click", () => {
    const r = renderEmail({
      subject: "Việc làm mới cho {{firstName}}",
      bodyHtml: "<p>Chào {{name}}</p>",
      purpose: "MARKETING",
      vars: { name: "Nguyễn Minh Anh", firstName: "Anh" },
      ctx,
      unsubscribe: {
        page: "https://ai-cv.example/huy-dang-ky?t=x",
        oneClick: "https://ai-cv.example/api/unsubscribe?t=x",
      },
    });
    expect(r.subject).toBe("[QC] Việc làm mới cho Anh");
    expect(r.html).toContain("Huỷ đăng ký");
    expect(r.html).toContain("https://ai-cv.example/huy-dang-ky?t=x");
    expect(r.html).toContain("Công ty ABC");
    expect(r.headers["List-Unsubscribe"]).toBe("<https://ai-cv.example/api/unsubscribe?t=x>");
    expect(r.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(r.text).toContain("Chào Nguyễn Minh Anh");
  });

  it("logo đầu thư là logo sharejob.vn, tệp có thật trong public, chữ thay thế là tên website", () => {
    const r = renderEmail({ subject: "a", bodyHtml: "b", purpose: "TRANSACTIONAL", vars: {}, ctx });
    const img = /<img src="https:\/\/ai-cv\.example(\/[^"]+)"[^>]*alt="([^"]*)"/.exec(r.html);
    expect(img?.[1]).toBe("/brand/sharejob-logo.png");
    expect(img?.[2]).toBe(ctx.site.name);
    expect(existsSync(path.join(process.cwd(), "public", img![1]))).toBe(true);
    expect(r.html).not.toContain("noti.vn");
  });

  it("không thêm lại tiền tố nếu tiêu đề đã có", () => {
    const r = renderEmail({
      subject: "[QC] Tin",
      bodyHtml: "x",
      purpose: "MARKETING",
      vars: {},
      ctx,
      unsubscribe: { page: "p", oneClick: "o" },
    });
    expect(r.subject).toBe("[QC] Tin");
  });

  it("tin marketing thiếu link huỷ bị từ chối", () => {
    expect(() => renderEmail({ subject: "a", bodyHtml: "b", purpose: "MARKETING", vars: {}, ctx })).toThrow(
      /huỷ đăng ký/,
    );
  });

  it("tin giao dịch không có link huỷ và không có tiền tố", () => {
    const r = renderEmail({ subject: "CV xong", bodyHtml: "<p>ok</p>", purpose: "TRANSACTIONAL", vars: {}, ctx });
    expect(r.subject).toBe("CV xong");
    expect(r.headers["List-Unsubscribe"]).toBeUndefined();
    expect(r.html).not.toContain("Huỷ đăng ký");
  });

  it("escape HTML trong biến ở thân email, không escape ở tiêu đề", () => {
    const r = renderEmail({
      subject: "Chào {{name}}",
      bodyHtml: "<p>{{name}}</p>",
      purpose: "TRANSACTIONAL",
      vars: { name: "<b>A&B</b>" },
      ctx,
    });
    expect(r.html).toContain("&lt;b&gt;A&amp;B&lt;/b&gt;");
    expect(r.subject).toBe("Chào <b>A&B</b>");
  });

  it("phát hiện lỗi cú pháp mẫu", () => {
    expect(validateTemplate("{{#if name}}x")).not.toBeNull();
    expect(validateTemplate("Chào {{name}}")).toBeNull();
  });

  it("htmlToText giữ link", () => {
    expect(htmlToText('<p>Xem <a href="https://x.vn">đây</a></p>')).toBe("Xem đây (https://x.vn)");
  });
});

describe("buildZnsData / firstNameOf", () => {
  it("map tham số Zalo theo biến, giá trị cố định và cắt theo maxLength", () => {
    const d = buildZnsData(
      { customer_name: "name", note: "=Cố định", job: "fieldLabel", empty: "" },
      { name: "Nguyễn Văn Bình", fieldLabel: "Digital Marketing" },
      [{ name: "job", maxLength: 7 }],
    );
    expect(d).toEqual({ customer_name: "Nguyễn Văn Bình", note: "Cố định", job: "Digital" });
  });
  it("lấy tên gọi là từ cuối", () => {
    expect(firstNameOf("Nguyễn Minh Anh")).toBe("Anh");
    expect(firstNameOf("")).toBe("");
  });
});

describe("khung giờ gửi (giờ VN)", () => {
  // 01:00 UTC = 08:00 VN; 14:00 UTC = 21:00 VN
  const at = (iso: string) => new Date(iso);
  it("tính phút trong ngày theo giờ VN", () => {
    expect(vnMinuteOfDay(at("2026-11-05T01:30:00Z"))).toBe(8 * 60 + 30);
    expect(vnMinuteOfDay(at("2026-11-05T17:10:00Z"))).toBe(10);
  });
  it("trong khung 08:00-21:00", () => {
    expect(isWithinWindow(at("2026-11-05T01:00:00Z"), "08:00", "21:00")).toBe(true);
    expect(isWithinWindow(at("2026-11-05T13:59:00Z"), "08:00", "21:00")).toBe(true);
    expect(isWithinWindow(at("2026-11-05T14:00:00Z"), "08:00", "21:00")).toBe(false);
    expect(isWithinWindow(at("2026-11-05T00:59:00Z"), "08:00", "21:00")).toBe(false);
  });
  it("ngoài khung thì chờ tới 08:00 kế tiếp", () => {
    expect(nextSendTime(at("2026-11-05T15:00:00Z"), "08:00", "21:00").toISOString()).toBe("2026-11-06T01:00:00.000Z");
    expect(nextSendTime(at("2026-11-05T00:30:00Z"), "08:00", "21:00").toISOString()).toBe("2026-11-05T01:00:00.000Z");
    const now = at("2026-11-05T05:00:00Z");
    expect(nextSendTime(now, "08:00", "21:00")).toBe(now);
  });
  it("khung qua đêm", () => {
    expect(isWithinWindow(at("2026-11-05T16:00:00Z"), "22:00", "06:00")).toBe(true); // 23:00 VN
    expect(isWithinWindow(at("2026-11-05T05:00:00Z"), "22:00", "06:00")).toBe(false); // 12:00 VN
  });
  it("đầu ngày VN và độ trễ theo tốc độ", () => {
    expect(startOfVnDay(at("2026-11-05T18:00:00Z")).toISOString()).toBe("2026-11-05T17:00:00.000Z");
    expect(throttleDelay(0, 60)).toBe(0);
    expect(throttleDelay(30, 60)).toBe(30_000);
    expect(throttleDelay(10, 0)).toBe(600_000);
  });
});

describe("token huỷ đăng ký", () => {
  it("tạo và xác minh được, không chứa email", () => {
    const t = createUnsubscribeToken("cuser123", "EMAIL");
    expect(t).not.toContain("@");
    expect(verifyUnsubscribeToken(t)).toEqual({ userId: "cuser123", channel: "EMAIL" });
  });
  it("từ chối token bị sửa", () => {
    const t = createUnsubscribeToken("cuser123", "EMAIL");
    const [p, s] = t.split(".");
    const forged = `${Buffer.from(JSON.stringify({ u: "cother", c: "EMAIL" })).toString("base64url")}.${s}`;
    expect(verifyUnsubscribeToken(forged)).toBeNull();
    expect(verifyUnsubscribeToken(`${p}.${s.slice(0, -1)}x`)).toBeNull();
    expect(verifyUnsubscribeToken("rác")).toBeNull();
    expect(verifyUnsubscribeToken(null)).toBeNull();
  });
  it("URL trang và one-click", () => {
    const u = unsubscribeUrls("https://x.vn/", "cuser", "ZNS");
    expect(u.page.startsWith("https://x.vn/huy-dang-ky?t=")).toBe(true);
    expect(u.oneClick.startsWith("https://x.vn/api/unsubscribe?t=")).toBe(true);
  });
});

describe("lọc người nhận", () => {
  const users: AudienceUser[] = [
    { id: "u1", marketingEmail: true, marketingZns: false, emailHash: "e1", phoneHash: "p1" },
    { id: "u2", marketingEmail: false, marketingZns: true, emailHash: "e2", phoneHash: null },
    { id: "u3", marketingEmail: true, marketingZns: true, emailHash: "e3", phoneHash: "p3" },
    { id: "u4", marketingEmail: true, marketingZns: true, emailHash: "e4", phoneHash: "p4" },
    { id: "u5", marketingEmail: true, marketingZns: true, emailHash: null, phoneHash: "p5" },
    { id: "u6", marketingEmail: true, marketingZns: true, emailHash: "e1", phoneHash: "p6" },
  ];
  const base = {
    suppressed: new Set(["e3"]),
    dayCounts: new Map([["u4", 1]]),
    weekCounts: new Map<string, number>(),
    maxPerDay: 1,
    maxPerWeek: 3,
  };

  it("marketing email: chỉ người đồng ý, trừ huỷ đăng ký, vượt tần suất, thiếu email, trùng địa chỉ", () => {
    const r = selectRecipients(users, { ...base, channel: "EMAIL", purpose: "MARKETING" });
    expect(r.matched).toBe(6);
    expect(r.consented).toBe(5);
    expect(r.suppressed).toBe(1);
    expect(r.overLimit).toBe(1);
    expect(r.noContact).toBe(1);
    expect(r.final.map((f) => f.userId)).toEqual(["u1"]); // u6 trùng email e1
  });

  it("marketing ZNS dùng đồng ý ZNS và SĐT", () => {
    const r = selectRecipients(users, { ...base, channel: "ZNS", purpose: "MARKETING" });
    expect(r.consented).toBe(5);
    expect(r.noContact).toBe(1); // u2 không có SĐT
    expect(r.final.map((f) => f.userId)).toEqual(["u3", "u5", "u6"]);
  });

  it("giao dịch bỏ qua đồng ý marketing, huỷ đăng ký và tần suất", () => {
    const r = selectRecipients(users, { ...base, channel: "EMAIL", purpose: "TRANSACTIONAL" });
    expect(r.consented).toBe(6);
    expect(r.final.map((f) => f.userId)).toEqual(["u1", "u2", "u3", "u4"]);
  });

  it("giới hạn tuần", () => {
    const r = selectRecipients(users, {
      ...base,
      channel: "EMAIL",
      purpose: "MARKETING",
      dayCounts: new Map(),
      weekCounts: new Map([["u1", 3]]),
    });
    expect(r.final.map((f) => f.userId)).toEqual(["u4", "u6"]);
  });

  it("lọc theo nhu cầu tìm việc: chỉ người đã bật Gợi ý theo nhu cầu tìm việc", () => {
    const withInterest = users.map((u) => ({ ...u, interestMarketing: u.id === "u4" || u.id === "u5" }));
    const r = selectRecipients(withInterest, {
      ...base,
      channel: "ZNS",
      purpose: "MARKETING",
      requireInterestConsent: true,
    });
    expect(r.matched).toBe(6);
    expect(r.consented).toBe(2);
    expect(r.final.map((f) => f.userId)).toEqual(["u5"]); // u4 vượt tần suất ngày
    // không bật điều kiện → như cũ
    expect(selectRecipients(withInterest, { ...base, channel: "ZNS", purpose: "MARKETING" }).consented).toBe(5);
  });
});
