import { expect, test } from "@playwright/test";
import { chooseRole, completeSignup, devLogin, submitSignup, uniqueEmail } from "./helpers";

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

  test("tự đăng ký một vai trò: chọn xong không tự thêm được, muốn mở thêm hoặc đổi phải liên hệ sharejob.vn", async ({
    page,
  }) => {
    await devLogin(page, uniqueEmail());
    await submitSignup(page);
    // cộng tác viên phải tự xác nhận đủ 18 tuổi: bấm khi chưa tích thì báo lỗi tại ô đó, không đổi trang
    await page.getByRole("button", { name: "Chọn Cộng tác viên" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "đủ 18 tuổi" })).toBeVisible();
    await expect(page).toHaveURL(/\/chon-vai-tro$/);
    // chọn vai trò có bước xác nhận: huỷ thì chưa có vai trò nào
    await page.getByRole("button", { name: "Chọn Doanh nghiệp" }).click();
    await expect(page.getByRole("dialog")).toContainText("Muốn mở thêm hoặc đổi vai trò sau này, bạn cần liên hệ sharejob.vn");
    await page.getByRole("button", { name: "Huỷ" }).click();
    await expect(page).toHaveURL(/\/chon-vai-tro$/);
    await chooseRole(page, "Doanh nghiệp");
    await expect(page).toHaveURL(/\/app\/doanh-nghiep$/);

    // vào khu của vai trò khác: không được mời chọn thêm, chỉ được giải thích và dẫn về khu của mình
    await page.goto("/app/cv");
    await expect(page).toHaveURL(/\/chon-vai-tro\?vai-tro=ung-vien$/);
    await expect(page.getByRole("heading", { name: "Tài khoản của bạn là doanh nghiệp" })).toBeVisible();
    await expect(page.getByText("Mỗi tài khoản tự đăng ký một vai trò")).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Chọn|Thêm vai trò) / })).toHaveCount(0);
    // trang chọn vai trò mở trực tiếp cũng vậy
    await page.goto("/chon-vai-tro");
    await expect(page.getByRole("heading", { name: "Tài khoản của bạn là doanh nghiệp" })).toBeVisible();
    await page.getByRole("link", { name: /Vào khu doanh nghiệp/ }).click();
    await expect(page).toHaveURL(/\/app\/doanh-nghiep$/);
    // trang Tài khoản không có nút thêm vai trò (chưa được mở thêm), chỉ có lời nhắc liên hệ sharejob.vn
    await page.goto("/app/tai-khoan");
    await expect(page.getByRole("link", { name: "Thêm vai trò" })).toHaveCount(0);
    await expect(page.getByText("Muốn mở thêm hoặc đổi vai trò, bạn liên hệ sharejob.vn")).toBeVisible();
  });

  test("người chưa đăng nhập bị chuyển về trang đăng nhập", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/dang-nhap/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/dang-nhap\/quan-tri/);
  });
});
