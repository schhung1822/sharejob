import { expect, test, type Page } from "@playwright/test";
import { chooseRole, devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Trang giới thiệu công ty (phía doanh nghiệp): tạo, soạn, lưu nháp, xem trước. Gửi duyệt chỉ mở khi Điều khoản và Chính
 * sách bảo mật đã công bố đủ phiên bản nên bước cuối tự rẽ nhánh theo DB thử. Duyệt và hiển thị công khai kiểm bằng
 * tests/unit/company-page-server.test.ts.
 */

const ABOUT = "Chúng tôi làm phần mềm quản lý bán hàng cho cửa hàng nhỏ. ".repeat(5).trim();

async function pick(page: Page, id: string, option: string) {
  await page.locator(`#${id}`).click();
  await page.getByRole("option", { name: option }).first().click();
}

async function writeRich(page: Page, id: string, text: string) {
  await page.locator(`#${id}`).click();
  await page.keyboard.insertText(text);
}

test("doanh nghiệp soạn trang công ty, lưu nháp rồi xem trước đúng như khách thấy", async ({ page }) => {
  await devLogin(page, uniqueEmail());
  await submitSignup(page);
  await chooseRole(page, "Doanh nghiệp");
  await dismissCookieBanner(page);

  await page.goto("/app/doanh-nghiep/trang-cong-ty");
  const name = `Công ty Thử ${Date.now()}`;
  await page.fill("#companyName", name);
  await page.getByRole("button", { name: "Bắt đầu soạn" }).click();
  await expect(page).toHaveURL(/\/app\/doanh-nghiep\/trang-cong-ty\/[a-z0-9]+$/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.fill("#tagline", "Phần mềm bán hàng cho cửa hàng nhỏ");
  await writeRich(page, "about", ABOUT);
  await writeRich(page, "culture", "Mỗi sáng cả nhóm họp nhanh 10 phút.");
  await page.getByRole("button", { name: "Thêm giá trị" }).click();
  await page.getByLabel("Giá trị 1", { exact: true }).fill("Nói thẳng");
  await page.getByLabel("Mô tả giá trị 1").fill("Góp ý trực tiếp, không nói sau lưng");
  await page.getByLabel("Thêm phúc lợi").click();
  await page.getByRole("option", { name: "Nghỉ phép" }).click();
  await page.getByLabel("Nghỉ phép", { exact: true }).fill("14 ngày mỗi năm");
  await page.getByRole("button", { name: "Thêm bước" }).click();
  await page.getByLabel("Bước 1", { exact: true }).fill("Gọi điện");
  await pick(page, "sizeBand", "10-49");

  // Đường dẫn mạng xã hội sai tên miền: báo ở đúng ô, chưa lưu
  await page.fill("#facebook", "https://facebook.com.lua-dao.vn/x");
  await page.getByRole("button", { name: "Lưu nháp" }).click();
  await expect(page.locator("#facebook-error")).toBeVisible();
  await expect(page.locator("#facebook")).toBeFocused();
  await page.fill("#facebook", "");

  await page.getByRole("button", { name: "Lưu và xem trước" }).click();
  await expect(page).toHaveURL(/xem-truoc$/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
  for (const text of ["Nói thẳng", "14 ngày mỗi năm", "Gọi điện", "Phần mềm bán hàng cho cửa hàng nhỏ"])
    await expect(page.getByText(text).first()).toBeVisible();

  // Bản nháp là việc riêng của người đăng: khách chưa thấy gì
  await page.getByRole("link", { name: "Về trang soạn" }).click();
  await expect(page.locator("#tagline")).toHaveValue("Phần mềm bán hàng cho cửa hàng nhỏ");
  const submit = page.getByRole("button", { name: "Gửi duyệt" });
  if (!(await submit.isVisible())) {
    await expect(page.getByText("Gửi duyệt chưa mở")).toBeVisible();
    return;
  }
  // Thiếu lĩnh vực và ô đồng ý thì chưa gửi được
  await submit.click();
  await expect(page.locator("#fieldSlug-error")).toBeVisible();
  await expect(page.locator("#publicConsent-error")).toBeVisible();
  await pick(page, "fieldSlug", "IT - Phần mềm");
  await page.locator("#confirmed").click();
  await page.locator("#publicConsent").click();
  await submit.click();
  await expect(page).toHaveURL(/\/app\/doanh-nghiep\/trang-cong-ty$/, { timeout: 60_000 });
  await expect(page.getByText("Chờ duyệt").first()).toBeVisible();
});
