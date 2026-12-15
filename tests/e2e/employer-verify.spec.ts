import { expect, test, type Page } from "@playwright/test";
import { devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Xác minh doanh nghiệp (phía người đăng). Chỉ mở khi Chính sách bảo mật đã công bố từ 1.5.0 (EMPLOYER_MIN_DOC_VERSION),
 * nên hai nhóm test loại trừ nhau và tự bỏ qua khi DB thử ở trạng thái còn lại; logic hai nhánh còn được kiểm bằng unit
 * test (tests/unit/employer-actions.test.ts). Phía quản trị viên (hàng chờ, xác minh, duyệt tin) kiểm bằng
 * tests/unit/employer-review-action.test.ts và job-posting-admin-verify.test.ts.
 */

async function signUpAsEmployer(page: Page) {
  await devLogin(page, uniqueEmail());
  await submitSignup(page);
  await page.getByRole("button", { name: "Chọn Doanh nghiệp" }).click();
  await page.waitForURL(/\/app/, { timeout: 60_000, waitUntil: "commit" });
}

async function pick(page: Page, id: string, option?: string) {
  await page.locator(`#${id}`).click();
  await (option ? page.getByRole("option", { name: option }).first() : page.getByRole("option").first()).click();
}

/** Xác minh đang đóng (Chính sách bảo mật chưa đủ mới)? */
async function verificationIsClosed(page: Page) {
  await page.goto("/app/doanh-nghiep/xac-minh");
  await expect(page.getByRole("heading", { level: 1, name: "Xác minh doanh nghiệp" })).toBeVisible();
  return page.getByText("Xác minh chưa mở", { exact: false }).first().isVisible();
}

test.describe("Xác minh doanh nghiệp - đang đóng", () => {
  test("Chính sách chưa đủ mới thì không có form và không thêm được doanh nghiệp", async ({ page }) => {
    await signUpAsEmployer(page);
    test.skip(!(await verificationIsClosed(page)), "Chính sách bảo mật đã công bố từ 1.5.0 nên xác minh đang mở");
    await expect(page.getByRole("link", { name: "Thêm doanh nghiệp" })).toHaveCount(0);
    await page.goto("/app/doanh-nghiep/xac-minh/moi");
    await expect(page.getByText("đang được cập nhật")).toBeVisible();
    await expect(page.locator("#companyName")).toHaveCount(0);
  });
});

test.describe("Xác minh doanh nghiệp - đang mở", () => {
  test("lưu nháp, phải tích đủ bốn cam kết mới gửi được, rồi chờ xác minh", async ({ page }) => {
    await signUpAsEmployer(page);
    test.skip(await verificationIsClosed(page), "Chính sách bảo mật chưa công bố từ 1.5.0 nên xác minh đang đóng");
    await dismissCookieBanner(page);
    await expect(page.getByText("Bạn chưa có doanh nghiệp nào")).toBeVisible();

    await page.getByRole("link", { name: "Thêm doanh nghiệp" }).first().click();
    await expect(page).toHaveURL(/\/app\/doanh-nghiep\/xac-minh\/moi$/);
    const name = `Công ty Thử ${Date.now()}`;
    await page.fill("#companyName", name);
    await page.fill("#website", "https://vidu-thu.vn");
    await pick(page, "fieldSlug");
    await pick(page, "sizeBand", "10-49");
    await pick(page, "provinceSlug");
    await page.fill("#taxCode", "0312345678");
    await page.fill("#legalName", "CÔNG TY TNHH THỬ NGHIỆM");
    await page.fill("#hqAddress", "12 Nguyễn Huệ, Quận 1");
    await page.fill("#contactName", "Nguyễn Văn An");
    await page.fill("#contactTitle", "Trưởng phòng nhân sự");
    await page.fill("#contactEmail", "an@vidu-thu.vn");

    // Chưa tích cam kết: không gửi được, focus về ô cam kết đầu
    await page.getByRole("button", { name: "Gửi xác minh" }).click();
    await expect(page.locator("#commitments-error")).toContainText("bốn cam kết");
    await expect(page.locator("#commitAuthorized")).toBeFocused();

    // Lưu nháp: về danh sách, trạng thái "Chưa gửi xác minh"
    await page.getByRole("button", { name: "Lưu nháp" }).click();
    await expect(page).toHaveURL(/\/app\/doanh-nghiep\/xac-minh$/, { timeout: 60_000 });
    await expect(page.getByText(name)).toBeVisible();
    await expect(page.getByText("Chưa gửi xác minh").first()).toBeVisible();

    // Mở lại: tên công ty khoá, các ô đã lưu còn nguyên, ô cam kết bỏ trống
    await page.getByRole("link", { name: "Mở hồ sơ" }).first().click();
    await expect(page.locator("#companyName")).toHaveAttribute("readonly", "");
    await expect(page.locator("#contactEmail")).toHaveValue("an@vidu-thu.vn");
    await expect(page.locator("#commitAuthorized")).not.toBeChecked();

    for (const id of ["commitAuthorized", "commitNoFee", "commitDataProtection", "commitContact"])
      await page.locator(`#${id}`).click();
    await page.getByRole("button", { name: "Gửi xác minh" }).click();
    await expect(page).toHaveURL(/\/app\/doanh-nghiep\/xac-minh$/, { timeout: 60_000 });
    await expect(page.getByText("Chờ xác minh").first()).toBeVisible();

    // Trang tổng quan hiện trạng thái; form đăng tin nhắc rằng tin được duyệt sau khi xác minh
    await page.goto("/app/doanh-nghiep");
    await expect(page.getByText(name)).toBeVisible();
    await expect(page.getByText("Chờ xác minh").first()).toBeVisible();
  });
});
