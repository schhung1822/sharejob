import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResponseLine } from "@/components/jobs/response-badge";
import { settingSchemas } from "@/server/settings";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

/**
 * Nhãn "Thường phản hồi trong X ngày" (đặc tả F-205) là số liệu tổng hợp về một nhà tuyển dụng, được hiện ra ngoài khu
 * của họ. Các ranh giới dưới đây phải giữ khi sửa: một công tắc mặc định tắt, không đếm hồ sơ đang giữ duyệt hay đã rút,
 * không gắn số đo của sharejob.vn cho công ty ở tin nhận thay, và không đọc gì về ứng viên ngoài hai mốc thời gian.
 */
describe("nhãn thời gian phản hồi của nhà tuyển dụng", () => {
  const source = read("src/server/jobapply/response.ts");

  it("mặc định tắt, quản trị viên bật trong Cài đặt", () => {
    const jobs = settingSchemas.jobs.parse({});
    expect(jobs.responseBadgeEnabled).toBe(false);
    expect(read("src/app/admin/cai-dat/settings-form.tsx")).toContain('key: "responseBadgeEnabled"');
  });

  it("trang tin và các danh sách dùng chung một điều kiện", () => {
    const rule = source.slice(
      source.indexOf("async function loadBadgeRule"),
      source.indexOf("export async function loadResponseBadge("),
    );
    expect(rule).toContain("responseBadgeEnabled");
    // Văn bản đã công bố phải là bản nêu đủ nơi hiển thị, không phải bản 1.7.0 chỉ nói "trên tin"
    expect(rule).toContain("badgeDocsReady");
    expect(rule).not.toContain("hiringDocsReady");
    expect(rule).toContain("Math.max(RESPONSE_BADGE_FLOOR, cfg.responseBadgeMinApplications)");
    for (const name of ["loadResponseBadge(", "loadResponseBadges("]) {
      const at = source.indexOf(`export async function ${name}`);
      const body = source.slice(at, source.indexOf("\n}\n", at));
      expect(body, name).toContain("await loadBadgeRule()");
      expect(body, name).toContain("employer: SHOWN_EMPLOYER");
      // Ra khỏi máy chủ chỉ có số liệu đã làm thô
      expect(body, name).toContain("toResponseBadge(");
    }
  });

  it("không hiện với tin nhận thay, hộ kinh doanh và doanh nghiệp đã được ẩn", () => {
    const shown = source.slice(
      source.indexOf("const SHOWN_EMPLOYER"),
      source.indexOf("} as const;", source.indexOf("const SHOWN_EMPLOYER")),
    );
    expect(shown).toContain("managed: false");
    expect(shown).toContain('businessType: "COMPANY"');
    expect(shown).toContain("responseHiddenAt: null");
    const action = read("src/server/employer/admin.ts");
    const body = action.slice(action.indexOf("export async function setEmployerResponseHiddenAction"));
    expect(body.indexOf('assertAdmin("jobs.moderate")')).toBeGreaterThan(-1);
    expect(body.indexOf('assertAdmin("jobs.moderate")')).toBeLessThan(body.indexOf("responseSchema.parse"));
    expect(body).toContain("employer.response.hide");
  });

  it("không đếm hồ sơ đang giữ duyệt, đã rút hay của tài khoản đã xoá; chỉ đọc mốc thời gian", () => {
    const counted = source.slice(
      source.indexOf("const COUNTED"),
      source.indexOf("} as const;", source.indexOf("const COUNTED")),
    );
    expect(counted).toContain("heldAt: null");
    expect(counted).toContain('status: { not: "WITHDRAWN" }');
    expect(counted).toContain('applicant: { status: "ACTIVE" }');
    // Hồ sơ nộp trước mốc này có thời điểm phản hồi chép ngược, không dùng để đo thời gian
    expect(source).toContain("RESPONSE_CLOCK_START.getTime()");
    const queries = source.split("db.jobApplication.findMany").slice(1);
    expect(queries).toHaveLength(2);
    for (const q of queries) {
      const body = q.slice(0, q.indexOf("});"));
      expect(body).toContain("...COUNTED");
      expect(body).toContain("windowStart(now)");
      const select = body.slice(body.indexOf("select:"));
      for (const field of ["Enc", "cvTitle", "applicantId", "note", "status: true", "id: true"]) {
        expect(select, field).not.toContain(field);
      }
    }
    expect(source).not.toMatch(/from "@\/server\/(ai|mcp|messaging)/);
  });

  it("mọi nơi hiển thị đều lấy số liệu qua lớp có điều kiện", () => {
    for (const path of [
      "src/app/app/cong-tac-vien/tuyen-ho/page.tsx",
      "src/app/app/cong-tac-vien/viec-lam/market.tsx",
      "src/app/app/cong-tac-vien/theo-doi/page.tsx",
      "src/app/app/ung-tuyen/page.tsx",
    ]) {
      const page = read(path);
      expect(page, path).toContain("loadResponseBadges(");
      expect(page, path).toContain("<ResponseLine");
      expect(page, path).not.toContain("loadOwnResponseStats");
    }
    expect(read("src/app/(public)/viec-lam/[slug]/page.tsx")).toContain("loadResponseBadge(job.slug)");
    // Trang tin công khai (được lập chỉ mục) không nêu số liệu khi chưa đủ để nói "thường"
    expect(read("src/components/jobs/job-detail-view.tsx")).toContain("response && response.days !== null");
    // Việc đã ứng tuyển: chỉ tin còn hiển thị
    expect(read("src/app/app/ung-tuyen/page.tsx")).toContain("a.posting.visible");
  });

  const html = (props: Parameters<typeof ResponseLine>[0]) => renderToStaticMarkup(createElement(ResponseLine, props));
  const text = (props: Parameters<typeof ResponseLine>[0]) =>
    html(props)
      .replace(/<[^>]+>/g, "")
      .replace(/\u00a0/g, " ");

  it("danh sách của cộng tác viên: nhãn kèm tỉ lệ làm tròn và số hồ sơ theo bậc của cả công ty", () => {
    const out = text({ badge: { days: 2, rate: 0.8, total: 10 } });
    expect(out).toBe(
      "Thường phản hồi trong 2 ngày · 90 ngày qua công ty phản hồi khoảng 80% trong ít nhất 10 hồ sơ trên sharejob.vn",
    );
  });

  it("chưa đủ để nói thường: danh sách cộng tác viên chỉ ghi tỉ lệ, việc đã ứng tuyển không ghi gì", () => {
    const badge = { days: null, rate: 0.2, total: 10 };
    const out = text({ badge });
    expect(out).not.toContain("Thường phản hồi");
    expect(out).toContain("công ty phản hồi khoảng 20% trong ít nhất 10 hồ sơ");
    expect(html({ badge, variant: "applied" })).toBe("");
  });

  it("việc đã ứng tuyển: câu có chủ ngữ, kỳ số liệu và lời nhắc không phải cam kết", () => {
    const out = text({ badge: { days: 1, rate: 1, total: 5 }, variant: "applied" });
    expect(out).toBe(
      "Nhà tuyển dụng này thường phản hồi trong 1 ngày · số liệu 90 ngày qua trên ít nhất 5 hồ sơ, không phải cam kết cho hồ sơ của bạn",
    );
    expect(html({ badge: null })).toBe("");
    expect(html({ badge: undefined, variant: "applied" })).toBe("");
  });
});
