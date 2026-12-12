import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/server/jobapply/actions", () => ({ applyToJobAction: vi.fn(), withdrawApplicationAction: vi.fn() }));
vi.mock("@/server/jobposting/actions", () => ({ saveJobPostingAction: vi.fn() }));

import { ApplyForm } from "@/app/app/ung-tuyen/[slug]/apply-form";
import { PostingForm } from "@/app/app/tin-tuyen-dung/posting-form";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import { APPLICATION_AI_NOTE, applicationShareNotes } from "@/lib/job-application";
import { JobDetailView } from "@/components/jobs/job-detail-view";
import { importedJobs } from "@/server/jobboard/imported";
import { FIELDS } from "../../prisma/seed/catalog";
import { PROVINCES } from "../../prisma/seed/provinces";
import type { Job } from "@/lib/jobboard";

const catalog = {
  provinces: PROVINCES.map((p) => ({ slug: p.slug, name: p.name, region: p.region, isRemote: p.isRemote ?? false })),
  fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
};

describe("form nộp hồ sơ", () => {
  const render = (patch: Partial<Parameters<typeof ApplyForm>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(ApplyForm, {
        slug: "ke-toan-abc12345",
        jobTitle: "Kế toán tổng hợp",
        company: "Công ty Ví Dụ",
        retentionDays: 180,
        resubmit: false,
        cvs: [
          {
            id: "cmcv0000000000000000001",
            title: "CV Kế toán",
            templateName: "Thanh lịch",
            createdLabel: "10/12/2026",
          },
          { id: "cmcv0000000000000000002", title: "CV Kiểm toán", templateName: null, createdLabel: "01/12/2026" },
        ],
        ...patch,
      }),
    );

  it("không chọn sẵn CV nào: không nút chọn nào được tích, ô đồng ý và nút Nộp hồ sơ bị khoá, câu đồng ý chờ chọn CV", () => {
    const html = render();
    expect(html).not.toMatch(/role="radio"[^>]*aria-checked="true"/);
    expect(html).not.toContain('data-state="checked"');
    expect(html).toContain("CV Kế toán");
    expect(html).toContain("CV Kiểm toán");
    expect(html).toMatch(/<button[^>]*role="checkbox"[^>]*aria-checked="false"[^>]*disabled=""[^>]*id="consentShare"/);
    expect(html).toContain("Chọn một CV ở trên để xem câu đồng ý chia sẻ.");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*type="submit"|<button[^>]*type="submit"[^>]*disabled=""/);
    expect(html).toContain("Nộp hồ sơ");
    expect(html).toContain('href="/app/tao-cv?viec=ke-toan-abc12345"');
    expect(html).toContain('maxLength="1000"');
  });

  it("ghi chú CV có AI hỗ trợ nằm ngay dưới 'Chọn CV để nộp'", () => {
    const html = render();
    expect(html.indexOf("Chọn CV để nộp")).toBeGreaterThan(-1);
    expect(html.indexOf(APPLICATION_AI_NOTE)).toBeGreaterThan(html.indexOf("Chọn CV để nộp"));
    expect(html.indexOf(APPLICATION_AI_NOTE)).toBeLessThan(html.indexOf("CV Kế toán"));
  });

  it("'Thông tin bạn sẽ chia sẻ' có đúng bốn ý (Gì, Với ai, Bao lâu, Rút lại) với lời lẽ trong applicationShareNotes", () => {
    const html = render();
    expect(html).toContain("Thông tin bạn sẽ chia sẻ");
    for (const n of applicationShareNotes({ company: "Công ty Ví Dụ", retentionDays: 180 })) {
      expect(html).toContain(`${n.label}:</strong> ${n.text}`);
    }
    expect(html).toContain("tối đa 180 ngày sau khi tin đóng, bị từ chối hoặc hết hạn, rồi xoá");
    expect(html).toContain("không bảo đảm người đăng là người đại diện hợp pháp của doanh nghiệp");
    expect(html).not.toContain("chưa xác minh pháp nhân");
    expect(html).toContain("không thu hồi được bản nhà tuyển dụng đã tải về hoặc lưu riêng");
  });

  it("một ô đồng ý = một mục đích: nhãn ô chỉ có câu chia sẻ; việc đã đọc chính sách là câu riêng bên dưới có liên kết", () => {
    const html = render();
    const label = /<label[^>]*for="consentShare"[^>]*>([\s\S]*?)<\/label>/.exec(html)?.[1] ?? "";
    expect(label).not.toContain("Chính sách bảo mật");
    expect(label).not.toContain("Điều khoản");
    expect(label).not.toContain("<a ");
    expect(html.match(/role="checkbox"/g)).toHaveLength(1);
    const after = html.slice(html.indexOf("</label>", html.indexOf('for="consentShare"')));
    expect(after).toMatch(/<a [^>]*href="\/bao-mat"[^>]*>Chính sách bảo mật<\/a>/);
    expect(after).toMatch(/<a [^>]*href="\/dieu-khoan"[^>]*>Điều khoản dịch vụ<\/a>/);
  });

  it("hồ sơ đã rút trước đó thì có ghi chú nộp lại", () => {
    expect(render({ resubmit: true })).toContain("Bạn đã rút hồ sơ cho tin này trước đó");
    expect(render()).not.toContain("Bạn đã rút hồ sơ cho tin này trước đó");
  });
});

describe("trang chi tiết việc làm - nút ứng tuyển qua sharejob.vn", () => {
  const base = importedJobs(catalog, new Date("2026-12-11T05:00:00Z"))[0]!;
  const render = (job: Job, props: { applyOnline?: boolean; sample?: boolean } = {}) =>
    renderToStaticMarkup(createElement(JobDetailView, { job, related: [], sample: props.sample ?? false, ...props }));
  const deadline = new Date(Date.now() + 10 * 86_400_000).toISOString();
  const job = (patch: Partial<Job> = {}): Job => ({ ...base, deadline, acceptApplications: true, ...patch });

  it("tin nhận hồ sơ + công tắc bật: có nút chính dẫn qua đăng nhập rồi về trang nộp hồ sơ, vẫn giữ cách ứng tuyển của doanh nghiệp", () => {
    const j = job({ apply: { email: "tuyendung@vidu.vn", url: null } });
    const html = render(j, { applyOnline: true });
    expect(html).toContain("Ứng tuyển qua sharejob.vn");
    expect(html).toContain(`/tiep-tuc?den=${encodeURIComponent(`/app/ung-tuyen/${j.slug}`)}`);
    expect(html).toContain("Cách ứng tuyển khác");
    expect(html).toContain("tuyendung@vidu.vn");
  });

  it("tin nhận hồ sơ nhưng không ghi email, đường dẫn: vẫn có khối cách ứng tuyển nói về sharejob.vn", () => {
    const html = render(job({ apply: { email: null, url: null } }), { applyOnline: true });
    expect(html).toContain("Ứng tuyển qua sharejob.vn");
    expect(html).toContain("Bạn nộp hồ sơ ngay trên sharejob.vn");
    expect(html).not.toContain("Cách ứng tuyển khác");
  });

  it("công tắc tổng tắt (mặc định): không có nút dù tin đã bật, tin giữ cách ứng tuyển cũ", () => {
    const html = render(job({ apply: { email: "tuyendung@vidu.vn", url: null } }), { applyOnline: false });
    expect(html).not.toContain("Ứng tuyển qua sharejob.vn");
    expect(html).toContain("Xem cách ứng tuyển");
    expect(html).toContain("tuyendung@vidu.vn");
  });

  it("tin không bật nhận hồ sơ qua sharejob.vn: không có nút", () => {
    const html = render(job({ acceptApplications: false }), { applyOnline: false });
    expect(html).not.toContain("Ứng tuyển qua sharejob.vn");
  });

  it("tin hết hạn hoặc tin minh hoạ: không có nút dù được yêu cầu", () => {
    expect(render(job({ deadline: "2026-01-01T00:00:00.000Z" }), { applyOnline: true })).not.toContain(
      "Ứng tuyển qua sharejob.vn",
    );
    expect(render(job(), { applyOnline: true, sample: true })).not.toContain("Ứng tuyển qua sharejob.vn");
  });
});

describe("form đăng tin - ô Nhận hồ sơ qua sharejob.vn", () => {
  const render = (applicationsEnabled?: boolean, acceptApplications = false) =>
    renderToStaticMarkup(
      createElement(PostingForm, {
        initial: { ...EMPTY_POSTING_FORM, acceptApplications },
        fields: catalog.fields,
        provinces: catalog.provinces,
        postingDays: 30,
        ...(applicationsEnabled === undefined ? {} : { applicationsEnabled }),
      }),
    );

  it("công tắc tổng tắt (mặc định): ẩn hẳn ô, kể cả khi tin đã từng bật", () => {
    for (const html of [render(), render(false), render(false, true)]) {
      expect(html).not.toContain("Nhận hồ sơ qua sharejob.vn");
      expect(html).not.toContain("acceptApplications");
      expect(html).not.toContain("receiverDuty");
      expect(html).toContain("Email nhận hồ sơ");
    }
  });

  it("công tắc tổng bật: có ô chọn, không tích sẵn, kèm lời nhắc về dữ liệu cá nhân của ứng viên", () => {
    const html = render(true);
    expect(html).toContain("Nhận hồ sơ qua sharejob.vn");
    expect(html).toMatch(/<button[^>]*role="checkbox"[^>]*aria-checked="false"[^>]*id="acceptApplications"/);
    expect(html).toContain("dữ liệu cá nhân của ứng viên");
    expect(render(true, true)).toMatch(
      /<button[^>]*role="checkbox"[^>]*aria-checked="true"[^>]*id="acceptApplications"/,
    );
  });

  it("chưa tích nhận hồ sơ thì chưa có ô cam kết; tích rồi thì có ô cam kết bắt buộc, không tích sẵn, kèm link tới mục 4b", () => {
    expect(render(true, false)).not.toContain("receiverDuty");
    const html = render(true, true);
    expect(html).toMatch(/<button[^>]*role="checkbox"[^>]*aria-checked="false"[^>]*id="receiverDuty"/);
    expect(html).toContain(
      "Tôi hiểu hồ sơ ứng viên là dữ liệu cá nhân. Tôi chỉ dùng để xét tuyển cho đúng tin này, giữ bảo mật, không chuyển cho bên khác, không dùng để quảng cáo hay bán lại, xoá khi hết nhu cầu hoặc khi ứng viên rút hồ sơ, và báo ngay cho sharejob.vn khi để lộ dữ liệu. Tôi đã đọc mục 4b.7 và 4c",
    );
    expect(html).toMatch(/<a [^>]*href="\/dieu-khoan#4b-dang-tin-tuyen-dung"[^>]*>Điều khoản dịch vụ<\/a>/);
  });

  it("công tắc tổng tắt thì không có ô cam kết dù tin đã từng bật nhận hồ sơ", () => {
    expect(render(false, true)).not.toContain("receiverDuty");
  });
});
