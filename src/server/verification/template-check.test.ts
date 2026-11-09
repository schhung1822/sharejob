import { describe, expect, it } from "vitest";
import { otpTemplateProblem } from "./template-check";

const zns = (over: Partial<{ status: string; tag: string | null; oaEnabled: boolean }> = {}) => ({
  enabled: true,
  channel: "ZNS" as const,
  subject: null,
  bodyHtml: null,
  znsTemplate: {
    status: over.status ?? "ENABLE",
    tag: over.tag === undefined ? "TRANSACTION" : over.tag,
    oa: { enabled: over.oaEnabled ?? true },
  },
});

describe("otpTemplateProblem", () => {
  it("ZNS giao dịch đã duyệt → dùng được", () => {
    expect(otpTemplateProblem(zns(), "ZNS")).toBeNull();
    expect(otpTemplateProblem(zns({ tag: "1", status: "approved" }), "ZNS")).toBeNull();
  });

  it("ZNS sai loại (chăm sóc khách hàng / quảng cáo / không có tag) → từ chối", () => {
    expect(otpTemplateProblem(zns({ tag: "PROMOTION" }), "ZNS")).toMatch(/giao dịch/);
    expect(otpTemplateProblem(zns({ tag: "CUSTOMER_CARE" }), "ZNS")).toMatch(/giao dịch/);
    expect(otpTemplateProblem(zns({ tag: null }), "ZNS")).toMatch(/giao dịch/);
  });

  it("ZNS chưa duyệt / OA tắt / chưa chọn template → từ chối", () => {
    expect(otpTemplateProblem(zns({ status: "PENDING_REVIEW" }), "ZNS")).toMatch(/duyệt/);
    expect(otpTemplateProblem(zns({ status: "REJECT" }), "ZNS")).toMatch(/duyệt/);
    expect(otpTemplateProblem(zns({ oaEnabled: false }), "ZNS")).toMatch(/OA/);
    expect(otpTemplateProblem({ ...zns(), znsTemplate: null }, "ZNS")).toMatch(/chưa chọn/);
  });

  it("email cần tiêu đề + nội dung; mẫu tắt/thiếu → từ chối", () => {
    const email = { enabled: true, channel: "EMAIL" as const, subject: "S", bodyHtml: "B", znsTemplate: null };
    expect(otpTemplateProblem(email, "EMAIL")).toBeNull();
    expect(otpTemplateProblem({ ...email, bodyHtml: null }, "EMAIL")).not.toBeNull();
    expect(otpTemplateProblem({ ...email, enabled: false }, "EMAIL")).toMatch(/tắt/);
    expect(otpTemplateProblem(null, "EMAIL")).toMatch(/Chưa có/);
    expect(otpTemplateProblem(email, "ZNS")).toMatch(/sai kênh/);
  });
});
