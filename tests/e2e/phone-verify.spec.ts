import { expect, test, type Page } from "@playwright/test";
import { chooseRole, devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Xác minh số điện thoại cho ứng viên và cộng tác viên (đợt 4). Chỉ mở khi Admin bật công tắc VÀ Chính sách bảo mật đã
 * công bố từ 1.6.0 (PHONE_VERIFY_MIN_DOC_VERSION), nên hai nhóm test dưới đây loại trừ nhau và tự bỏ qua khi DB thử ở
 * trạng thái còn lại; logic hai nhánh còn được kiểm bằng unit test (tests/unit/phone-verify.test.ts,
 * src/server/verification/account-actions.test.ts). Mã OTP không lấy được từ trình duyệt (DB chỉ lưu mã băm), nên test
 * dừng ở bước nhập mã sai và kiểm tra thông báo lỗi.
 */

/** Số mới mỗi lần chạy: mỗi số chỉ nhận tối đa vài mã trong 24 giờ, dùng lại một số sẽ làm test hỏng từ lần chạy thứ ba. */
function uniquePhone() {
  return `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
}

async function signUpAsCandidate(page: Page) {
  await devLogin(page, uniqueEmail());
  await submitSignup(page);
  await chooseRole(page, "Ứng viên");
}

/** Xác minh đang đóng (công tắc tắt hoặc Chính sách chưa đủ mới)? */
async function phoneVerifyIsClosed(page: Page) {
  await page.goto("/app/xac-minh-sdt");
  await expect(page.getByRole("heading", { level: 1, name: "Xác minh số điện thoại" })).toBeVisible();
  return page.getByText("Xác minh số điện thoại chưa mở", { exact: true }).isVisible();
}

test.describe("Xác minh số điện thoại - đang đóng", () => {
  test("không đẩy người dùng sang bước xác minh, không có ô nhập số, Tài khoản không nhắc", async ({ page }) => {
    await signUpAsCandidate(page);
    test.skip(!(await phoneVerifyIsClosed(page)), "Xác minh số điện thoại đang mở");
    await expect(page.locator("#verify-phone")).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.goto("/app/tai-khoan");
    await expect(page.getByRole("heading", { level: 1, name: "Tài khoản của tôi" })).toBeVisible();
    await expect(page.locator('a[href="/app/xac-minh-sdt"]')).toHaveCount(0);
  });
});

test.describe("Xác minh số điện thoại - đang mở", () => {
  test("chọn vai trò xong được mời xác minh trước khảo sát; phải tích đồng ý mới gửi mã; bỏ qua được", async ({
    page,
  }) => {
    await signUpAsCandidate(page);
    const redirected = await page
      .waitForURL(/\/app\/xac-minh-sdt\?vai-tro=ung-vien&lan-dau=1$/, { timeout: 20_000 })
      .then(
        () => true,
        () => false,
      );
    if (!redirected) test.skip(await phoneVerifyIsClosed(page), "Xác minh số điện thoại đang đóng");
    await dismissCookieBanner(page);
    await expect(page.getByRole("heading", { level: 1, name: "Xác minh số điện thoại" })).toBeVisible();
    await expect(page.getByText("Bước này không bắt buộc")).toBeVisible();

    // ô đồng ý không tích sẵn; chưa tích thì chưa gửi được mã
    const consent = page.locator("#phone-consent");
    await expect(consent).not.toBeChecked();
    const send = page.getByRole("button", { name: "Gửi mã qua Zalo" });
    await page.fill("#verify-phone", "0912345678");
    await expect(send).toBeDisabled();
    await page.locator("label[for=phone-consent]").click();
    await expect(send).toBeEnabled();
    // số sai định dạng bị chặn ở máy chủ
    await page.fill("#verify-phone", "123");
    await send.click();
    await expect(page.locator("#verify-phone-hint")).toContainText("10 chữ số");

    // gửi mã (môi trường thử in mã ra console máy chủ nên luôn "gửi" được), nhập mã sai
    await page.fill("#verify-phone", uniquePhone());
    await send.click();
    await expect(page.locator("#phone-otp")).toBeVisible({ timeout: 30_000 });
    await page.fill("#phone-otp", "000000");
    await page.getByRole("button", { name: "Xác minh", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /Mã chưa đúng|hết hạn/ })).toBeVisible();

    // "Để sau": đi tiếp như chưa có bước này (chưa có hồ sơ CV thì sang nhập hồ sơ, hoặc khảo sát nếu đang mở)
    await page.getByRole("button", { name: "Đổi số khác" }).click();
    await page.getByRole("link", { name: "Để sau" }).click();
    await expect(page).not.toHaveURL(/xac-minh-sdt/, { timeout: 60_000 });

    // chưa xác minh: Tài khoản có thẻ mời xác minh
    await page.goto("/app/tai-khoan");
    await expect(page.locator('a[href="/app/xac-minh-sdt"]')).toHaveCount(1);
    await expect(page.getByText("Chưa xác minh. Mã gửi qua Zalo, bước này không bắt buộc.")).toBeVisible();
  });
});
