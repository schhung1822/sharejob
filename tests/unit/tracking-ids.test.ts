import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { activeTrackingIds, isTrackingId, maskTrackingId, pickTrackingId } from "@/lib/tracking-ids";
import { choiceNeedsRefresh } from "@/components/tracking/consent";
import {
  CONSENT_SCOPE,
  CONVERSION_EVENTS,
  JOB_EVENTS_MIN_COOKIE_VERSION,
  JOB_EVENTS_MIN_PRIVACY_VERSION,
  TRACK_EVENTS,
  isExcludedPath,
  isGatedEvent,
  parseConsent,
  parseConsentScope,
  serializeConsent,
} from "@/server/tracking/events";

const getPublishedDoc = vi.fn();
vi.mock("@/server/legal", () => ({ getPublishedDoc: (...a: unknown[]) => getPublishedDoc(...a) }));

const GA4_SNIPPET = `<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-AB12CD34EF');
</script>`;

const GTM_SNIPPET = `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-K7XW2PQ');</script>`;

const META_SNIPPET = `<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};n.version='2.0';}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '1234567890123456');
fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" src="https://www.facebook.com/tr?id=1234567890123456&ev=PageView&noscript=1"/></noscript>`;

const TIKTOK_SNIPPET = `<script>
!function (w, d, t) {
  w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];
  ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js"};
  ttq.load('CABCDE12345FGHIJ6789');
  ttq.page();
}(window, document, 'ttq');
</script>`;

describe("mã kết nối đo lường - rút mã từ thứ quản trị viên dán", () => {
  it("lấy đúng mã từ đoạn mã nhúng của từng nền tảng", () => {
    expect(pickTrackingId("ga4", GA4_SNIPPET)).toBe("G-AB12CD34EF");
    expect(pickTrackingId("gtm", GTM_SNIPPET)).toBe("GTM-K7XW2PQ");
    expect(pickTrackingId("meta", META_SNIPPET)).toBe("1234567890123456");
    expect(pickTrackingId("tiktok", TIKTOK_SNIPPET)).toBe("CABCDE12345FGHIJ6789");
  });

  it("đoạn noscript của Meta (không có fbq init) vẫn cho ra mã", () => {
    expect(pickTrackingId("meta", '<img src="https://www.facebook.com/tr?id=998877665544&ev=PageView" />')).toBe(
      "998877665544",
    );
  });

  it("mã gõ tay: bỏ khoảng trắng, viết hoa, Meta chỉ giữ chữ số", () => {
    expect(pickTrackingId("ga4", " g-ab12cd34ef ")).toBe("G-AB12CD34EF");
    expect(pickTrackingId("gtm", "gtm-k7xw2pq")).toBe("GTM-K7XW2PQ");
    expect(pickTrackingId("meta", "1234 5678 9012")).toBe("123456789012");
    expect(pickTrackingId("tiktok", "cabcde12345fghij6789")).toBe("CABCDE12345FGHIJ6789");
  });

  it("đang gõ dở thì giữ nguyên phần đã gõ, không tự bịa mã", () => {
    expect(pickTrackingId("ga4", "G-AB")).toBe("G-AB");
    expect(isTrackingId("ga4", "G-AB")).toBe(false);
    expect(pickTrackingId("meta", "12")).toBe("12");
  });

  it("đoạn dài không có mã thì trả rỗng, không ghép bừa chữ số trong đoạn mã", () => {
    expect(pickTrackingId("meta", "<script>var a = 12; var b = 3456; console.log(a + b + 78901234);</script>")).toBe(
      "",
    );
    // Dán nhầm đoạn mã của nền tảng khác
    expect(pickTrackingId("ga4", GTM_SNIPPET)).toBe("");
    expect(pickTrackingId("gtm", GA4_SNIPPET)).toBe("");
    expect(pickTrackingId("tiktok", META_SNIPPET)).toBe("");
  });

  it("mã Universal Analytics cũ (UA-...) không được nhận là GA4", () => {
    expect(isTrackingId("ga4", pickTrackingId("ga4", "UA-12345678-1"))).toBe(false);
  });

  it("đầu vào rất dài không làm treo", () => {
    const started = Date.now();
    const huge = `${"fbq( ".repeat(200_000)}'init'`;
    expect(pickTrackingId("meta", huge)).toBe("");
    expect(pickTrackingId("ga4", "G-".repeat(500_000))).toBe("");
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("che mã khi chỉ cần cho biết đã có mã", () => {
    expect(maskTrackingId("G-AB12CD34EF")).toBe("G-••••34EF");
    expect(maskTrackingId("G-AB")).toBe("G-AB");
  });
});

describe("mã nào thật sự được gắn lên trang", () => {
  const off = {
    ga4Enabled: false,
    ga4Id: "",
    gtmEnabled: false,
    gtmId: "",
    metaEnabled: false,
    metaPixelId: "",
    tiktokEnabled: false,
    tiktokPixelId: "",
  };

  it("mặc định không gắn gì", () => {
    expect(activeTrackingIds(off)).toEqual({ ga4Id: null, gtmId: null, metaPixelId: null, tiktokPixelId: null });
  });

  it("phải bật VÀ đúng định dạng", () => {
    expect(activeTrackingIds({ ...off, ga4Id: "G-AB12CD34EF" }).ga4Id).toBeNull();
    expect(activeTrackingIds({ ...off, ga4Enabled: true, ga4Id: "UA-1234-1" }).ga4Id).toBeNull();
    expect(activeTrackingIds({ ...off, ga4Enabled: true, ga4Id: "G-AB12CD34EF" }).ga4Id).toBe("G-AB12CD34EF");
    expect(activeTrackingIds({ ...off, metaEnabled: true, metaPixelId: "12" }).metaPixelId).toBeNull();
    expect(
      activeTrackingIds({ ...off, tiktokEnabled: true, tiktokPixelId: "CABCDE12345FGHIJ6789" }).tiktokPixelId,
    ).toBe("CABCDE12345FGHIJ6789");
  });

  it("GA4 trực tiếp và GTM không chạy cùng lúc: GTM được giữ", () => {
    const both = activeTrackingIds({
      ...off,
      ga4Enabled: true,
      ga4Id: "G-AB12CD34EF",
      gtmEnabled: true,
      gtmId: "GTM-K7XW2PQ",
    });
    expect(both).toMatchObject({ gtmId: "GTM-K7XW2PQ", ga4Id: null });
  });
});

describe("sự kiện của trang việc làm có cổng chính sách", () => {
  // Có ngoặc nhọn: hook trả về hàm thì vitest coi là hàm dọn dẹp và gọi lại sau mỗi test
  beforeEach(() => {
    getPublishedDoc.mockReset();
  });
  const publish = (cookie: string | null, privacy: string | null) =>
    getPublishedDoc.mockImplementation(async (type: string) => {
      const version = type === "COOKIE" ? cookie : type === "PRIVACY" ? privacy : null;
      return version ? { version } : null;
    });

  it("nộp hồ sơ và gửi tin là sự kiện chuyển đổi, có cổng; sự kiện cũ thì không", () => {
    expect(CONVERSION_EVENTS).toEqual(expect.arrayContaining(["application_submitted", "job_posting_submitted"]));
    expect(isGatedEvent("application_submitted")).toBe(true);
    expect(isGatedEvent("job_posting_submitted")).toBe(true);
    for (const name of ["sign_up", "profile_completed", "jd_submitted", "cv_created", "cv_downloaded"] as const)
      expect(isGatedEvent(name)).toBe(false);
    // Tên sự kiện gửi sang GA4 / GTM phải đúng quy tắc đặt tên của GA4
    for (const name of Object.keys(TRACK_EVENTS)) expect(name).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });

  it("cổng cần CẢ Chính sách cookie và Chính sách bảo mật đã công bố đủ mới", async () => {
    const { canShareEvent, loadJobEventsGate } = await import("@/server/tracking/gate");
    publish(null, null);
    expect(await canShareEvent("application_submitted", CONSENT_SCOPE)).toBe(false);
    publish("1.2.0", JOB_EVENTS_MIN_PRIVACY_VERSION);
    expect(await canShareEvent("application_submitted", CONSENT_SCOPE)).toBe(false);
    publish(JOB_EVENTS_MIN_COOKIE_VERSION, "2.2.0");
    expect(await canShareEvent("job_posting_submitted", CONSENT_SCOPE)).toBe(false);
    publish(JOB_EVENTS_MIN_COOKIE_VERSION, JOB_EVENTS_MIN_PRIVACY_VERSION);
    expect(await canShareEvent("application_submitted", CONSENT_SCOPE)).toBe(true);
    expect(await loadJobEventsGate()).toEqual({
      open: true,
      cookieVersion: JOB_EVENTS_MIN_COOKIE_VERSION,
      privacyVersion: JOB_EVENTS_MIN_PRIVACY_VERSION,
    });
  });

  it("lựa chọn cookie lưu trước khi hộp cookie nêu sự kiện mới thì không bao phủ chúng", async () => {
    const { canShareEvent } = await import("@/server/tracking/gate");
    publish(JOB_EVENTS_MIN_COOKIE_VERSION, JOB_EVENTS_MIN_PRIVACY_VERSION);
    expect(await canShareEvent("application_submitted", 1)).toBe(false);
    expect(await canShareEvent("application_submitted", CONSENT_SCOPE)).toBe(true);
    // Sự kiện cũ dùng được lựa chọn cũ
    expect(await canShareEvent("sign_up", 1)).toBe(true);
  });

  it("không đọc được văn bản thì coi như đóng; sự kiện cũ không phụ thuộc cổng", async () => {
    const { canShareEvent } = await import("@/server/tracking/gate");
    getPublishedDoc.mockRejectedValue(new Error("db"));
    expect(await canShareEvent("application_submitted", CONSENT_SCOPE)).toBe(false);
    expect(await canShareEvent("sign_up", 1)).toBe(true);
  });

  it("phạm vi ghi trong cookie: đọc, ghi, tương thích với cookie cũ", () => {
    expect(serializeConsent({ analytics: true, marketing: false })).toBe("necessary|analytics");
    expect(serializeConsent({ analytics: true, marketing: true }, 2)).toBe("necessary|analytics|marketing|s2");
    expect(parseConsentScope("necessary|analytics|marketing")).toBe(1);
    expect(parseConsentScope(encodeURIComponent("necessary|marketing|s2"))).toBe(2);
    expect(parseConsentScope(undefined)).toBe(1);
    // Bộ đọc nhóm đồng ý bỏ qua token phạm vi
    expect(parseConsent("necessary|analytics|s2")).toEqual({ analytics: true, marketing: false });
  });

  it("hộp cookie chỉ hỏi lại người đang bật Phân tích hoặc Quảng cáo với phạm vi cũ", () => {
    const choice = (analytics: boolean, marketing: boolean, scope: number) => ({
      necessary: true as const,
      analytics,
      marketing,
      at: "2026-12-01T00:00:00.000Z",
      scope,
    });
    expect(choiceNeedsRefresh(null, 2)).toBe(false);
    expect(choiceNeedsRefresh(choice(false, false, 1), 2)).toBe(false);
    expect(choiceNeedsRefresh(choice(true, false, 1), 2)).toBe(true);
    expect(choiceNeedsRefresh(choice(false, true, 1), 2)).toBe(true);
    expect(choiceNeedsRefresh(choice(true, true, 2), 2)).toBe(false);
    // Văn bản chưa công bố (máy chủ cấp phạm vi 1): không hỏi lại ai
    expect(choiceNeedsRefresh(choice(true, true, 1), 1)).toBe(false);
  });

  it("hai văn bản trong repo đã nêu hai sự kiện và đủ phiên bản để mở cổng", () => {
    const cookie = readFileSync("docs/legal/cookie-policy.md", "utf8");
    const privacy = readFileSync("docs/legal/privacy-policy.md", "utf8");
    // Bản trong repo phải từ mức tối thiểu trở lên (văn bản còn được tăng phiên bản cho tính năng khác)
    const versionOf = (doc: string) => /^version: (\d+\.\d+\.\d+)\r?$/m.exec(doc)?.[1] ?? "0.0.0";
    expect(isDocVersionAtLeast(versionOf(cookie), JOB_EVENTS_MIN_COOKIE_VERSION)).toBe(true);
    expect(isDocVersionAtLeast(versionOf(privacy), JOB_EVENTS_MIN_PRIVACY_VERSION)).toBe(true);
    for (const doc of [cookie, privacy]) {
      expect(doc).toContain("nộp hồ sơ ứng tuyển");
      expect(doc).toContain("gửi tin tuyển dụng");
      expect(doc).toContain("Google Analytics 4");
    }
  });

  it("trang huỷ đăng ký (có mã người nhận trên URL) và khu quản trị bị loại khỏi mọi công cụ đo", () => {
    expect(isExcludedPath("/huy-dang-ky")).toBe(true);
    expect(isExcludedPath("/admin/theo-doi")).toBe(true);
    expect(isExcludedPath("/viec-lam")).toBe(false);
    expect(isExcludedPath("/app/ung-tuyen")).toBe(false);
  });
});

describe("đường gửi sự kiện ra bên thứ ba", () => {
  const read = (p: string) => readFileSync(p, "utf8");

  it("forwardAdsEvent kiểm tra cổng và phạm vi đồng ý trước khi đọc token và gọi Meta / TikTok", () => {
    const src = read("src/server/tracking/server-events.ts");
    const body = src.slice(src.indexOf("export async function forwardAdsEvent"));
    const gate = body.indexOf("canShareEvent(name, ctx.consentScope ?? 1)");
    expect(gate).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(body.indexOf("getServerSecrets()"));
  });

  it("sự kiện có cổng không kèm định danh đã băm và không mang URL của trang", () => {
    const src = read("src/server/tracking/server-events.ts");
    expect(src).toContain("&& !gated");
    expect(src).toContain("gated ? genericUrl(ctx.url, opts.path) : stripUrlForAds(ctx.url)");
    expect(src).toMatch(/referrer: gated \? null : /);
  });

  it("hai luồng mới ghi đường dẫn chung (không có đường dẫn của tin) và chỉ trả mã sự kiện qua trackSharedEvent", () => {
    for (const [file, name, path] of [
      ["src/server/jobapply/actions.ts", "application_submitted", "/app/ung-tuyen"],
      ["src/server/jobposting/actions.ts", "job_posting_submitted", "/app/tin-tuyen-dung"],
    ] as const) {
      const src = read(file).replace(/\s+/g, " ");
      expect(src).toContain(`trackSharedEvent("${name}", { userId: viewer.id, path: "${path}" })`);
      expect(src).not.toContain(`trackServerEvent("${name}"`);
    }
    // Trình duyệt bắn pixel sau khi đã rời trang mang đường dẫn của tin
    expect(read("src/app/app/ung-tuyen/[slug]/apply-form.tsx")).toContain(
      'firePixelsAt("/app/ung-tuyen", "application_submitted"',
    );
    expect(read("src/app/app/tin-tuyen-dung/posting-form.tsx")).toContain(
      'firePixelsAt("/app/tin-tuyen-dung", "job_posting_submitted"',
    );
  });

  it("GA4 chỉ tải khi đồng ý Phân tích, không tải ở trang bị loại trừ, không nhận tín hiệu quảng cáo", () => {
    const src = read("src/components/tracking/tracking-scripts.tsx");
    const effect = src.slice(src.indexOf("const id = config.ga4Id;")).slice(0, 500);
    expect(effect).toContain("if (!id || !consent?.analytics) return;");
    expect(effect).toContain("!excluded && !loaded.current.ga4");
    // Rút đồng ý Phân tích sau khi GA4 đã tải thì tải lại trang để gỡ script
    expect(src).toContain("(L.ga4 && !consent.analytics)");
    expect(src).toContain("allow_google_signals: false");
    expect(src).toContain("allow_ad_personalization_signals: false");
    expect(src).toContain("consent.marketing && !config.ga4Id");
  });

  it("không công cụ nào được tải khi đang ở trang bị loại trừ; Meta Pixel tắt tự cấu hình trước khi init", () => {
    const src = read("src/components/tracking/tracking-scripts.tsx");
    const stop = src.indexOf("if (excluded) return;");
    expect(stop).toBeGreaterThan(-1);
    expect(stop).toBeLessThan(src.indexOf("loadGtm(config.gtmId)"));
    const auto = src.indexOf('"set", "autoConfig", false, pixelId');
    expect(auto).toBeGreaterThan(-1);
    expect(auto).toBeLessThan(src.indexOf('("init", pixelId)'));
  });

  it("form Admin không lưu hay chạy đoạn mã được dán: chỉ mã định danh đi qua pickTrackingId", () => {
    const src = read("src/server/tracking/actions.ts");
    expect(src).toContain("pickTrackingId(kind, raw)");
    for (const p of ["src/components/tracking/tracking-scripts.tsx", "src/app/admin/theo-doi/tracking-form.tsx"])
      expect(read(p)).not.toContain("dangerouslySetInnerHTML");
  });
});
