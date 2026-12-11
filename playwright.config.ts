import { defineConfig, devices } from "@playwright/test";

/**
 * E2E: dùng dev server sẵn có ở :3000 (AUTH_DEV_LOGIN=true) hoặc tự khởi động.
 * Test trang việc làm viết theo dữ liệu minh hoạ: server phải chạy với JOBS_SAMPLE=1 (tự khởi động thì đã có sẵn;
 * dùng server đang chạy thì bạn đặt biến này khi chạy `pnpm dev`).
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm dev",
    env: { JOBS_SAMPLE: "1" },
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
