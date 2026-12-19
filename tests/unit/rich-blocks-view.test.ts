import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/server/jobposting/actions", () => ({ saveJobPostingAction: vi.fn() }));
vi.mock("@/server/jobposting/draft", () => ({ draftJobContentAction: vi.fn() }));

import { PostingForm } from "@/app/app/tin-tuyen-dung/posting-form";
import { RichBlocks } from "@/components/jobs/rich-blocks";
import { jobPostingJsonLd, jobToJdText } from "@/lib/job-export";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import { parseRichText } from "@/lib/rich-text";
import { importedJobs } from "@/server/jobboard/imported";
import { FIELDS } from "../../prisma/seed/catalog";
import { PROVINCES } from "../../prisma/seed/provinces";

const catalog = {
  provinces: PROVINCES.map((p) => ({ slug: p.slug, name: p.name, region: p.region, isRemote: p.isRemote ?? false })),
  fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
};

const render = (md: string) => renderToStaticMarkup(createElement(RichBlocks, { blocks: parseRichText(md) }));

describe("hiển thị nội dung tin có định dạng", () => {
  it("đoạn, tiêu đề nhỏ, danh sách gạch đầu dòng và danh sách đánh số", () => {
    const html = render("Giới thiệu **ngắn**.\n\n### Nhiệm vụ\n\n- Chào hàng\n- Chăm sóc\n\n1. Bước một\n2. Bước hai");
    expect(html).toContain("<p ");
    expect(html).toContain("<strong");
    expect(html).toContain("<h3");
    expect(html).toContain("Nhiệm vụ");
    expect(html.match(/<ul/g)).toHaveLength(1);
    expect(html.match(/<ol/g)).toHaveLength(1);
    expect(html.match(/<li/g)).toHaveLength(4);
  });

  it("tin cũ viết mỗi ý một dòng vẫn là một danh sách", () => {
    const html = render("Giao tiếp tốt\nBiết dùng Excel\nCó laptop");
    expect(html.match(/<ul/g)).toHaveLength(1);
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html).not.toContain("<p ");
  });

  it("mã HTML và đường dẫn gõ vào chỉ là chữ, không thành thẻ", () => {
    const html = render('<img src=x onerror="alert(1)"> [bấm](javascript:alert(1)) <b>đậm</b>');
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;img");
    expect(html).toContain("javascript:alert(1)");
  });

  it("danh sách đánh số có số đọc được bằng trình đọc màn hình", () => {
    const html = render("1. Một\n2. Hai");
    expect(html).toContain('class="sr-only">1. ');
    expect(html).toContain('class="sr-only">2. ');
  });
});

describe("tin có định dạng ở dữ liệu xuất ra ngoài", () => {
  const job = importedJobs(catalog, new Date("2026-12-11T05:00:00Z"))[0]!;
  const rich = {
    ...job,
    description: parseRichText("Phụ trách **khách hàng lớn**.\n\n- Chào hàng\n- Chăm sóc"),
    requirements: parseRichText("1. Tốt nghiệp đại học\n2. Biết *Excel*"),
    benefits: parseRichText("<script>x</script>"),
  };

  it("JD điền sẵn cho ô tạo CV là chữ thường, không còn ký hiệu định dạng", () => {
    const text = jobToJdText(rich);
    expect(text).toContain("Phụ trách khách hàng lớn.");
    expect(text).toContain("- Chào hàng");
    expect(text).toContain("- Tốt nghiệp đại học");
    expect(text).toContain("- Biết Excel");
    expect(text).not.toContain("**");
    expect(text).not.toContain("###");
  });

  it("dữ liệu có cấu trúc dùng HTML an toàn: thẻ <strong>, <ul>, <ol>, mã gõ vào bị thoát", () => {
    const description = String(jobPostingJsonLd(rich).description);
    expect(description).toContain("<strong>khách hàng lớn</strong>");
    expect(description).toContain("<ul>");
    expect(description).toContain("<ol>");
    expect(description).toContain("<em>Excel</em>");
    expect(description).not.toContain("<script>");
    expect(description).toContain("&lt;script&gt;");
  });
});

describe("form đăng tin: bố cục hai cột và ô soạn văn bản", () => {
  const html = renderToStaticMarkup(
    createElement(PostingForm, {
      initial: { ...EMPTY_POSTING_FORM, description: "Mô tả **đậm**" },
      fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
      provinces: PROVINCES.map((p) => ({
        slug: p.slug,
        name: p.name,
        region: p.region,
        isRemote: p.isRemote ?? false,
      })),
      postingDays: 30,
    }),
  );

  it("ba nội dung dài đều là ô soạn văn bản có nhãn, hiện khung chờ khi máy chủ dựng trang", () => {
    for (const id of ["description", "requirements", "benefits"]) {
      expect(html).toContain(`id="${id}-label"`);
    }
    expect(html.match(/aria-busy="true"/g)).toHaveLength(3);
    expect(html).toContain("Đang tải ô soạn văn bản");
    // Không còn ô nhập nhiều dòng thuần cho ba nội dung này
    expect(html).not.toMatch(/<textarea[^>]*id="(description|requirements|benefits)"/);
  });

  it("chia cột lớn (tên tin, nội dung) và cột nhỏ (thông tin ứng tuyển), cột lớn đứng trước", () => {
    expect(html).toContain("lg:grid-cols-[minmax(0,1fr)_20rem]");
    const at = (s: string) => html.indexOf(s);
    expect(at("Vị trí cần tuyển")).toBeGreaterThan(-1);
    expect(at("Vị trí cần tuyển")).toBeLessThan(at("Nội dung tin"));
    expect(at("Nội dung tin")).toBeLessThan(at("Hồ sơ ứng viên gửi về sharejob.vn"));
    expect(at("Hồ sơ ứng viên gửi về sharejob.vn")).toBeLessThan(at("Thông tin ứng tuyển"));
    expect(at("Thông tin ứng tuyển")).toBeLessThan(at("Logo công ty"));
  });

  it("vẫn đúng một nút chính để gửi duyệt và đủ hai ô xác nhận không tích sẵn", () => {
    expect(html.match(/Gửi duyệt tin/g)).toHaveLength(1);
    for (const id of ["confirmed", "publicConsent"]) {
      expect(html).toMatch(new RegExp(`<button[^>]*role="checkbox"[^>]*aria-checked="false"[^>]*id="${id}"`));
    }
  });
});
