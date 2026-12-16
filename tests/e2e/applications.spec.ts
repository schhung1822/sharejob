import { expect, test } from "@playwright/test";

/**
 * Ứng tuyển qua sharejob.vn (cách ứng tuyển duy nhất) - phần không cần đăng nhập.
 * Luồng nộp hồ sơ đầy đủ (đăng nhập, chọn CV, đồng ý, nộp, xem lại, rút) chưa có e2e: cần một tin đã duyệt của doanh nghiệp
 * đã xác minh, Điều khoản và Chính sách bảo mật đã công bố từ 1.4.0 và một CV đã tạo xong - xem tests/unit/job-apply-*.test.ts
 * cho phần logic. Khi bật tính năng cho người dùng thật thì bổ sung e2e có đăng nhập bằng devLogin.
 */
test.describe("Ứng tuyển qua sharejob.vn", () => {
  test("tin nhập sẵn chưa nhận hồ sơ: không có nút Ứng tuyển, có ghi chú nói rõ, không còn email hay đường dẫn riêng", async ({
    page,
  }) => {
    await page.goto("/viec-lam");
    await page.getByRole("article").first().getByRole("link").first().click();
    await expect(page).toHaveURL(/\/viec-lam\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ứng tuyển qua sharejob.vn" })).toHaveCount(0);
    await expect(page.getByText("Tin này chưa nhận hồ sơ trên sharejob.vn.").first()).toBeVisible();
    // Chỉ còn email của sharejob.vn (hỗ trợ, báo cáo tin), không có email của doanh nghiệp
    await expect(page.locator('a[href^="mailto:"]:not([href*="sharejob.vn"])')).toHaveCount(0);
  });

  test("trang nộp hồ sơ và trang Việc đã ứng tuyển yêu cầu đăng nhập", async ({ page }) => {
    await page.goto("/app/ung-tuyen/ke-toan-abc12345");
    await expect(page).toHaveURL(/\/dang-nhap/);
    await page.goto("/app/ung-tuyen");
    await expect(page).toHaveURL(/\/dang-nhap/);
  });

  test("tải bản CV đã gửi cần đăng nhập", async ({ request }) => {
    const res = await request.get("/api/ung-tuyen/cmapp0000000000000000001/pdf");
    expect(res.status()).toBe(401);
  });

  test("link đăng nhập rồi quay lại trang nộp hồ sơ chỉ nhận đúng dạng đường dẫn", async ({ request }) => {
    const go = async (den: string) =>
      (await request.get(`/tiep-tuc?den=${encodeURIComponent(den)}`, { maxRedirects: 0 })).headers()["location"];
    expect(await go("/app/ung-tuyen/ke-toan-abc12345")).toBe("/app/ung-tuyen/ke-toan-abc12345");
    // Đích lạ hoặc thoát thư mục thì về /app
    expect(await go("/app/ung-tuyen/../../admin")).toBe("/app");
    expect(await go("https://vidu.vn")).toBe("/app");
  });
});
