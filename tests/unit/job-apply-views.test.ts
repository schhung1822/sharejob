import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/server/jobapply/actions", () => ({ applyToJobAction: vi.fn(), withdrawApplicationAction: vi.fn() }));
vi.mock("@/server/jobposting/actions", () => ({ saveJobPostingAction: vi.fn() }));
vi.mock("@/server/jobposting/draft", () => ({ draftJobContentAction: vi.fn() }));
vi.mock("@/server/savedjob/actions", () => ({ setSavedJobAction: vi.fn() }));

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

describe("trang chi tiết việc làm - ứng tuyển qua sharejob.vn là cách duy nhất", () => {
  const base = importedJobs(catalog, new Date("2026-12-11T05:00:00Z"))[0]!;
  const render = (job: Job, props: { applyOnline?: boolean; sample?: boolean } = {}) =>
    renderToStaticMarkup(createElement(JobDetailView, { job, related: [], sample: props.sample ?? false, ...props }));
  const deadline = new Date(Date.now() + 10 * 86_400_000).toISOString();
  const job = (patch: Partial<Job> = {}): Job => ({ ...base, deadline, acceptApplications: true, ...patch });

  it("tin nhận hồ sơ: nút chính dẫn qua đăng nhập rồi về trang nộp hồ sơ, khối cách ứng tuyển chỉ nói về sharejob.vn", () => {
    const j = job();
    const html = render(j, { applyOnline: true });
    expect(html).toContain("Ứng tuyển qua sharejob.vn");
    expect(html).toContain(`/tiep-tuc?den=${encodeURIComponent(`/app/ung-tuyen/${j.slug}`)}`);
    expect(html).toContain(`Bạn nộp hồ sơ ngay trên sharejob.vn, ${j.company.name} sẽ nhận hồ sơ của bạn.`);
    expect(html).toContain("Việc đã ứng tuyển");
    expect(html).not.toContain("Cách ứng tuyển khác");
    expect(html).not.toContain("Xem cách ứng tuyển");
    expect(html).not.toContain("mailto:");
  });

  it("tin chưa nhận hồ sơ (tin cũ, tin nhập sẵn): không có nút, có ghi chú nói rõ", () => {
    const html = render(job({ acceptApplications: false }), { applyOnline: false });
    expect(html).not.toContain("Ứng tuyển qua sharejob.vn");
    expect(html).not.toContain("Xem cách ứng tuyển");
    expect(html).not.toContain("Ứng tuyển ngay");
    expect(html).toContain("Tin này chưa nhận hồ sơ trên sharejob.vn.");
  });

  it("tin hết hạn: không có nút dù được yêu cầu, ghi chú nói hết hạn", () => {
    const html = render(job({ deadline: "2026-01-01T00:00:00.000Z" }), { applyOnline: true });
    expect(html).not.toContain("Ứng tuyển qua sharejob.vn");
    expect(html).toContain("Tin đã hết hạn nộp hồ sơ.");
  });

  it("tin minh hoạ: chỉ có nút Ứng tuyển ngay báo tin minh hoạ, không có khối cách ứng tuyển", () => {
    const html = render(job(), { applyOnline: true, sample: true });
    expect(html).not.toContain("Ứng tuyển qua sharejob.vn");
    expect(html).toContain("Ứng tuyển ngay");
    expect(html).not.toContain('id="ung-tuyen"');
  });
});

describe("form đăng tin - hồ sơ ứng viên gửi về sharejob.vn", () => {
  const render = () =>
    renderToStaticMarkup(
      createElement(PostingForm, {
        initial: EMPTY_POSTING_FORM,
        fields: catalog.fields,
        provinces: catalog.provinces,
        postingDays: 30,
      }),
    );

  it("không còn ô email, đường dẫn nhận hồ sơ hay ô bật tắt nhận hồ sơ", () => {
    const html = render();
    expect(html).toContain("Hồ sơ ứng viên gửi về sharejob.vn");
    expect(html).not.toContain("Email nhận hồ sơ");
    expect(html).not.toContain("đường dẫn nộp hồ sơ");
    expect(html).not.toContain("acceptApplications");
    expect(html).not.toContain('id="applyEmail"');
    expect(html).not.toContain('id="applyUrl"');
    expect(html).not.toContain("Nhận hồ sơ qua sharejob.vn");
  });

  it("luôn có mã số thuế, tên pháp lý và ô cam kết bắt buộc, không tích sẵn, kèm link tới mục 4b", () => {
    const html = render();
    expect(html).toContain("Mã số thuế doanh nghiệp");
    expect(html).toContain("Tên pháp lý của doanh nghiệp");
    expect(html).toMatch(/<button[^>]*role="checkbox"[^>]*aria-checked="false"[^>]*id="receiverDuty"/);
    expect(html).toContain(
      "Tôi hiểu hồ sơ ứng viên là dữ liệu cá nhân. Tôi chỉ dùng để xét tuyển cho đúng tin này, giữ bảo mật, không chuyển cho bên khác, không dùng để quảng cáo hay bán lại, xoá khi hết nhu cầu hoặc khi ứng viên rút hồ sơ, và báo ngay cho sharejob.vn khi để lộ dữ liệu. Tôi đã đọc mục 4b.7 và 4c",
    );
    expect(html).toMatch(/<a [^>]*href="\/dieu-khoan#4b-dang-tin-tuyen-dung"[^>]*>Điều khoản dịch vụ<\/a>/);
  });

  it("câu đồng ý hiển thị công khai không còn nhắc email hay đường dẫn nhận hồ sơ", () => {
    const html = render();
    expect(html).toContain("Tôi đồng ý để nội dung tin, gồm logo (nếu có), hiển thị công khai trên internet theo");
    expect(html).not.toContain("gồm email hoặc đường dẫn nhận hồ sơ");
  });
});
