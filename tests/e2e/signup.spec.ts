import { expect, test } from "@playwright/test";
import { completeSignup, devLogin, submitSignup, uniqueEmail } from "./helpers";

test.describe("Đăng ký & đồng ý điều khoản", () => {
  test("trang chủ và các trang chính sách hiển thị", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const path of ["/dieu-khoan", "/bao-mat", "/cookie", "/chinh-sach-ai", "/chinh-sach-nhan-tin"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("article")).toBeVisible();
    }
  });

  test("không tạo được tài khoản khi chưa tích ô bắt buộc", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await expect(page).toHaveURL(/dang-ky\/hoan-tat/);
    const submit = page.getByRole("button", { name: "Tạo tài khoản" });
    await expect(submit).toBeDisabled();
    await page.locator("label[for=terms]").click();
    await expect(submit).toBeDisabled();
    await page.locator("label[for=age]").click();
    await expect(submit).toBeEnabled();
    // chỉ còn 2 ô; nhận tin nằm trong Điều khoản (mục 7.2), huỷ được tại Tài khoản › Thông báo
    await expect(page.getByRole("checkbox")).toHaveCount(2);
  });

  test("tạo tài khoản sau khi đồng ý và vào khu ứng viên", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await completeSignup(page);
    await expect(page).toHaveURL(/\/app/);
  });

  test("mỗi vai trò có khu riêng, vào khu chưa có vai trò thì được mời thêm", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await submitSignup(page);
    // cộng tác viên phải tự xác nhận đủ 18 tuổi: bấm khi chưa tích thì báo lỗi tại ô đó, không đổi trang
    await page.getByRole("button", { name: "Chọn Cộng tác viên" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "đủ 18 tuổi" })).toBeVisible();
    await expect(page).toHaveURL(/\/chon-vai-tro$/);
    await page.getByRole("button", { name: "Chọn Doanh nghiệp" }).click();
    await expect(page).toHaveURL(/\/app\/doanh-nghiep$/);

    await page.goto("/app/cv");
    await expect(page).toHaveURL(/\/chon-vai-tro\?vai-tro=ung-vien$/);
    await page.getByRole("button", { name: "Chọn Ứng viên" }).click();
    // ứng viên mới chưa có hồ sơ thì điền hồ sơ trước, sau đó mới vào được các trang của khu
    await expect(page).toHaveURL(/\/app\/ho-so\?lan-dau=1$/);
    await page.goto("/app/cv");
    await expect(page).toHaveURL(/\/app\/cv$/);

    // vào khu chưa có vai trò thì được mời thêm; việc thêm vai trò cộng tác viên cần Điều khoản 1.5.0 đã công bố nên
    // phần đó kiểm bằng unit test (tests/unit/account-role-actions.test.ts), không phụ thuộc văn bản đang công bố ở DB thử
    await page.goto("/app/cong-tac-vien");
    await expect(page).toHaveURL(/\/chon-vai-tro\?vai-tro=cong-tac-vien$/);
    await expect(page.locator("label[for=confirm-adult]")).toBeVisible();
  });

  test("người chưa đăng nhập bị chuyển về trang đăng nhập", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/dang-nhap/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/dang-nhap\/quan-tri/);
  });
});
