import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ShareButtons } from "@/components/share-buttons";

const URL_ = "https://sharejob.vn/viec-lam/ke-toan-abc";

describe("nút chia sẻ", () => {
  const html = renderToStaticMarkup(createElement(ShareButtons, { url: URL_, title: "Kế toán & thuế" }));
  const encoded = encodeURIComponent(URL_);

  it("đủ Facebook, Twitter, LinkedIn và sao chép liên kết; địa chỉ được mã hoá", () => {
    expect(html).toContain(`https://www.facebook.com/sharer/sharer.php?u=${encoded}`);
    expect(html).toContain(
      `https://twitter.com/intent/tweet?url=${encoded}&amp;text=${encodeURIComponent("Kế toán & thuế")}`,
    );
    expect(html).toContain(`https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`);
    expect(html).toContain('aria-label="Sao chép liên kết"');
  });

  it("chỉ là liên kết mở tab mới, không nhúng mã của mạng xã hội", () => {
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(3);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<iframe");
  });
});
