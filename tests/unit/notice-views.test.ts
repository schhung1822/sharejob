import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NoticeDetailView, NoticeRow, type InboxNotice } from "@/components/notice-views";
import { noticePreview } from "@/lib/notice";

const make = (over: Partial<InboxNotice> = {}): InboxNotice => {
  const content = over.content ?? "";
  return {
    id: "n1",
    title: "Bảo trì hệ thống",
    content,
    preview: noticePreview(content),
    level: "info",
    date: "2026-12-20T03:00:00.000Z",
    ...over,
  };
};

describe("trung tâm thông báo: dòng trong danh sách", () => {
  it("có nội dung thì là nút bấm, hiện tiêu đề và tóm tắt nhưng không hiện toàn bộ nội dung", () => {
    const html = renderToStaticMarkup(
      createElement(NoticeRow, {
        notice: make({ content: "Dòng đầu.\n\n### Chi tiết rất dài\n\n- Ý một\n- Ý hai" }),
        onOpen: () => {},
      }),
    );
    expect(html).toContain("<button");
    expect(html).toContain('aria-label="Xem chi tiết: Bảo trì hệ thống"');
    expect(html).toContain("Dòng đầu.");
    expect(html).not.toContain("<h3");
    expect(html).not.toContain("<ul");
  });

  it("chỉ có tiêu đề thì là dòng tĩnh, không phải nút, tiêu đề không bị cắt", () => {
    const html = renderToStaticMarkup(createElement(NoticeRow, { notice: make(), onOpen: () => {} }));
    expect(html).not.toContain("<button");
    expect(html).not.toContain("line-clamp-2");
    expect(html).toContain("Bảo trì hệ thống");
  });

  it("ngày hiện theo định dạng Việt Nam, thông báo mới có nhãn, cảnh báo có nhãn mức độ", () => {
    const html = renderToStaticMarkup(
      createElement(NoticeRow, {
        notice: make({ level: "warning", content: "Nội dung" }),
        isNew: true,
        onOpen: () => {},
      }),
    );
    expect(html).toContain("20/12/2026");
    expect(html).toContain("Mới");
    expect(html).toContain("Cảnh báo");
    // Tên đọc của nút nói rõ mới / cảnh báo (trình đọc màn hình không thấy chip)
    expect(html).toContain('aria-label="Xem chi tiết: Bảo trì hệ thống, mới, cảnh báo"');
  });

  it("tiêu đề chứa mã HTML chỉ là chữ", () => {
    const html = renderToStaticMarkup(
      createElement(NoticeRow, { notice: make({ title: '<img src=x onerror="alert(1)">' }), onOpen: () => {} }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("trung tâm thông báo: trang chi tiết", () => {
  it("hiện đủ tiêu đề, ngày và nội dung có định dạng", () => {
    const html = renderToStaticMarkup(
      createElement(NoticeDetailView, {
        notice: make({ content: "Giới thiệu **quan trọng**.\n\n### Cần làm\n\n- Lưu công việc\n- Đăng nhập lại" }),
      }),
    );
    expect(html).toContain("<h2");
    expect(html).toContain("Bảo trì hệ thống");
    expect(html).toContain("Đăng ngày 20/12/2026");
    expect(html).toContain("<strong");
    expect(html).toContain("<h3");
    expect(html.match(/<li/g)).toHaveLength(2);
  });

  it("tiêu đề dùng h2 trong popup và h4 khi nằm trong hộp thoại có tiêu đề riêng", () => {
    const n = make({ content: "Nội dung" });
    expect(renderToStaticMarkup(createElement(NoticeDetailView, { notice: n }))).toContain("<h2");
    const nested = renderToStaticMarkup(createElement(NoticeDetailView, { notice: n, headingLevel: 4 }));
    expect(nested).toContain("<h4");
    expect(nested).not.toContain("<h2");
  });

  it("không có nội dung thì không dựng khối nội dung", () => {
    const html = renderToStaticMarkup(createElement(NoticeDetailView, { notice: make() }));
    expect(html).not.toContain("border-t");
  });

  it("liên kết và HTML trong nội dung không thành thẻ", () => {
    const html = renderToStaticMarkup(
      createElement(NoticeDetailView, {
        notice: make({ content: "[bấm](javascript:alert(1)) <script>alert(1)</script>" }),
      }),
    );
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });
});
