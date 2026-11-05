import { expect, test } from "@playwright/test";
import { completeSignup, devLogin, uniqueEmail } from "./helpers";

test.describe("Đăng ký & đồng ý điều khoản", () => {
  test("trang chủ và các trang chính sách hiển thị", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const path of ["/dieu-khoan", "/bao-mat", "/cookie", "/chinh-sach-ai", "/chinh-sach-nhan-tin"]) {
      await page.goto(path);
      await expect(page.locator("article h1")).toBeVisible();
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
    // ô marketing không được tích sẵn
    await expect(page.locator("#m-email")).toHaveAttribute("data-state", "unchecked");
    await expect(page.locator("#m-zns")).toHaveAttribute("data-state", "unchecked");
  });

  test("tạo tài khoản sau khi đồng ý và vào khu ứng viên", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await completeSignup(page);
    await expect(page).toHaveURL(/\/app/);
  });

  test("người chưa đăng nhập bị chuyển về trang đăng nhập", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/dang-nhap/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/dang-nhap/);
  });
});
