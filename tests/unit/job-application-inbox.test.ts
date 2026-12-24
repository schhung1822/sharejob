import { describe, expect, it } from "vitest";
import { SYSTEM_TEMPLATES } from "../../prisma/seed/messages";
import {
  APPLICATION_STATUSES,
  EMPLOYER_HANDLING_NOTES,
  EMPLOYER_STATUSES,
  STATUS_NOTE_LINK_MESSAGE,
  STATUS_NOTE_MAX,
  STATUS_NOTICE_TEXT,
  STATUS_NOTIFY_STATUSES,
  applicationViewerRole,
  canChangeStatus,
  canViewApplicationFile,
  checkStatusNote,
  parseInboxFilter,
  updateStatusInputSchema,
  type ApplicationViewContext,
} from "@/lib/job-application";
import { ID_NUMBER_MESSAGE } from "@/lib/sensitive-id";
import { TEMPLATE_VARIABLES, renderEmail, validateTemplate, type RenderContext } from "@/server/messaging/render";
import { applicationNoticeMessage } from "@/server/jobapply/notify";
import { settingSchemas } from "@/server/settings";

const ctx = (patch: Partial<ApplicationViewContext> = {}): ApplicationViewContext => ({
  posterId: "employer",
  posterActive: true,
  employerVerified: true,
  viewEnabled: true,
  applicantActive: true,
  ...patch,
});
const app = (patch: Record<string, string> = {}) => ({ applicantId: "candidate", status: "SUBMITTED", ...patch });

describe("applicationViewerRole - ai xem được bản CV đã gửi", () => {
  it("ứng viên đã nộp: luôn xem lại được hồ sơ của mình, không phụ thuộc xác minh hay công tắc", () => {
    expect(applicationViewerRole("candidate", app(), ctx({ employerVerified: false, viewEnabled: false }))).toBe(
      "applicant",
    );
    expect(applicationViewerRole("candidate", app())).toBe("applicant");
  });

  it("chủ tin xem được khi doanh nghiệp đã xác minh, tài khoản hoạt động và công tắc xem hồ sơ bật", () => {
    expect(applicationViewerRole("employer", app(), ctx())).toBe("employer");
    for (const status of APPLICATION_STATUSES.filter((s) => s !== "WITHDRAWN"))
      expect(applicationViewerRole("employer", app({ status }), ctx())).toBe("employer");
  });

  it("thiếu một trong các điều kiện thì chủ tin không xem được", () => {
    expect(applicationViewerRole("employer", app(), ctx({ employerVerified: false }))).toBeNull();
    expect(applicationViewerRole("employer", app(), ctx({ viewEnabled: false }))).toBeNull();
    expect(applicationViewerRole("employer", app(), ctx({ posterActive: false }))).toBeNull();
    // Ứng viên đã xoá tài khoản (chờ job xoá cứng): doanh nghiệp không xem được nữa, ứng viên thì vẫn là chủ hồ sơ
    expect(applicationViewerRole("employer", app(), ctx({ applicantActive: false }))).toBeNull();
    expect(applicationViewerRole("candidate", app(), ctx({ applicantActive: false }))).toBe("applicant");
    // Không có ngữ cảnh doanh nghiệp (như chỗ gọi cũ) thì chỉ ứng viên
    expect(applicationViewerRole("employer", app())).toBeNull();
  });

  it("hồ sơ đã rút: doanh nghiệp không xem được nữa", () => {
    expect(applicationViewerRole("employer", app({ status: "WITHDRAWN" }), ctx())).toBeNull();
  });

  it("người khác, kể cả người có mã giống nhưng không phải chủ tin, không xem được", () => {
    for (const viewer of ["stranger", "", "Employer", "admin"])
      expect(applicationViewerRole(viewer, app(), ctx())).toBeNull();
  });

  it("canViewApplicationFile giữ cách gọi cũ (chỉ ứng viên) và hiểu thêm ngữ cảnh doanh nghiệp", () => {
    expect(canViewApplicationFile("candidate", { applicantId: "candidate" })).toBe(true);
    expect(canViewApplicationFile("employer", { applicantId: "candidate" })).toBe(false);
    expect(canViewApplicationFile("employer", { applicantId: "candidate" }, ctx())).toBe(true);
    expect(canViewApplicationFile("employer", { applicantId: "candidate", status: "WITHDRAWN" }, ctx())).toBe(false);
  });
});

describe("checkStatusNote - ghi chú doanh nghiệp gửi ứng viên", () => {
  it("ghi chú bình thường: hợp lệ (thời gian, địa điểm, số điện thoại liên hệ)", () => {
    expect(checkStatusNote("")).toBeNull();
    expect(checkStatusNote("Hẹn phỏng vấn 9h sáng thứ Hai tại tầng 5, 12 Duy Tân, Cầu Giấy.")).toBeNull();
    expect(checkStatusNote("Bạn gọi chị Lan 0912 345 678 để xác nhận lịch.")).toBeNull();
    expect(checkStatusNote("Cảm ơn bạn, hồ sơ chưa phù hợp với yêu cầu 3 năm kinh nghiệm của vị trí này.")).toBeNull();
  });

  it("không số CCCD/CMND/hộ chiếu", () => {
    expect(checkStatusNote("CCCD của bạn 012345678901 đã nhận")).toBe(ID_NUMBER_MESSAGE);
    expect(checkStatusNote("Gửi số hộ chiếu: B1234567")).toBe(ID_NUMBER_MESSAGE);
  });

  it.each([
    "Xem chi tiết tại https://congty.vn/phong-van",
    "Vào www.congty.vn để điền form",
    "Nhắn zalo.me/0912345678 giúp mình",
    "Liên hệ qua t.me/tuyendung",
    "Điền form ở congty.com rồi báo lại",
  ])("không đường dẫn: %s", (text) => {
    expect(checkStatusNote(text)).toBe(STATUS_NOTE_LINK_MESSAGE);
  });

  it.each([
    ["Bạn cần đặt cọc 500.000đ để giữ chỗ phỏng vấn", "thu tiền ứng viên"],
    ["Bạn nộp phí hồ sơ 200k trước ngày thứ Sáu", "thu tiền ứng viên"],
    ["Vị trí này chỉ tuyển nam", "giới tính"],
    ["Rất tiếc, tuổi từ 35 trở lên không phù hợp", "độ tuổi"],
    ["Chúng tôi ưu tiên người độc thân", "hôn nhân, thai sản"],
  ])("không thu tiền hay phân biệt đối xử: %s", (text, label) => {
    const message = checkStatusNote(text);
    expect(message).toContain("không được phép");
    expect(message).toContain(label);
  });

  it("không báo nhầm số điện thoại hay email liên hệ là vi phạm", () => {
    expect(checkStatusNote("Email hr@congty.vn hoặc gọi 0987654321")).toBeNull();
    expect(checkStatusNote("Gửi thêm tài liệu về tuyen.dung@mail.congty.com.vn nhé")).toBeNull();
  });

  it("email không che được đường dẫn thật đi kèm", () => {
    expect(checkStatusNote("Email hr@congty.vn hoặc vào congty.vn/form")).toBe(STATUS_NOTE_LINK_MESSAGE);
    expect(checkStatusNote("Liên hệ hr@congty.vn, xem www.congty.vn")).toBe(STATUS_NOTE_LINK_MESSAGE);
    expect(checkStatusNote("Điền form ở shop.congty.vn giúp mình")).toBe(STATUS_NOTE_LINK_MESSAGE);
  });
});

describe("updateStatusInputSchema - đổi trạng thái hồ sơ", () => {
  const valid = { id: "cmapp0000000000000000001", status: "INTERVIEW", note: "Hẹn 9h thứ Hai." };

  it("nhận dữ liệu hợp lệ, ghi chú để trống thì là chuỗi rỗng", () => {
    // Lịch phỏng vấn để trống nếu không gửi
    expect(updateStatusInputSchema.parse(valid)).toEqual({
      ...valid,
      interviewAt: "",
      interviewPlace: "",
      interviewRound: null,
      rejectReason: "",
      offerSalary: "",
      offerStartDate: "",
    });
    expect(updateStatusInputSchema.parse({ id: valid.id, status: "VIEWED" }).note).toBe("");
  });

  it("chỉ nhận các trạng thái doanh nghiệp được đặt - không đặt được 'Đã nộp' hay 'Đã rút' thay ứng viên", () => {
    expect([...EMPLOYER_STATUSES]).toEqual(["VIEWED", "SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED", "REJECTED"]);
    for (const status of EMPLOYER_STATUSES)
      expect(updateStatusInputSchema.safeParse({ ...valid, status }).success).toBe(true);
    for (const status of ["SUBMITTED", "WITHDRAWN", "", "hired", "DELETED"])
      expect(updateStatusInputSchema.safeParse({ ...valid, status }).success).toBe(false);
  });

  it("mã hồ sơ phải đúng dạng", () => {
    for (const id of ["", "abc", "../x", "a b c d e f g h i j", "x".repeat(41)])
      expect(updateStatusInputSchema.safeParse({ ...valid, id }).success).toBe(false);
  });

  it(`ghi chú tối đa ${STATUS_NOTE_MAX} ký tự và qua bộ lọc nội dung`, () => {
    expect(updateStatusInputSchema.safeParse({ ...valid, note: "a".repeat(STATUS_NOTE_MAX) }).success).toBe(true);
    expect(updateStatusInputSchema.safeParse({ ...valid, note: "a".repeat(STATUS_NOTE_MAX + 1) }).success).toBe(false);
    const bad = updateStatusInputSchema.safeParse({ ...valid, note: "Xem https://x.vn" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]?.path).toEqual(["note"]);
  });
});

describe("trạng thái hồ sơ phía doanh nghiệp", () => {
  it("hồ sơ đã rút thì không đổi được trạng thái", () => {
    expect(canChangeStatus("WITHDRAWN")).toBe(false);
    for (const s of APPLICATION_STATUSES.filter((x) => x !== "WITHDRAWN")) expect(canChangeStatus(s)).toBe(true);
  });

  it("bộ lọc hộp thư chỉ nhận đúng khoá trạng thái", () => {
    expect(parseInboxFilter("INTERVIEW")).toBe("INTERVIEW");
    expect(parseInboxFilter("WITHDRAWN")).toBe("WITHDRAWN");
    for (const v of [undefined, "", "tat-ca", "interview", "x; drop"]) expect(parseInboxFilter(v)).toBeNull();
  });

  it("email báo ứng viên chỉ cho các bước có ý nghĩa, mỗi bước có câu mô tả riêng; 'đã xem' không báo", () => {
    expect([...STATUS_NOTIFY_STATUSES]).toEqual(["SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED", "REJECTED"]);
    for (const s of STATUS_NOTIFY_STATUSES) expect(STATUS_NOTICE_TEXT[s]).toBeTruthy();
    expect(STATUS_NOTICE_TEXT.VIEWED).toBeUndefined();
    expect(new Set(Object.values(STATUS_NOTICE_TEXT)).size).toBe(STATUS_NOTIFY_STATUSES.length);
  });

  it("lời nhắc xử lý hồ sơ nêu đủ: chỉ dùng cho đúng tin, không tải hàng loạt, xoá khi rút, nhãn AI", () => {
    const text = EMPLOYER_HANDLING_NOTES.join(" ");
    expect(text).toContain("đúng tin này");
    expect(text).toContain("Không tải hàng loạt");
    expect(text).toContain("ứng viên rút hồ sơ");
    expect(text).toContain("do AI hỗ trợ");
  });
});

describe("cài đặt hộp thư hồ sơ", () => {
  it("mặc định: cho xem hồ sơ (công tắc khẩn cấp BẬT), 200 bản mỗi ngày, bật cả hai loại email", () => {
    const jobs = settingSchemas.jobs.parse({});
    expect(jobs.applicationViewEnabled).toBe(true);
    expect(jobs.applicationViewMaxPerDay).toBe(200);
    expect(jobs.applicationNotifyCandidate).toBe(true);
    expect(jobs.applicationNotifyEmployer).toBe(true);
  });

  it("hạn mức xem/tải từ 10 đến 5000 mỗi ngày", () => {
    expect(settingSchemas.jobs.safeParse({ applicationViewMaxPerDay: 9 }).success).toBe(false);
    expect(settingSchemas.jobs.safeParse({ applicationViewMaxPerDay: 5001 }).success).toBe(false);
    expect(settingSchemas.jobs.safeParse({ applicationViewMaxPerDay: 10 }).success).toBe(true);
    expect(settingSchemas.jobs.safeParse({ applicationViewMaxPerDay: 5000 }).success).toBe(true);
  });
});

describe("email giao dịch quanh hồ sơ ứng tuyển", () => {
  const BASE = "https://sharejob.example";
  const siteCtx: RenderContext = {
    site: { name: "sharejob.vn", url: BASE },
    company: { name: "Công ty", address: "Hà Nội", email: "hotro@sharejob.example" },
    marketingPrefix: "",
  };
  const template = (key: string) => SYSTEM_TEMPLATES.find((t) => t.key === key)!;
  const render = (key: string, vars: Record<string, string>) =>
    renderEmail({
      subject: template(key).subject,
      bodyHtml: template(key).bodyHtml,
      purpose: "TRANSACTIONAL",
      vars: { firstName: "Lan", siteName: "sharejob.vn", ...vars },
      ctx: siteCtx,
    });

  it("có hồ sơ mới: link tới hộp thư của đúng tin, không kèm thông tin ứng viên", () => {
    const m = applicationNoticeMessage(BASE, { kind: "received", postingId: "cmpost1", title: "Kế toán\n tổng hợp" })!;
    expect(m).toEqual({
      key: "application_received",
      vars: {
        jobTitle: "Kế toán tổng hợp",
        link: "https://sharejob.example/tiep-tuc?den=%2Fapp%2Ftin-tuyen-dung%2Fcmpost1%2Fho-so",
      },
    });
    const out = render(m.key, m.vars);
    expect(out.subject).toBe('Có hồ sơ mới cho tin "Kế toán tổng hợp"');
    // Trình dựng email escape "=" trong href thành &#x3D; (trình duyệt và ứng dụng thư giải mã lại khi mở)
    expect(out.html.replaceAll("&#x3D;", "=")).toContain(
      "https://sharejob.example/tiep-tuc?den=%2Fapp%2Ftin-tuyen-dung%2Fcmpost1%2Fho-so",
    );
  });

  it("đổi trạng thái: nêu tên vị trí, công ty, trạng thái; link tới trang Việc đã ứng tuyển; KHÔNG có ghi chú của doanh nghiệp", () => {
    const m = applicationNoticeMessage(BASE, {
      kind: "status",
      title: "Kế toán tổng hợp",
      company: "Công ty  Ví Dụ",
      status: "INTERVIEW",
    })!;
    expect(m.key).toBe("application_status");
    expect(m.vars).toEqual({
      jobTitle: "Kế toán tổng hợp",
      company: "Công ty Ví Dụ",
      statusText: "được mời phỏng vấn",
      link: "https://sharejob.example/tiep-tuc?den=%2Fapp%2Fung-tuyen",
    });
    expect(Object.keys(m.vars)).not.toContain("note");
    const out = render(m.key, m.vars);
    expect(out.subject).toBe("Hồ sơ của bạn tại Công ty Ví Dụ: được mời phỏng vấn");
    expect(out.html).toContain("Kế toán tổng hợp");
  });

  it("mời phỏng vấn có giờ hẹn: câu báo nêu giờ Việt Nam, vẫn không có địa điểm hay ghi chú", () => {
    const m = applicationNoticeMessage(BASE, {
      kind: "status",
      title: "Kế toán tổng hợp",
      company: "Công ty Ví Dụ",
      status: "INTERVIEW",
      interviewAt: new Date("2026-12-20T02:00:00.000Z"),
    })!;
    expect(m.vars.statusText).toBe("được mời phỏng vấn vào 09:00 · 20/12/2026");
    expect(Object.keys(m.vars).sort()).toEqual(["company", "jobTitle", "link", "statusText"]);
  });

  it("có giờ hẹn nhưng trạng thái khác phỏng vấn thì không ghép giờ vào câu báo", () => {
    const m = applicationNoticeMessage(BASE, {
      kind: "status",
      title: "x",
      company: "y",
      status: "OFFERED",
      interviewAt: new Date("2026-12-20T02:00:00.000Z"),
    })!;
    expect(m.vars.statusText).toBe("đã nhận đề nghị làm việc");
  });

  it("nhắc phỏng vấn: nêu vị trí, công ty, giờ hẹn; link tới Việc đã ứng tuyển; KHÔNG có địa điểm", () => {
    const m = applicationNoticeMessage(BASE, {
      kind: "interview",
      title: "Kế toán tổng hợp",
      company: "Công ty  Ví Dụ",
      interviewAt: new Date("2026-12-20T02:00:00.000Z"),
    })!;
    expect(m.key).toBe("interview_reminder");
    expect(m.vars).toEqual({
      jobTitle: "Kế toán tổng hợp",
      company: "Công ty Ví Dụ",
      interviewAt: "09:00 · 20/12/2026",
      link: "https://sharejob.example/tiep-tuc?den=%2Fapp%2Fung-tuyen",
    });
    const out = render(m.key, m.vars);
    expect(out.subject).toContain("Kế toán tổng hợp");
    expect(out.html).toContain("09:00 · 20/12/2026");
    expect(out.html).not.toMatch(/\{\{/);
  });

  it("trạng thái không có câu báo (đã xem, đã nộp, đã rút): không có email", () => {
    for (const status of ["VIEWED", "SUBMITTED", "WITHDRAWN"] as const)
      expect(applicationNoticeMessage(BASE, { kind: "status", title: "x", company: "y", status })).toBeNull();
  });

  it("ứng viên rút hồ sơ: nhắc doanh nghiệp xoá bản đã tải theo Điều khoản 4b.7", () => {
    const m = applicationNoticeMessage(BASE, { kind: "withdrawn", postingId: "cmpost1", title: "Kế toán" })!;
    expect(m.key).toBe("application_withdrawn");
    const out = render(m.key, m.vars);
    expect(out.html).toContain("xoá bản đó");
    expect(out.html).toContain("4b.7");
    expect(out.html).not.toMatch(/Nguyễn|@gmail/);
  });

  it("mẫu hợp lệ, chỉ dùng biến đã khai báo (admin sửa được ở Mẫu tin), không còn {{ }} thừa sau khi dựng", () => {
    const known = new Set(TEMPLATE_VARIABLES.map((v) => v.key));
    for (const key of ["application_received", "application_status", "application_withdrawn"]) {
      const t = template(key);
      expect(t, key).toBeTruthy();
      expect(validateTemplate(t.subject + t.bodyHtml)).toBeNull();
      for (const [, name] of (t.subject + t.bodyHtml).matchAll(/{{\s*([a-zA-Z]+)\s*}}/g))
        expect(known.has(name!), `${key}: ${name}`).toBe(true);
    }
    const m = applicationNoticeMessage(BASE, { kind: "status", title: "A", company: "B", status: "HIRED" })!;
    const out = render(m.key, m.vars);
    expect(out.html + out.subject).not.toContain("{{");
  });
});
