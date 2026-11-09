import type { NextConfig } from "next";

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
  // URL /mcp?key=... chứa khoá MCP - không in ra log request của Next
  logging: { incomingRequests: { ignore: [/^\/mcp(?:[/?]|$)/] } },
  // Chromium (playwright-core) và handlebars chạy phía server, không bundle
  serverExternalPackages: ["sharp", "playwright-core", "handlebars", "unpdf", "mammoth", "bullmq", "ioredis", "tesseract.js"],
};

export default nextConfig;
