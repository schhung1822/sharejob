import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { applicationViewerRole, type ApplicationViewContext } from "@/lib/job-application";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import {
  agreedByLabel,
  buildServiceConsent,
  onBehalfSchema,
  readSchedule,
  serviceRequestSchema,
  suggestPlan,
} from "@/lib/recruiting";
import { hashContent } from "@/server/legal";
import { settingSchemas } from "@/server/settings";

const plan = buildFeeSchedule(settingSchemas.partner.parse({})).find((p) => p.id === "pro")!;

describe("quyền xem CV của tin sharejob.vn nhận thay", () => {
  const ctx: ApplicationViewContext = {
    posterId: "platform-owner",
    posterActive: true,
    employerVerified: true,
    viewEnabled: true,
    applicantActive: true,
    platformManaged: true,
    viewerHandles: true,
  };
  const application = { applicantId: "candidate", status: "SUBMITTED" };

  it("chỉ quản trị viên được phân quyền xem, kể cả chủ tin hệ thống cũng không", () => {
    expect(applicationViewerRole("admin", application, ctx)).toBe("platform");
    expect(applicationViewerRole("admin", application, { ...ctx, viewerHandles: false })).toBeNull();
    expect(applicationViewerRole("platform-owner", application, { ...ctx, viewerHandles: false })).toBeNull();
    expect(applicationViewerRole("candidate", application, ctx)).toBe("applicant");
  });

  it("giữ nguyên mọi điều kiện khác: rút hồ sơ, công tắc khẩn cấp, mất xác minh, ứng viên xoá tài khoản", () => {
    expect(applicationViewerRole("admin", { ...application, status: "WITHDRAWN" }, ctx)).toBeNull();
    expect(applicationViewerRole("admin", application, { ...ctx, viewEnabled: false })).toBeNull();
    expect(applicationViewerRole("admin", application, { ...ctx, employerVerified: false })).toBeNull();
    expect(applicationViewerRole("admin", application, { ...ctx, applicantActive: false })).toBeNull();
  });

  it("tin thường: quyền applications.handle không mở được hồ sơ của doanh nghiệp", () => {
    const normal = { ...ctx, posterId: "employer", platformManaged: false };
    expect(applicationViewerRole("admin", application, normal)).toBeNull();
    expect(applicationViewerRole("employer", application, normal)).toBe("employer");
  });
});

describe("câu đồng ý tuyển hộ của doanh nghiệp", () => {
  const input = { company: "Công ty A", jobTitle: "Kế toán", plan, feeVnd: 30_000_000 };

  it("nêu phí, mốc trả và việc người tự nộp không tính phí; đổi chữ phải đổi mã băm ở đây và Điều khoản", () => {
    const text = buildServiceConsent(input);
    expect(text).toContain("Công ty A");
    expect(text).toContain("Kế toán");
    expect(text).toContain("30.000.000");
    expect(text).toContain("không tính phí");
    expect(text).toContain("tổng phí cho cả hai người không vượt phí của một người");
    expect(hashContent(text)).toMatchSnapshot();
  });

  it("chưa có mức phí thì nói rõ sẽ gửi để đồng ý", () => {
    expect(buildServiceConsent({ ...input, feeVnd: 0 })).toContain("để công ty đồng ý trước khi mở tuyển hộ");
  });

  it("tên có xuống dòng không chèn được thêm câu vào bản đồng ý", () => {
    expect(buildServiceConsent({ ...input, company: "A\n\nB" })).toContain("thay mặt A B đề nghị");
  });

  it("không tích ô thì không gửi được", () => {
    const base = { postingId: "cposting000001", plan: "pro", consentText: "x" };
    expect(serviceRequestSchema.safeParse({ ...base, agreed: false }).success).toBe(false);
    expect(serviceRequestSchema.safeParse({ ...base, agreed: true }).success).toBe(true);
  });
});

describe("phần riêng của form đăng tin hộ", () => {
  const external = {
    mode: "external",
    contactName: "Nguyễn Văn A",
    contactEmail: "hr@congty.vn",
    contactConsent: true,
    identityChecked: true,
    agreedBy: "EMAIL",
    consentRef: "email ngày 19/12",
    plan: "pro",
    feeMillion: 20,
  };
  const paths = (v: object) => onBehalfSchema.safeParse(v).error?.issues.map((i) => i.path.join(".")) ?? [];

  it("doanh nghiệp chưa có tài khoản: bắt người liên hệ, sự đồng ý và đối chiếu đăng ký", () => {
    expect(paths(external)).toEqual([]);
    expect(paths({ ...external, contactConsent: false, identityChecked: false })).toEqual([
      "contactConsent",
      "identityChecked",
    ]);
    expect(paths({ ...external, contactName: "", contactEmail: "sai" })).toEqual(["contactName", "contactEmail"]);
  });

  it("số điện thoại không bắt buộc nhưng đã ghi thì phải đúng; ô tự do chặn số CCCD", () => {
    expect(paths({ ...external, contactPhone: "0912 345 678" })).toEqual([]);
    expect(paths({ ...external, contactPhone: "gọi giờ hành chính" })).toEqual(["contactPhone"]);
    expect(paths({ ...external, contactTitle: "CCCD 001099012345" })).toContain("contactTitle");
  });

  it("bắt buộc ghi bằng chứng đồng ý của người liên hệ, không chứa số CCCD", () => {
    expect(paths({ ...external, consentRef: "" })).toEqual(["consentRef"]);
    expect(paths({ ...external, consentRef: "CCCD 001099012345" })).toContain("consentRef");
  });

  it("không chọn tay được cách đồng ý ONLINE (chỉ doanh nghiệp tự tích trên trang)", () => {
    expect(paths({ ...external, agreedBy: "ONLINE" })).toEqual(["agreedBy"]);
    expect(agreedByLabel("ONLINE")).toBe("Doanh nghiệp đồng ý trên trang");
  });

  it("doanh nghiệp có tài khoản chỉ cần email đăng nhập", () => {
    const account = { mode: "account", accountEmail: "hr@congty.vn", agreedBy: "PHONE", plan: "pro", feeMillion: 20 };
    expect(paths(account)).toEqual([]);
    expect(paths({ ...account, accountEmail: "" })).toEqual(["accountEmail"]);
  });
});

describe("lịch mốc đã lưu và nhóm phí gợi ý", () => {
  it("đọc lại đúng lịch đã lưu, dữ liệu hỏng thì trả null", () => {
    expect(readSchedule(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
    expect(readSchedule(null)).toBeNull();
    expect(readSchedule({ ...plan, rows: [] })).toBeNull();
  });

  it("thực tập và mới tốt nghiệp gợi ý gói early", () => {
    expect([suggestPlan("intern"), suggestPlan("fresher"), suggestPlan("senior")]).toEqual(["early", "early", "pro"]);
  });
});

describe("tài khoản hệ thống không bị đếm, lọc hay tự xoá như người dùng thật", () => {
  it.each([
    "src/server/maintenance.ts",
    "src/server/candidates/filter.ts",
    "src/app/admin/page.tsx",
    "src/server/tracking/stats.ts",
    "scripts/import-jobs.ts",
    "src/server/recruiting/managed.ts",
  ])("%s", (file) => {
    const source = readFileSync(file, "utf8");
    expect(source.includes("notPlatformUser") || source.includes("he-thong.invalid")).toBe(true);
  });
});
