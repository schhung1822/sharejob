import { expect, type Page } from "@playwright/test";

/** Đăng nhập bằng form dev (AUTH_DEV_LOGIN=true). Trả về sau khi phiên đã được tạo. */
export async function devLogin(page: Page, email: string, name = "Người dùng thử") {
  await page.goto("/dang-nhap");
  await page.fill("#dev-email", email);
  await page.fill("#dev-name", name);
  await page.getByRole("button", { name: "Đăng nhập thử" }).click();
  await page.waitForURL(/\/(dang-ky\/hoan-tat|chon-vai-tro|app|admin)/, { timeout: 60_000, waitUntil: "commit" });
}

/** Hoàn tất đăng ký: tích 2 ô bắt buộc. Xong thì tài khoản ở trang chọn vai trò. */
export async function submitSignup(page: Page) {
  await expect(page.getByRole("heading", { name: "Hoàn tất đăng ký" })).toBeVisible();
  await page.locator("label[for=terms]").click();
  await page.locator("label[for=age]").click();
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await page.waitForURL(/\/chon-vai-tro/, { timeout: 60_000, waitUntil: "commit" });
}

/**
 * Chọn vai trò ở trang chọn vai trò: bấm thẻ rồi xác nhận (mỗi tài khoản một vai trò nên có bước xác nhận).
 * Cộng tác viên cần tích ô xác nhận đủ 18 tuổi trước khi gọi hàm này.
 */
export async function chooseRole(page: Page, label: "Ứng viên" | "Doanh nghiệp" | "Cộng tác viên") {
  await page.getByRole("button", { name: `Chọn ${label}` }).click();
  await page.getByRole("button", { name: "Xác nhận chọn" }).click();
  await page.waitForURL(/\/app/, { timeout: 60_000, waitUntil: "commit" });
}

/** Hoàn tất đăng ký rồi chọn vai trò ứng viên. */
export async function completeSignup(page: Page) {
  await submitSignup(page);
  await chooseRole(page, "Ứng viên");
}

/** Đóng banner cookie (cố định ở đáy màn hình, che các nút phía dưới). Không có banner thì bỏ qua. */
export async function dismissCookieBanner(page: Page) {
  await page
    .getByRole("button", { name: "Chỉ cần thiết" })
    .click({ timeout: 3_000 })
    .catch(() => {});
}

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@example.com`;
}
