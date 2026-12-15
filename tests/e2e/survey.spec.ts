import { expect, test, type Page } from "@playwright/test";
import { devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Khảo sát theo vai trò. Khảo sát chỉ mở khi Chính sách bảo mật đã công bố từ 1.5.0 (SURVEY_MIN_DOC_VERSION), nên hai nhóm
 * test dưới đây loại trừ nhau và tự bỏ qua khi DB thử ở trạng thái còn lại; logic hai nhánh còn được kiểm bằng unit test
 * (tests/unit/survey-actions.test.ts).
 */

async function signUpAsCandidate(page: Page) {
  await devLogin(page, uniqueEmail());
  await submitSignup(page);
  await page.getByRole("button", { name: "Chọn Ứng viên" }).click();
  await page.waitForURL(/\/app/, { timeout: 60_000, waitUntil: "commit" });
}

/** Khảo sát đang đóng (Chính sách bảo mật chưa đủ mới)? Xem ở trang khảo sát của khu ứng viên. */
async function surveyIsClosed(page: Page) {
  await page.goto("/app/khao-sat");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return page.getByText("Khảo sát chưa mở", { exact: true }).isVisible();
}

test.describe("Khảo sát theo vai trò - đang đóng", () => {
  test("Chính sách chưa đủ mới thì không đẩy người dùng vào khảo sát và không nhắc", async ({ page }) => {
    await signUpAsCandidate(page);
    test.skip(!(await surveyIsClosed(page)), "Chính sách bảo mật đã công bố từ 1.5.0 nên khảo sát đang mở");
    await expect(page.getByText("Chính sách bảo mật đang được cập nhật")).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.goto("/app");
    await expect(page.getByText("Trả lời khảo sát")).toHaveCount(0);
  });
});

test.describe("Khảo sát theo vai trò - đang mở", () => {
  test("ứng viên phải tích ô đồng ý mới lưu được, xem việc phù hợp, sửa không phải đồng ý lại, xoá được", async ({
    page,
  }) => {
    await signUpAsCandidate(page);
    // Khảo sát đang mở: chọn vai trò xong được đưa thẳng sang khảo sát (lan-dau=1), như luồng đăng ký
    const redirected = await page.waitForURL(/\/app\/khao-sat\?lan-dau=1$/, { timeout: 20_000 }).then(
      () => true,
      () => false,
    );
    if (!redirected)
      test.skip(await surveyIsClosed(page), "Chính sách bảo mật chưa công bố từ 1.5.0 nên khảo sát đang đóng");
    await expect(page).toHaveURL(/\/app\/khao-sat\?lan-dau=1$/);
    await dismissCookieBanner(page);

    // trả lời các câu bắt buộc: câu chọn một lấy đáp án đầu, câu chọn nhiều lấy ô đầu (check() không bật lại ô đã chọn,
    // vì khung các câu hỏi cũng là một "group" chứa cả những ô này)
    const radios = page.getByRole("radiogroup");
    for (let i = 0; i < (await radios.count()); i++) await radios.nth(i).getByRole("radio").first().check();
    const groups = page.getByRole("group");
    for (let i = 0; i < (await groups.count()); i++) {
      const first = groups.nth(i).getByRole("checkbox").first();
      if ((await first.count()) > 0) await first.check();
    }

    const save = page.getByRole("button", { name: /Lưu câu trả lời/ });
    await expect(save).toBeDisabled();
    await page.locator("label[for=survey-consent]").click();
    await expect(save).toBeEnabled();
    await save.click();
    // chưa có hồ sơ CV thì đi tiếp sang nhập hồ sơ, như luồng đăng ký
    await expect(page).toHaveURL(/\/app\/ho-so\?lan-dau=1$/, { timeout: 60_000 });

    // mở lại: đã đồng ý với đúng nội dung này nên không hỏi lại, vẫn sửa và lưu được
    await page.goto("/app/khao-sat");
    await expect(page.locator("#survey-consent")).toHaveCount(0);
    await expect(page.getByText("Bạn đã đồng ý với nội dung này trước đó")).toBeVisible();
    await page.getByRole("button", { name: "Lưu thay đổi" }).click();
    await expect(page).toHaveURL(/\/app$/, { timeout: 60_000 });

    await page.goto("/app/viec-phu-hop");
    await expect(page.getByRole("heading", { level: 1, name: "Việc phù hợp" })).toBeVisible();
    await expect(page.getByText("Tiêu chí của bạn")).toBeVisible();

    // quyền dữ liệu: xoá câu trả lời (rút đồng ý) thì lần sau phải đồng ý lại
    await page.goto("/app/quyen-du-lieu");
    const row = page.locator("li[id^=khao-sat-]");
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: "Xoá câu trả lời" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Xoá câu trả lời" }).click();
    await expect(page.locator("li[id^=khao-sat-]")).toHaveCount(0);
    await page.goto("/app/khao-sat");
    await expect(page.locator("#survey-consent")).toBeVisible();
  });
});
