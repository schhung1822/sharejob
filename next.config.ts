import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy cho trang HTML (không áp cho /api/** và /mcp - các route đó tự đặt header riêng,
 * vd /api/mau-cv/[id]/xem-truoc có CSP `sandbox` chặt hơn; header ở đây sẽ GHI ĐÈ header của route).
 *
 * Mức nền an toàn, không phá chức năng:
 * - script-src cần 'unsafe-inline' (Next chèn script inline `self.__next_f`, next-themes) và `https:` vì GTM
 *   (chỉ tải khi người dùng đồng ý cookie) có thể tải thẻ bên thứ ba do quản trị viên cấu hình trong GTM.
 *   Muốn chặt hơn (nonce + 'strict-dynamic') cần middleware sinh nonce và render động toàn bộ trang.
 * - iframe srcDoc (xem trước CV/email) kế thừa CSP này: cần style inline, ảnh/font https và data:.
 * - object-src 'none', base-uri 'self', frame-ancestors 'self' (chống clickjacking; iframe xem trước CV cùng gốc),
 *   form-action giới hạn về chính trang + Google (đăng nhập Google khi JS chưa tải xong: POST → 303 tới Google).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https:${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  `connect-src 'self' https:${isDev ? " ws: wss:" : ""}`,
  "frame-src 'self' https: blob:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  // HSTS chỉ có tác dụng qua HTTPS; không bật khi phát triển (localhost)
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // File JD (≤ 5MB) và ảnh đại diện gửi qua server action
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
    // Giữ trang đã xem/tải trước trong bộ nhớ trình duyệt 30 giây: quay lại, bấm menu đã rê chuột → hiện ngay.
    // Thao tác lưu (server action + revalidatePath / router.refresh) vẫn làm mới dữ liệu ngay.
    staleTimes: { dynamic: 30, static: 30 },
    optimizePackageImports: ["@hugeicons/core-free-icons", "@hugeicons/react"],
  },
  poweredByHeader: false,
  // Lint chạy khi phát triển / trước commit (pnpm lint). Từ Next 16 `next build` không còn chạy lint
  // (khoá `eslint` trong cấu hình đã bị gỡ); kiểm tra kiểu TypeScript vẫn chạy khi build.
  // URL /mcp?key=... chứa khoá MCP - không in ra log request của Next
  logging: { incomingRequests: { ignore: [/^\/mcp(?:[/?]|$)/] } },
  // Chromium (playwright-core) và handlebars chạy phía server, không bundle
  serverExternalPackages: [
    "sharp",
    "playwright-core",
    "handlebars",
    "unpdf",
    "mammoth",
    "bullmq",
    "ioredis",
    "tesseract.js",
  ],
  // Trang "Ứng viên" cũ của khu quản trị nay là "Người dùng" (chia theo vai trò)
  async redirects() {
    return [{ source: "/admin/ung-vien/:path*", destination: "/admin/nguoi-dung/:path*", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Mọi trang trừ /api/** và /mcp (route tự đặt CSP / Referrer-Policy: no-referrer)
        source: "/:path((?!api/|mcp(?:/|$)).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // Link báo cáo đối tác mang mã trên địa chỉ: không để lộ qua Referer khi bấm sang trang khác
      { source: "/bao-cao-doi-tac/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
