import { expect, test, type Page } from "@playwright/test";
import { chooseRole, devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Thư viện mẫu CV của ứng viên (/app/mau-cv): xem mẫu, lọc, chọn một mẫu rồi sang trang gửi JD với mẫu chọn sẵn.
 * Cần cơ sở dữ liệu đã chạy `pnpm db:seed` (có mẫu CV đang bật); không có mẫu nào thì bỏ qua phần cần mẫu.
 */

async function signUpAsCandidate(page: Page) {
  await devLogin(page, uniqueEmail("mau"));
  await submitSignup(page);
  await chooseRole(page, "Ứng viên");
}

test.describe("Thư viện mẫu CV", () => {
  test("lọc theo ô tìm, chọn mẫu thì trang gửi JD hiện mẫu đã chọn", async ({ page }) => {
    await signUpAsCandidate(page);
    await page.goto("/app/mau-cv");
    await dismissCookieBanner(page);
    await expect(page).toHaveURL(/\/app\/mau-cv/);
    await expect(page.getByRole("heading", { level: 1, name: "Thư viện mẫu CV" })).toBeVisible();

    const use = page.getByRole("link", { name: /Dùng mẫu này/ });
    test.skip((await use.count()) === 0, "Chưa có mẫu CV nào đang bật (chạy pnpm db:seed)");

    // Ô tìm không khớp mẫu nào → báo trống và có nút xoá bộ lọc
    await page.getByRole("searchbox", { name: "Tìm mẫu CV" }).fill("zzzkhongcomau");
    await expect(page.getByText("Không có mẫu phù hợp với bộ lọc này.")).toBeVisible();
    await page.getByRole("button", { name: "Xoá bộ lọc" }).click();
    await expect(page.getByText("Không có mẫu phù hợp với bộ lọc này.")).toHaveCount(0);

    // Xem lớn rồi dùng mẫu từ hộp xem trước
    await page
      .getByRole("button", { name: /^Xem lớn / })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("link", { name: /Dùng mẫu này/ }).click();

    await expect(page).toHaveURL(/\/app\/tao-cv\?mau=[A-Za-z0-9_-]+/);
    await expect(page.getByText("Mẫu đã chọn:")).toBeVisible();
    // Bỏ chọn thì quay về trang gửi JD bình thường
    await page.getByRole("link", { name: "Bỏ chọn" }).click();
    await expect(page).toHaveURL(/\/app\/tao-cv$/);
    await expect(page.getByText("Mẫu đã chọn:")).toHaveCount(0);
  });

  test("mã mẫu lạ trên đường dẫn chỉ hiện lời báo, vẫn gửi JD được", async ({ page }) => {
    await signUpAsCandidate(page);
    await page.goto("/app/tao-cv?mau=khong-co-mau-nay-dau");
    await expect(page.getByText("Mẫu CV này không còn khả dụng.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Tạo CV mới" })).toBeVisible();
  });

  test("người chưa đăng nhập bị chuyển về trang đăng nhập", async ({ page }) => {
    await page.goto("/app/mau-cv");
    await expect(page).toHaveURL(/\/dang-nhap/);
  });
});
