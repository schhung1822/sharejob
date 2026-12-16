import { expect, test, type Page } from "@playwright/test";
import { chooseRole, devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Xác minh danh tính bằng CCCD (đợt 5). Hai bước đều đóng sẵn (công tắc Admin mặc định TẮT, Chính sách bảo mật và
 * Điều khoản phải công bố từ 1.6.0), nên mỗi nhóm test tự bỏ qua khi DB thử ở trạng thái còn lại; logic cổng, đồng ý,
 * xoá sau khi xử lý và xem số bằng 2FA được kiểm bằng unit test (identity-gate, employer-actions, employer-review-action,
 * collaborator-identity, identity-reveal, identity-retention).
 */

const CCCD = "012345678901";

async function pick(page: Page, id: string, option?: string) {
  await page.locator(`#${id}`).click();
  await (option ? page.getByRole("option", { name: option }).first() : page.getByRole("option").first()).click();
}

/** Đăng ký cộng tác viên cần Điều khoản và Chính sách bảo mật đã công bố từ 1.5.0; chưa đủ thì bỏ qua test. */
async function signUpAsCollaborator(page: Page) {
  await devLogin(page, uniqueEmail());
  await submitSignup(page);
  await page.locator("#confirm-adult").click();
  await page.getByRole("button", { name: "Chọn Cộng tác viên" }).click();
  await page.getByRole("button", { name: "Xác nhận chọn" }).click();
  const closed = page.getByText("Hiện chưa nhận đăng ký cộng tác viên", { exact: false });
  await Promise.race([page.waitForURL(/\/app/, { timeout: 60_000, waitUntil: "commit" }), closed.waitFor()]);
  test.skip(
    await closed.isVisible(),
    "Điều khoản và Chính sách bảo mật chưa công bố từ 1.5.0 nên chưa đăng ký cộng tác viên được",
  );
}

async function signUpAsEmployer(page: Page) {
  await devLogin(page, uniqueEmail());
  await submitSignup(page);
  await chooseRole(page, "Doanh nghiệp");
}

test.describe("Xác minh danh tính của cộng tác viên", () => {
  test("bước này đóng sẵn: không có form, không có ô nhập CCCD", async ({ page }) => {
    await signUpAsCollaborator(page);
    await page.goto("/app/cong-tac-vien/danh-tinh");
    await expect(page.getByRole("heading", { level: 1, name: "Xác minh danh tính" })).toBeVisible();
    test.skip(await page.locator("#idNumber").isVisible(), "Bước xác minh danh tính đang mở trên DB thử");
    await expect(page.getByText("Chưa cần xác minh danh tính")).toBeVisible();
    await expect(page.locator("#idNumber")).toHaveCount(0);
    await expect(page.locator("#fullName")).toHaveCount(0);
    // Menu không mời xác minh khi bước này đóng và chưa có dữ liệu
    await expect(page.getByRole("link", { name: "Xác minh danh tính" })).toHaveCount(0);
  });

  test("khi mở: phải tích đồng ý, số sai bị chặn, lưu xong chỉ thấy 3 chữ số cuối, xoá được", async ({ page }) => {
    await signUpAsCollaborator(page);
    await page.goto("/app/cong-tac-vien/danh-tinh");
    test.skip(!(await page.locator("#idNumber").isVisible()), "Bước xác minh danh tính đang đóng trên DB thử");
    await dismissCookieBanner(page);

    // Chưa tích đồng ý: không lưu, báo ở ô đồng ý
    await page.fill("#fullName", "NGUYỄN VĂN AN");
    await page.fill("#idNumber", CCCD);
    await page.getByRole("button", { name: "Lưu thông tin" }).click();
    await expect(page.locator("#consent-error")).toBeVisible();
    await expect(page.locator("#consent")).toBeFocused();

    // Số CMND 9 số không nhận
    await page.fill("#idNumber", "123456789");
    await page.locator("#consent").click();
    await page.getByRole("button", { name: "Lưu thông tin" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "12" }).first()).toBeVisible();

    // Hợp lệ: lưu, chỉ hiện số đã che, không hiện lại số đầy đủ
    await page.fill("#idNumber", CCCD);
    await page.getByRole("button", { name: "Lưu thông tin" }).click();
    await expect(page.getByText("Thông tin bạn đã nhập")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("901").first()).toBeVisible();
    await expect(page.getByText(CCCD)).toHaveCount(0);

    // Xoá thông tin (rút đồng ý): có hộp xác nhận, xong thì quay về trạng thái chưa nhập
    await page.getByRole("button", { name: "Xoá thông tin" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Xoá thông tin" }).click();
    await expect(page.getByText("Thông tin bạn đã nhập")).toHaveCount(0, { timeout: 60_000 });
  });
});

test.describe("Hộ kinh doanh xác minh bằng CCCD của chủ hộ", () => {
  test("bước này đóng sẵn: không có lựa chọn loại hình, chỉ có ô mã số thuế", async ({ page }) => {
    await signUpAsEmployer(page);
    await page.goto("/app/doanh-nghiep/xac-minh/moi");
    const open = await page.locator("#businessType-HOUSEHOLD").isVisible();
    test.skip(open, "Xác minh hộ kinh doanh đang mở trên DB thử");
    await expect(page.locator("#idNumber")).toHaveCount(0);
    await expect(page.locator("#commitHouseholdId")).toHaveCount(0);
  });

  test("khi mở: chọn Hộ kinh doanh thì đổi ô mã số thuế thành ô CCCD, phải tích đồng ý riêng mới gửi được", async ({
    page,
  }) => {
    await signUpAsEmployer(page);
    await page.goto("/app/doanh-nghiep/xac-minh/moi");
    test.skip(!(await page.locator("#businessType-HOUSEHOLD").isVisible()), "Xác minh hộ kinh doanh đang đóng");
    await dismissCookieBanner(page);

    await expect(page.locator("#taxCode")).toBeVisible();
    await page.locator("#businessType-HOUSEHOLD").click();
    await expect(page.locator("#taxCode")).toHaveCount(0);
    await expect(page.locator("#idNumber")).toBeVisible();
    await expect(page.locator("#commitHouseholdId")).not.toBeChecked();

    await page.fill("#companyName", `Hộ kinh doanh Thử ${Date.now()}`);
    await page.fill("#website", "https://vidu-thu.vn");
    await pick(page, "fieldSlug");
    await pick(page, "sizeBand", "1-9");
    await pick(page, "provinceSlug");
    await page.fill("#legalName", "Hộ kinh doanh Nguyễn Văn An");
    await page.fill("#hqAddress", "12 Nguyễn Huệ, Quận 1");
    await page.fill("#contactName", "Nguyễn Văn An");
    await page.fill("#contactTitle", "Chủ hộ");
    await page.fill("#contactEmail", "an@vidu-thu.vn");
    await page.fill("#idNumber", CCCD);
    for (const id of ["commitAuthorized", "commitNoFee", "commitDataProtection", "commitContact"])
      await page.locator(`#${id}`).click();

    // Đủ bốn cam kết nhưng chưa tích đồng ý số CCCD: không gửi được
    await page.getByRole("button", { name: "Gửi xác minh" }).click();
    await expect(page.locator("#commitHouseholdId-error")).toBeVisible();
    await expect(page.locator("#commitHouseholdId")).toBeFocused();

    await page.locator("#commitHouseholdId").click();
    await page.getByRole("button", { name: "Gửi xác minh" }).click();
    await expect(page).toHaveURL(/\/app\/doanh-nghiep\/xac-minh$/, { timeout: 60_000 });
    await expect(page.getByText("Hộ kinh doanh").first()).toBeVisible();
    await expect(page.getByText("Chờ xác minh").first()).toBeVisible();

    // Mở lại hồ sơ: số không được trả về trình duyệt
    await page.getByRole("link", { name: "Mở hồ sơ" }).first().click();
    await expect(page.locator("#idNumber")).toHaveValue("");
    await expect(page.getByText(CCCD)).toHaveCount(0);

    // Rút đồng ý: nút xoá số có sẵn vì hồ sơ còn lưu số chờ đối chiếu; xoá xong hồ sơ về bản nháp, nút biến mất
    const withdraw = page.getByRole("button", { name: "Xoá số CCCD và rút đồng ý" });
    await expect(withdraw).toBeVisible();
    await withdraw.click();
    await expect(page.getByRole("dialog")).toContainText("Hồ sơ quay về bản nháp");
    await page.getByRole("button", { name: "Xoá số và rút đồng ý" }).click();
    await expect(withdraw).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByText("Chưa gửi xác minh").first()).toBeVisible();
    await expect(page.getByText(CCCD)).toHaveCount(0);
  });
});
