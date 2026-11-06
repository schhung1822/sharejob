import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // File JD (≤ 5MB) và ảnh đại diện gửi qua server action
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  // Chromium (playwright-core) và handlebars chạy phía server, không bundle
  serverExternalPackages: ["sharp", "playwright-core", "handlebars", "unpdf", "mammoth", "bullmq", "ioredis"],
};

export default nextConfig;
