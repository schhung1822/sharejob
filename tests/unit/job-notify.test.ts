import { describe, expect, it } from "vitest";
import { SYSTEM_TEMPLATES } from "../../prisma/seed/messages";
import { postingNoticeMessage } from "@/server/jobposting/notify";
import { TEMPLATE_VARIABLES, renderEmail, validateTemplate, type RenderContext } from "@/server/messaging/render";

const ctx: RenderContext = {
  site: { name: "sharejob.vn", url: "https://sharejob.example" },
  company: { name: "Công ty", address: "Hà Nội", email: "hotro@sharejob.example" },
  marketingPrefix: "",
};
const BASE = "https://sharejob.example";
const template = (key: string) => SYSTEM_TEMPLATES.find((t) => t.key === key)!;
const render = (key: string, vars: Record<string, string>) =>
  renderEmail({
    subject: template(key).subject,
    bodyHtml: template(key).bodyHtml,
    purpose: "TRANSACTIONAL",
    vars: { firstName: "Lan", ...vars },
    ctx,
  });

describe("email báo người đăng tin tuyển dụng", () => {
  it("duyệt: link tới trang tin công khai, kèm hạn hiển thị theo ngày Việt Nam", () => {
    const { key, vars } = postingNoticeMessage(BASE, {
      kind: "approved",
      slug: "ke-toan-abc123",
      title: "Kế toán\ntổng hợp  ",
      deadline: new Date("2027-01-11T20:00:00Z"), // 03:00 ngày 12/01/2027 giờ Việt Nam
    });
    expect(key).toBe("job_approved");
    expect(vars).toEqual({
      jobTitle: "Kế toán tổng hợp",
      link: "https://sharejob.example/viec-lam/ke-toan-abc123",
      deadline: "12/01/2027",
    });
  });

  it("từ chối: link tới trang sửa tin, kèm lý do", () => {
    const { key, vars } = postingNoticeMessage(BASE, {
      kind: "rejected",
      id: "cm123",
      title: "Nhân viên kinh doanh",
      reason: "Tin chưa ghi\nrõ mức lương.",
      takenDown: false,
    });
    expect(key).toBe("job_rejected");
    expect(vars).toEqual({
      jobTitle: "Nhân viên kinh doanh",
      link: "https://sharejob.example/app/tin-tuyen-dung/cm123",
      reason: "Tin chưa ghi rõ mức lương.",
      statusText: "chưa được duyệt",
    });
  });

  it("gỡ tin đang hiển thị dùng cùng mẫu với lời báo riêng", () => {
    const { key, vars } = postingNoticeMessage(BASE, {
      kind: "rejected",
      id: "cm123",
      title: "Tin",
      reason: "Công ty yêu cầu gỡ.",
      takenDown: true,
    });
    expect(key).toBe("job_rejected");
    expect(vars.statusText).toBe("đã được gỡ khỏi trang việc làm");
  });

  it("biến chỉ gồm tên vị trí, link, hạn, lý do - không có email hay tên người nhận", () => {
    const { vars } = postingNoticeMessage(BASE, {
      kind: "rejected",
      id: "x",
      title: "t",
      reason: "lý do chính",
      takenDown: false,
    });
    expect(Object.keys(vars).sort()).toEqual(["jobTitle", "link", "reason", "statusText"]);
  });

  it("hai mẫu hợp lệ, chỉ dùng biến đã khai báo ở Admin › Mẫu tin", () => {
    const known = new Set(TEMPLATE_VARIABLES.map((v) => v.key));
    for (const key of ["job_approved", "job_rejected", "job_expiring"]) {
      const t = template(key);
      expect(t, key).toBeDefined();
      expect(validateTemplate(t.subject)).toBeNull();
      expect(validateTemplate(t.bodyHtml)).toBeNull();
      const used = [...`${t.subject} ${t.bodyHtml}`.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]);
      for (const name of used)
        expect(known.has(name) || ["siteName", "link"].includes(name), `${key}: {{${name}}}`).toBe(true);
    }
  });

  it("sắp hết hạn: link về danh sách tin qua đường quay lại sau đăng nhập, kèm hạn hiển thị theo ngày Việt Nam", () => {
    const { key, vars } = postingNoticeMessage(BASE, {
      kind: "expiring",
      title: "Kế toán\ntổng hợp",
      deadline: new Date("2026-12-20T20:00:00Z"), // 03:00 ngày 21/12/2026 giờ Việt Nam
    });
    expect(key).toBe("job_expiring");
    expect(Object.keys(vars).sort()).toEqual(["deadline", "jobTitle", "link"]);
    expect(vars.jobTitle).toBe("Kế toán tổng hợp");
    expect(vars.deadline).toBe("21/12/2026");
    expect(vars.link.startsWith(`${BASE}/`)).toBe(true);
    expect(decodeURIComponent(vars.link)).toContain("/app/tin-tuyen-dung");
  });

  it("mẫu sắp hết hạn hiển thị đủ nội dung và không còn biến chưa thay", () => {
    const { vars } = postingNoticeMessage(BASE, {
      kind: "expiring",
      title: "Kế toán",
      deadline: new Date("2026-12-20T05:00:00Z"),
    });
    const mail = render("job_expiring", vars);
    expect(mail.subject).toBe('Tin "Kế toán" sắp hết hạn hiển thị');
    expect(mail.html).toContain("20/12/2026");
    expect(mail.html).toContain("Gia hạn");
    expect(mail.html).not.toContain("{{");
  });

  it("mẫu duyệt hiển thị đủ nội dung và không còn biến chưa thay", () => {
    const { vars } = postingNoticeMessage(BASE, {
      kind: "approved",
      slug: "ke-toan-abc",
      title: "Kế toán",
      deadline: new Date("2027-01-11T05:00:00Z"),
    });
    const mail = render("job_approved", vars);
    expect(mail.subject).toBe('Tin "Kế toán" đã được duyệt');
    expect(mail.html).toContain("Chào Lan");
    expect(mail.html).toContain("11/01/2027");
    expect(mail.html).toContain('href="https://sharejob.example/viec-lam/ke-toan-abc"');
    expect(mail.html).not.toContain("{{");
    expect(mail.text).toContain("11/01/2027");
  });

  it("mẫu từ chối nêu lý do, và HTML trong tên vị trí / lý do không chèn được vào thư", () => {
    const { vars } = postingNoticeMessage(BASE, {
      kind: "rejected",
      id: "cm1",
      title: 'Sales <img src=x onerror="alert(1)">',
      reason: "Thiếu mức lương <script>alert(1)</script>",
      takenDown: true,
    });
    const mail = render("job_rejected", vars);
    expect(mail.subject).toContain("đã được gỡ khỏi trang việc làm");
    expect(mail.html).toContain("Lý do:");
    expect(mail.html).toContain("Thiếu mức lương");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<img src=x");
    expect(mail.html).not.toContain("{{");
  });
});
