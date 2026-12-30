import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALERT_EMAIL_MAX_JOBS,
  alertConsentText,
  alertDue,
  alertEmailBlock,
  alertEmailJobs,
  criteriaFromQuery,
  describeCriteria,
  isNewJob,
  jobAlertInputSchema,
  jobsSince,
  matchAlertJobs,
  sameCriteria,
  type ChannelJob,
  type JobAlertCriteria,
} from "@/lib/job-alert";
import { alertOffUrls, createAlertOffToken, verifyAlertOffToken } from "@/server/collaborator/job-alert-off";
import { isOptInTemplate, OPT_IN_TEMPLATE_KEYS } from "@/server/messaging/opt-in";
import { renderEmail } from "@/server/messaging/render";

const now = new Date("2026-12-30T02:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

const row = (o: Partial<ChannelJob>): ChannelJob => ({
  postingId: "p1",
  slug: "ky-su-phan-mem",
  title: "Kỹ sư phần mềm",
  company: "Công ty A",
  fieldSlug: "it",
  provinceSlugs: ["ha-noi"],
  salaryMin: 15,
  salaryMax: 25,
  commissionVnd: 10_000_000,
  deadline: null,
  availableAt: daysAgo(1),
  replacement: false,
  channel: "affiliate",
  ...o,
});
const all: JobAlertCriteria = {
  fields: [],
  provinces: [],
  minCommission: 0,
  minSalary: 0,
  headhunt: true,
  affiliate: true,
};
const input = {
  fields: [],
  provinces: [],
  minCommission: 0,
  minSalary: 0,
  headhunt: true,
  affiliate: true,
  email: false,
};

describe("theo dõi việc của cộng tác viên", () => {
  it("đầu vào: phải chọn ít nhất một kênh, mức phải nằm trong danh sách, tối đa 5 ngành", () => {
    expect(jobAlertInputSchema.safeParse(input).success).toBe(true);
    expect(jobAlertInputSchema.safeParse({ ...input, headhunt: false, affiliate: false }).success).toBe(false);
    expect(jobAlertInputSchema.safeParse({ ...input, minCommission: 7 }).success).toBe(false);
    expect(jobAlertInputSchema.safeParse({ ...input, minSalary: 20, minCommission: 10 }).success).toBe(true);
    expect(jobAlertInputSchema.safeParse({ ...input, fields: ["a", "b", "c", "d", "e", "f"] }).success).toBe(false);
    expect(jobAlertInputSchema.safeParse({ ...input, provinces: ["../etc"] }).success).toBe(false);
  });

  it("câu đồng ý nhận email: mã băm được ghim, đổi chữ là đổi nội dung đồng ý", () => {
    const text = alertConsentText("Công ty TNHH Ví Dụ");
    expect(text).toContain("tối đa một email mỗi ngày");
    // Câu đồng ý phải nêu đúng nơi nhận (email đăng nhập) và cách tắt không cần đăng nhập
    expect(text).toContain("địa chỉ email đăng nhập của tài khoản này");
    expect(text).toContain("liên kết tắt trong mỗi email");
    expect(text).toContain("tên việc và tên công ty");
    expect(text).toContain("tắt được bất cứ lúc nào");
    expect(createHash("sha256").update(text).digest("hex")).toBe(
      "57ea90ec54cff56756ac0653337ed080cd6672d0b92b3d2a2adce750c5001767",
    );
  });

  it("chỉ lấy kênh đã chọn, việc đã tới giờ mở và đạt tiêu chí", () => {
    const rows = [
      row({}),
      row({ postingId: "p2", channel: "headhunt" }),
      row({ postingId: "p3", channel: "headhunt", availableAt: new Date(now.getTime() + 3_600_000) }),
      row({ postingId: "p4", fieldSlug: "ke-toan" }),
    ];
    expect(matchAlertJobs(rows, all, now).map((j) => j.postingId)).toEqual(["p1", "p2", "p4"]);
    expect(matchAlertJobs(rows, { ...all, headhunt: false }, now).map((j) => j.postingId)).toEqual(["p1", "p4"]);
    expect(matchAlertJobs(rows, { ...all, fields: ["it"] }, now).map((j) => j.postingId)).toEqual(["p1", "p2"]);
  });

  it("một tin mở ở cả hai kênh chỉ hiện một dòng, lấy lúc mở sớm nhất", () => {
    const rows = [
      row({ channel: "headhunt", availableAt: daysAgo(1) }),
      row({ channel: "affiliate", availableAt: daysAgo(3) }),
    ];
    const [job, ...rest] = matchAlertJobs(rows, all, now);
    expect(rest).toEqual([]);
    expect(job?.channels.sort()).toEqual(["affiliate", "headhunt"]);
    expect(job?.availableAt).toEqual(daysAgo(3));
  });

  it("tin chưa tới giờ mở ở kênh Tuyển hộ nhưng đã mở ở kênh Chia sẻ link thì chỉ ghi kênh đã mở", () => {
    const rows = [
      row({ channel: "headhunt", availableAt: new Date(now.getTime() + 3_600_000) }),
      row({ channel: "affiliate", availableAt: daysAgo(2) }),
    ];
    expect(matchAlertJobs(rows, all, now)[0]?.channels).toEqual(["affiliate"]);
  });

  it("việc cần người thay thế đứng đầu, sau đó việc mở gần đây trước", () => {
    const rows = [
      row({ postingId: "old", availableAt: daysAgo(9) }),
      row({ postingId: "new", availableAt: daysAgo(1) }),
      row({ postingId: "urgent", availableAt: daysAgo(20), replacement: true }),
    ];
    expect(matchAlertJobs(rows, all, now).map((j) => j.postingId)).toEqual(["urgent", "new", "old"]);
  });

  it("email chỉ báo việc mở sau lần báo trước, và cách lần trước ít nhất 20 giờ", () => {
    const jobs = matchAlertJobs(
      [row({ postingId: "a", availableAt: daysAgo(3) }), row({ postingId: "b", availableAt: daysAgo(0.5) })],
      all,
      now,
    );
    expect(jobsSince(jobs, daysAgo(1)).map((j) => j.postingId)).toEqual(["b"]);
    expect(jobsSince(jobs, daysAgo(0.25))).toEqual([]);
    expect(alertDue(daysAgo(1), now)).toBe(true);
    expect(alertDue(new Date(now.getTime() - 19 * 3_600_000), now)).toBe(false);
    expect(isNewJob(jobs[0]!, now)).toBe(true);
    expect(isNewJob({ availableAt: daysAgo(8) }, now)).toBe(false);
  });

  it("dòng liệt kê trong email: một dòng, tối đa 5 việc, còn lại gộp", () => {
    const jobs = Array.from({ length: ALERT_EMAIL_MAX_JOBS + 2 }, (_, i) => ({
      title: `Việc ${i + 1}\n<b>`,
      company: "Công ty  A",
    }));
    const line = alertEmailJobs(jobs);
    expect(line).not.toMatch(/\n/);
    expect(line.startsWith("Việc 1 <b> (Công ty A); Việc 2")).toBe(true);
    expect(line.endsWith("và 2 việc khác")).toBe(true);
    expect(alertEmailJobs(jobs.slice(0, 1))).toBe("Việc 1 <b> (Công ty A)");
  });

  it("đổi tiêu chí thì mốc báo việc tính lại; thứ tự chọn không tính là đổi", () => {
    const a = { ...all, fields: ["it", "ke-toan"] };
    expect(sameCriteria(a, { ...all, fields: ["ke-toan", "it"] })).toBe(true);
    expect(sameCriteria(a, { ...a, minSalary: 20 })).toBe(false);
    expect(sameCriteria(a, { ...a, headhunt: false })).toBe(false);
  });

  it("điền sẵn từ bộ lọc: chỉ nhận giá trị hợp lệ", () => {
    expect(criteriaFromQuery({ nganh: "it", tinh: "ha-noi", "hoa-hong": "10", luong: "20" })).toEqual({
      fields: ["it"],
      provinces: ["ha-noi"],
      minCommission: 10,
      minSalary: 20,
    });
    expect(criteriaFromQuery({ nganh: "../x", "hoa-hong": "7", q: "kế toán" })).toBeNull();
  });

  it("địa chỉ bị chặn: lời từ chối sau lần đồng ý thì thắng, lý do không phải do người dùng luôn chặn", () => {
    const userReasons = ["web", "unsubscribe", "zalo"];
    const consentAt = daysAgo(5);
    expect(alertEmailBlock(null, consentAt, userReasons)).toBeNull();
    // Huỷ tin giới thiệu TRƯỚC khi tự bật báo việc: lần bật sau là đồng ý mới, riêng cho mục này
    expect(alertEmailBlock({ reason: "unsubscribe", createdAt: daysAgo(9) }, consentAt, userReasons)).toBeNull();
    // Huỷ SAU khi bật: ngừng gửi tới khi đồng ý lại
    expect(alertEmailBlock({ reason: "unsubscribe", createdAt: daysAgo(1) }, consentAt, userReasons)).toBe("optout");
    expect(alertEmailBlock({ reason: "web", createdAt: daysAgo(9) }, null, userReasons)).toBe("optout");
    // Thư dội, khiếu nại, quản trị viên chặn: không lần đồng ý nào mở lại được
    expect(alertEmailBlock({ reason: "bounce", createdAt: daysAgo(90) }, consentAt, userReasons)).toBe("blocked");
    expect(alertEmailBlock({ reason: "complaint", createdAt: daysAgo(90) }, null, userReasons)).toBe("blocked");
  });

  it("link tắt email: ký bằng khoá riêng, sửa một ký tự là hỏng, không mang email", () => {
    const userId = "cmabcdefghij0123456789xyz";
    const token = createAlertOffToken(userId);
    expect(verifyAlertOffToken(token)).toBe(userId);
    expect(token).not.toContain("@");
    const [payload, sig] = token.split(".");
    expect(verifyAlertOffToken(`${payload}.${sig!.slice(0, -1)}${sig!.endsWith("0") ? "1" : "0"}`)).toBeNull();
    const other = Buffer.from("cmzzzzzzzzzz0123456789xyz").toString("base64url");
    expect(verifyAlertOffToken(`${other}.${sig}`)).toBeNull();
    for (const bad of [null, undefined, "", "abc", "a.b.c", `${payload}.`, "x".repeat(300)])
      expect(verifyAlertOffToken(bad)).toBeNull();
    const urls = alertOffUrls("https://vi-du.test/", userId);
    expect(urls.page).toBe(`https://vi-du.test/tat-bao-viec?t=${encodeURIComponent(token)}`);
    expect(urls.oneClick).toBe(`https://vi-du.test/api/bao-viec/tat?t=${encodeURIComponent(token)}`);
  });

  it("mô tả tiêu chí bằng chữ", () => {
    const lines = describeCriteria(
      { ...all, fields: ["it"], minCommission: 10, headhunt: false },
      { fields: [{ slug: "it", name: "Công nghệ thông tin" }], provinces: [] },
    );
    expect(lines).toEqual([
      "Kênh: Chia sẻ link",
      "Ngành: Công nghệ thông tin",
      "Nơi làm việc: tất cả",
      "Hoa hồng từ 10 triệu",
    ]);
  });
});

describe("theo dõi việc: ranh giới dữ liệu", () => {
  const read = (file: string) => fs.readFileSync(path.resolve(__dirname, "../../src", file), "utf8");

  it("phần gửi email chỉ đọc nội dung tin công khai, không chạm ứng viên, CV hay liên hệ", () => {
    const src = read("server/collaborator/job-alert.ts");
    expect(src).not.toMatch(
      /applications|jobApplication|referrals?:|pitch|candidateInvite|candidateProfile|getContact|@\/server\/(?:profile|jobapply|ai)/,
    );
    // Trường mã hoá duy nhất được đọc là email ĐĂNG NHẬP (địa chỉ nêu trong câu đồng ý)
    expect([...new Set(src.match(/\b\w+Enc\b/g))]).toEqual(["emailEnc"]);
    expect(src).toMatch(/collaborator: \{ status: "ACTIVE", user: \{ status: "ACTIVE" \} \}/);
  });

  it("email báo việc không đi theo đường tin giao dịch: có công tắc riêng, khung giờ, danh sách chặn và link tắt", () => {
    const src = read("server/collaborator/job-alert.ts");
    const send = src.slice(src.indexOf("export async function sendJobAlerts"));
    expect(src).not.toMatch(/sendTransactional/);
    expect(send).toMatch(/!gate\.open \|\| !gate\.email/);
    expect(send).toMatch(/isWithinWindow\(now, messaging\.windowStart, messaging\.windowEnd\)/);
    expect(send).toMatch(/consentHash: gate\.consent\.hash/);
    expect(send).toMatch(
      /alertEmailBlock\(await emailSuppression\(user\.emailHash\), row\.consentAt, USER_OPT_OUT_REASONS\)/,
    );
    expect(send).toMatch(/off: alertOffUrls\(origin, row\.collaboratorId\)/);
    // Dời mốc trước rồi mới gửi, kèm điều kiện email còn bật
    expect(send.indexOf("updateMany")).toBeLessThan(send.indexOf("sendOptInEmail({"));
    const sender = read("server/messaging/send.ts");
    const optIn = sender.slice(sender.indexOf("export async function sendOptInEmail"));
    expect(optIn).toMatch(/purpose: "MARKETING"/);
  });

  it("chân thư của email tự chọn: luôn có nhãn, thông tin người gửi đứng trước phần từ chối, có đường từ chối tất cả", () => {
    const mail = renderEmail({
      subject: "Có 2 việc mới",
      bodyHtml: "<p>{{jobs}}</p>",
      purpose: "MARKETING",
      vars: { jobs: "Việc A (Công ty A)" },
      // Quản trị viên để trống ô nhãn: email tự chọn vẫn phải mang nhãn
      ctx: {
        site: { name: "sharejob.vn", url: "https://vi-du.test" },
        company: {
          name: "Công ty TNHH Ví Dụ",
          address: "1 Đường Thử",
          email: "lienhe@vi-du.test",
          phone: "0900 000 000",
        },
        marketingPrefix: "  ",
      },
      unsubscribe: { page: "https://vi-du.test/tat-bao-viec?t=x", oneClick: "https://vi-du.test/api/bao-viec/tat?t=x" },
      manageUrl: "https://vi-du.test/app/cong-tac-vien/theo-doi",
      optIn: {
        reason: "LY-DO-NHAN",
        offLabel: "Tắt email báo việc",
        manageLabel: "Sửa tiêu chí theo dõi",
        allOffUrl: "https://vi-du.test/huy-dang-ky?t=y",
      },
    });
    expect(mail.subject).toBe("[QC] Có 2 việc mới");
    expect(mail.headers["List-Unsubscribe"]).toBe("<https://vi-du.test/api/bao-viec/tat?t=x>");
    expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const at = (needle: string) => mail.html.indexOf(needle);
    for (const part of ["Công ty TNHH Ví Dụ", "1 Đường Thử", "0900 000 000", "lienhe@vi-du.test"])
      expect(at(part)).toBeGreaterThan(-1);
    expect(at("0900 000 000")).toBeLessThan(at("LY-DO-NHAN"));
    expect(at("LY-DO-NHAN")).toBeLessThan(at("Tắt email báo việc"));
    expect(mail.html).toContain("https://vi-du.test/tat-bao-viec?t=x");
    expect(mail.html).toContain("https://vi-du.test/huy-dang-ky?t=y");
    expect(mail.html).toContain("Từ chối mọi email giới thiệu");
    expect(mail.html).not.toContain("email giao dịch");
  });

  it("mẫu email tự chọn không dùng cho chiến dịch, không tính vào hạn mức chiến dịch, không là tin giao dịch", () => {
    expect(isOptInTemplate("collaborator_job_alert")).toBe(true);
    expect(isOptInTemplate("job_approved")).toBe(false);
    expect(isOptInTemplate(null)).toBe(false);
    expect(read("server/messaging/actions.ts")).toMatch(/isOptInTemplate\(t\.key\)/);
    expect(read("server/messaging/campaign.ts")).toMatch(/notIn: \[\.\.\.OPT_IN_TEMPLATE_KEYS\]/);
    expect(read("server/messaging/transactional.ts")).not.toMatch(/collaborator_job_alert/);
    const seed = fs.readFileSync(path.resolve(__dirname, "../../prisma/seed/messages.ts"), "utf8");
    expect(seed).toMatch(/OPT_IN_KEYS\.includes\(t\.key\) \? "MARKETING" : "TRANSACTIONAL"/);
    for (const key of OPT_IN_TEMPLATE_KEYS) expect(seed).toContain(`const OPT_IN_KEYS = ["${key}"]`);
  });

  it("huỷ nhận email sau khi bật báo việc: lời từ chối lặp lại vẫn được tính, lượt gửi kế tiếp tắt hẳn mục email", () => {
    // Bấm lại link huỷ khi cờ tin giới thiệu đã tắt: mốc của dòng chặn phải được làm mới
    const consent = read("server/messaging/consent.ts");
    const repeat = consent.slice(consent.indexOf("if (next.email === false && !user.marketingEmail)"));
    expect(repeat).toMatch(/data: \{ createdAt: new Date\(\) \}/);
    expect(repeat).toMatch(/reason: \{ in: \[\.\.\.USER_OPT_OUT_REASONS\] \}/);
    const src = read("server/collaborator/job-alert.ts");
    const send = src.slice(src.indexOf("export async function sendJobAlerts"));
    expect(send).toMatch(
      /if \(block === "optout"\) \{[\s\S]{0,400}stopAlertEmail\(tx, row\.collaboratorId, "system"\)/,
    );
    // Kiểm tra danh sách chặn trước khi so việc và trước khi giữ chỗ
    expect(send.indexOf("alertEmailBlock(")).toBeLessThan(send.indexOf("matchAlertJobs("));
  });

  it("trang tắt email không cần đăng nhập và không gắn đo lường", () => {
    expect(read("app/(public)/tat-bao-viec/page.tsx")).not.toMatch(/requireUser|requireRole|getAuthState/);
    expect(read("server/tracking/events.ts")).toMatch(/\/tat-bao-viec/);
    const route = read("app/api/bao-viec/tat/route.ts");
    expect(route).toMatch(/export async function POST/);
    expect(route).toMatch(/verifyAlertOffToken/);
  });

  it("tắt email và xoá tiêu chí không qua cổng tính năng (rút đồng ý luôn làm được)", () => {
    const src = read("server/collaborator/job-alert-actions.ts");
    const stop = src.slice(src.indexOf("export async function stopJobAlertEmailAction"));
    expect(stop).not.toMatch(/loadJobAlertGate|needsReconsent/);
    expect(stop).toMatch(/stopAlertEmail\(/);
    expect(stop).toMatch(/dropJobAlert\(/);
    const core = read("server/collaborator/job-alert-core.ts");
    expect(core).not.toMatch(/loadJobAlertGate|needsReconsent/);
    expect(core).toMatch(/granted: false/);
    // Bản rút đồng ý nối với câu đã đồng ý bằng mã băm
    expect(core).toMatch(/contentHash/);
  });
});
