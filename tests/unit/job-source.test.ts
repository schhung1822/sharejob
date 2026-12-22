import { describe, expect, it } from "vitest";
import {
  HONORIFIC_NAME,
  SOURCE_HTML_MAX,
  SOURCE_TEXT_MAX,
  extractSourceText,
  hasLongDigitRun,
  isContactLine,
  isPublicAddress,
  normalizeForScrub,
  parseSourceUrl,
} from "@/lib/job-source";

/* Đọc trang do người đăng tin dán: chặn địa chỉ nội bộ (SSRF) và rút chữ từ HTML không tin cậy. */

const okUrl = (raw: string) => {
  const r = parseSourceUrl(raw);
  if (!r.ok) throw new Error(r.message);
  return r.url.toString();
};
const message = (raw: string) => {
  const r = parseSourceUrl(raw);
  return r.ok ? null : r.message;
};

describe("parseSourceUrl", () => {
  it("nhận trang web công khai, bỏ phần #", () => {
    expect(okUrl("https://congty.vn/tuyen-dung?id=3#apply")).toBe("https://congty.vn/tuyen-dung?id=3");
    expect(okUrl("  http://www.congty.com.vn  ")).toBe("http://www.congty.com.vn/");
    expect(okUrl("https://congty.vn:443/a")).toContain("congty.vn");
  });

  it.each([
    "http://127.0.0.1/admin",
    "http://localhost:3000",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "http://192.168.1.1/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://2130706433/", // 127.0.0.1 viết thập phân
    "http://0x7f.1/", // 127.0.0.1 viết thập lục phân
    "http://0177.0.0.1/", // bát phân
    "http://nas.local/",
    "http://may-chu.internal/",
    "http://intranet/",
    "http://nguoidung:matkhau@congty.vn/",
    "https://congty.vn:8080/",
    "https://congty.vn:22/",
    "ftp://congty.vn/",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html,<p>x</p>",
    "congty.vn", // thiếu https://
    "",
  ])("từ chối: %s", (raw) => {
    expect(parseSourceUrl(raw).ok).toBe(false);
  });

  it("mạng xã hội cần đăng nhập thì báo cách khác, không tải", () => {
    for (const raw of [
      "https://www.facebook.com/congty",
      "https://m.facebook.com/congty",
      "https://zalo.me/123",
      "https://vn.linkedin.com/company/x",
      "https://x.com/congty",
    ])
      expect(message(raw)).toMatch(/cần đăng nhập/);
    // Tên miền chỉ chứa chữ giống tên mạng xã hội thì vẫn nhận
    expect(parseSourceUrl("https://notfacebook.com/").ok).toBe(true);
    expect(parseSourceUrl("https://box.com/").ok).toBe(true);
  });

  it("đường dẫn quá dài bị từ chối", () => {
    expect(message(`https://congty.vn/${"a".repeat(300)}`)).toMatch(/quá dài/);
  });
});

describe("isPublicAddress", () => {
  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "113.160.1.1",
    "172.15.0.1",
    "172.32.0.1",
    "100.63.255.255",
    "100.128.0.1",
    "2001:4860:4860::8888",
    "2606:4700:4700::1111",
    "2a00:1450:4001::1",
  ])("công khai: %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    "0.0.0.0",
    "127.0.0.1",
    "127.1.2.3",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "100.127.255.255",
    "192.0.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "198.51.100.9",
    "203.0.113.5",
    "224.0.0.1",
    "255.255.255.255",
    "256.1.1.1",
    "::",
    "::1",
    "fe80::1",
    "fe80::1%eth0",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::7f00:1",
    "2001:db8::1",
    "2001::1",
    "2002:7f00:1::1",
    "ff02::1",
    "khong-phai-ip",
    "",
  ])("không công khai: %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

const page = (body: string, head = "") => `<!DOCTYPE html><html><head><title>Tuyển dụng</title>${head}</head><body>${body}</body></html>`;

describe("extractSourceText", () => {
  it("lấy chữ trong <main>, bỏ menu, chân trang, mã và chú thích", () => {
    const body = `
      <nav><a href="/">Trang chủ</a><a href="/lien-he">Liên hệ</a></nav>
      <script>var secret = "đừng đọc";</script><style>.a{color:red}</style><!-- ghi chú -->
      <main>
        <h1>Nhân viên kinh doanh</h1>
        <p>Phụ trách tìm kiếm &amp; chăm sóc khách hàng doanh nghiệp tại khu vực phía Nam, báo giá và theo dõi hợp đồng.</p>
        <ul><li>Chào hàng</li><li>Chăm sóc sau bán</li></ul>
        <p>Yêu cầu: giao tiếp tốt, có laptop, thành thạo tin học văn phòng và có tinh thần học hỏi nhanh nhẹn trong công việc.</p>
        <p>Quyền lợi: thưởng quý, bảo hiểm đầy đủ, đào tạo bài bản khi vào làm việc chính thức tại công ty.</p>
      </main>
      <footer>Bản quyền công ty</footer>`;
    const { text, kind } = extractSourceText(page(body));
    expect(kind).toBe("page");
    expect(text).toContain("Nhân viên kinh doanh");
    expect(text).toContain("tìm kiếm & chăm sóc khách hàng");
    expect(text).toContain("Chào hàng\nChăm sóc sau bán");
    for (const noise of ["Trang chủ", "đừng đọc", "color:red", "ghi chú", "Bản quyền", "Tuyển dụng"])
      expect(text).not.toContain(noise);
  });

  it("không có <main> thì đọc cả trang nhưng vẫn bỏ menu và chân trang", () => {
    const filler = "Công việc hằng ngày gồm tiếp nhận yêu cầu của khách hàng, soạn báo giá, theo dõi tiến độ và báo cáo. ".repeat(4);
    const { text } = extractSourceText(
      page(`<header><h1>Kế toán tổng hợp</h1></header><nav>Menu chính</nav><div><p>${filler}</p></div><footer>Chân trang</footer>`),
    );
    expect(text).toContain("Kế toán tổng hợp");
    expect(text).toContain("tiếp nhận yêu cầu");
    expect(text).not.toContain("Menu chính");
    expect(text).not.toContain("Chân trang");
  });

  it("menu không đóng thẻ làm mất hết chữ thì thử lại bằng chế độ nới", () => {
    const filler = "Mô tả công việc đủ dài để vượt ngưỡng chữ tối thiểu của trang tuyển dụng, ghi rõ việc cần làm mỗi ngày. ".repeat(4);
    const { text } = extractSourceText(page(`<nav>Menu lỗi không đóng<p>${filler}</p>`));
    expect(text).toContain("Mô tả công việc đủ dài");
  });

  it("ưu tiên dữ liệu JobPosting có cấu trúc của trang, đúng các mục của tin", () => {
    const ld = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Organization", name: "Công ty X" },
        {
          "@type": "JobPosting",
          title: "Chuyên viên Marketing",
          description: "&lt;p&gt;Lập kế hoạch và triển khai chiến dịch quảng cáo trên các kênh số cho khách hàng của công ty.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Chạy quảng cáo&lt;/li&gt;&lt;/ul&gt;",
          skills: ["SEO", "Facebook Ads"],
          jobBenefits: "Thưởng dự án",
          employmentType: ["FULL_TIME"],
          baseSalary: { "@type": "MonetaryAmount", value: { minValue: 99999999 } },
        },
      ],
    };
    const { text, kind } = extractSourceText(
      page("<main>Rất nhiều chữ khác không liên quan</main>", `<script type="application/ld+json">${JSON.stringify(ld)}</script>`),
    );
    expect(kind).toBe("jobposting");
    expect(text).toContain("Job title: Chuyên viên Marketing");
    expect(text).toContain("Lập kế hoạch và triển khai chiến dịch");
    expect(text).toContain("Chạy quảng cáo");
    expect(text).toContain("Skills: SEO\nFacebook Ads");
    expect(text).toContain("Benefits: Thưởng dự án");
    expect(text).not.toContain("không liên quan");
    expect(text).not.toContain("99999999"); // lương do người đăng tự điền ở ô lương
    expect(text).not.toContain("<");
  });

  it("JSON-LD hỏng hoặc không phải tin tuyển dụng thì quay về đọc trang", () => {
    const filler = "Chúng tôi tuyển nhân viên chăm sóc khách hàng làm việc tại văn phòng, nhận cuộc gọi và giải đáp thắc mắc. ".repeat(4);
    const { text, kind } = extractSourceText(
      page(`<main><p>${filler}</p></main>`, `<script type="application/ld+json">{ không phải json</script><script type="application/ld+json">{"@type":"Organization"}</script>`),
    );
    expect(kind).toBe("page");
    expect(text).toContain("chăm sóc khách hàng");
  });

  it("giải mã thực thể một lượt, bỏ mã không hợp lệ", () => {
    const filler = "x ".repeat(200);
    const { text } = extractSourceText(page(`<main>&lt;b&gt; &amp;lt; &#65;&#x42; &nbsp;C &#0; &#xD800; &#99999999; ${filler}</main>`));
    expect(text).toContain("<b> &lt; AB C");
    expect(text).not.toContain("&#");
  });

  it("cắt theo giới hạn, ở ranh giới dòng", () => {
    const lines = Array.from({ length: 2000 }, (_, i) => `<p>Dòng số ${i} mô tả công việc cho vị trí tuyển dụng</p>`).join("");
    const { text } = extractSourceText(page(`<main>${lines}</main>`));
    expect(text.length).toBeLessThanOrEqual(SOURCE_TEXT_MAX);
    expect(text.endsWith("tuyển dụng")).toBe(true);
  });

  it("trang cố tình dựng sai không làm treo: hàng chục nghìn thẻ không đóng chạy trong thời gian ngắn", () => {
    const started = Date.now();
    const nasty = [
      "<nav>".repeat(30_000),
      "<script ".repeat(30_000),
      "<!--".repeat(30_000),
      "<div ".repeat(30_000),
      "<<<<<<<".repeat(30_000),
      "&".repeat(100_000),
      '<script type="application/ld+json">'.repeat(30_000),
    ];
    for (const chunk of nasty) {
      extractSourceText(page(chunk));
      extractSourceText(chunk);
    }
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("chữ thuần và trang rỗng không gây lỗi", () => {
    expect(extractSourceText("Chỉ là chữ thuần, không có thẻ nào cả.").text).toBe("Chỉ là chữ thuần, không có thẻ nào cả.");
    expect(extractSourceText("").text).toBe("");
    expect(extractSourceText("<html></html>").text).toBe("");
  });
});

describe("trang độc hại không làm đứng máy chủ", () => {
  const timed = (fn: () => unknown) => {
    const start = performance.now();
    fn();
    return performance.now() - start;
  };

  it.each(["<main ", "<article ", "<main\n", "<script type='application/ld+json'>"])(
    "1,5 MB thẻ %s lặp lại không có dấu '>' chạy dưới 1 giây",
    (unit) => {
      const html = unit.repeat(Math.ceil(SOURCE_HTML_MAX / unit.length));
      expect(timed(() => extractSourceText(html))).toBeLessThan(1000);
    },
  );

  it("HTML dài hơn mức tối đa bị cắt trước khi đọc", () => {
    const html = `<p>${"a ".repeat(SOURCE_HTML_MAX)}</p>`;
    expect(timed(() => extractSourceText(html))).toBeLessThan(2000);
  });

  it("JSON-LD lồng sâu hàng chục nghìn tầng không làm tràn ngăn xếp", () => {
    const depth = 60_000;
    const nested = "[".repeat(depth) + '"x"' + "]".repeat(depth);
    const html = `<script type="application/ld+json">{"@type":"JobPosting","description":${nested}}</script><p>${"Nội dung trang tuyển dụng kế toán. ".repeat(20)}</p>`;
    expect(() => extractSourceText(html)).not.toThrow();
    expect(extractSourceText(html).text).toContain("Nội dung trang tuyển dụng");
  });

  it("thẻ <main> thật vẫn được nhận: mở, có '>', rồi đóng", () => {
    const body = "Vị trí kế toán tổng hợp chịu trách nhiệm sổ sách. ".repeat(10);
    const html = `<nav>Menu rất dài của trang</nav><main class="x"><p>${body}</p></main><footer>Chân trang</footer>`;
    const { text } = extractSourceText(html);
    expect(text).toContain("kế toán tổng hợp");
    expect(text).not.toContain("Menu");
    expect(text).not.toContain("Chân trang");
  });
});

describe("isPublicAddress: dải bổ sung", () => {
  it.each(["168.63.129.16", "192.88.99.1", "3fff::1", "3fff:0fff::1"])("%s không phải địa chỉ công khai", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
  it.each(["8.8.8.8", "168.63.129.17", "192.88.100.1", "2606:4700:4700::1111", "3fff:1000::1"])("%s là địa chỉ công khai", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });
});

describe("nhận diện dòng có thông tin liên hệ hay định danh", () => {
  it("normalizeForScrub gom ký tự lạ về dạng thường", () => {
    expect(normalizeForScrub("hr\uff20congty.vn")).toBe("hr@congty.vn");
    expect(normalizeForScrub("hr&commat;congty.vn")).toBe("hr@congty.vn");
    expect(normalizeForScrub("09\u200b12\u00ad345")).toBe("0912345");
    expect(normalizeForScrub("0912\u2013345\u2011678")).toBe("0912-345-678");
    expect(normalizeForScrub(String.fromCodePoint(0xe0041) + "ok\u202e")).toBe("ok");
  });

  it("hasLongDigitRun: từ 8 chữ số trở lên kể cả khi viết cách, không bắt năm hay mức lương", () => {
    for (const line of ["0912 345 678", "+84 (0) 912 345 678", "0912/345/678", "1900 636 468", "STK 1234567890123"])
      expect(hasLongDigitRun(line), line).toBe(true);
    for (const line of ["Thành lập năm 2012", "Lương 12 - 18 triệu", "Tuyển 20 nhân viên", "Ngày 01/12/2026", "Từ 2020-2024"])
      expect(hasLongDigitRun(line), line).toBe(false);
  });

  it("HONORIFIC_NAME: kính ngữ + tên riêng, không bắt địa danh", () => {
    for (const line of ["Liên hệ chị Lan", "Ông Nguyễn Văn An phụ trách", "Mr. Minh", "(Bà Hoa) trưởng phòng"])
      expect(HONORIFIC_NAME.test(line), line).toBe(true);
    for (const line of ["Làm việc tại Bà Rịa - Vũng Tàu", "Tiếng Anh giao tiếp", "anh em đồng nghiệp thân thiện"])
      expect(HONORIFIC_NAME.test(line), line).toBe(false);
  });

  it("isContactLine bắt nhãn liên hệ / giấy tờ, bỏ qua dòng mô tả công việc", () => {
    for (const line of [
      "Email: hr@congty.vn",
      "Liên hệ: Nguyễn Văn An",
      "Địa chỉ: 12 Lê Lợi, Quận 1",
      "CCCD 012345678901",
      "hr(at)congty(dot)vn",
      "Giám đốc - Trần Văn B",
    ])
      expect(isContactLine(line), line).toBe(true);
    for (const line of [
      "Phụ trách sổ sách kế toán hằng tháng",
      "Lương từ 12 đến 18 triệu",
      "Làm việc tại Bà Rịa - Vũng Tàu",
      "Yêu cầu: tốt nghiệp đại học chuyên ngành kế toán",
    ])
      expect(isContactLine(line), line).toBe(false);
  });
});
