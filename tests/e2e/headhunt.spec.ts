import { expect, test } from "@playwright/test";

/** Kênh Tuyển hộ, phần không cần đăng nhập hay bật công tắc: lời mời hỏng không lộ gì, khu cộng tác viên cần đăng nhập. */

const BAD_CODE = "abcdefgh23456789";

test("lời mời không tồn tại: báo không còn dùng được, có đường đi tiếp, không cho máy tìm kiếm", async ({ page }) => {
  await page.goto(`/moi/${BAD_CODE}`);
  await expect(page.getByText("Lời mời không còn dùng được")).toBeVisible();
  await expect(page.getByRole("link", { name: "Xem việc đang tuyển" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Không quan tâm" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("nút Ứng tuyển của lời mời hỏng quay về trang lời mời và không đặt cookie", async ({ page }) => {
  await page.goto(`/moi/${BAD_CODE}/ung-tuyen`);
  await expect(page).toHaveURL(new RegExp(`/moi/${BAD_CODE}$`));
  expect((await page.context().cookies()).map((c) => c.name)).not.toContain("aicv_invite");
});

for (const path of ["/app/cong-tac-vien/tuyen-ho", "/app/cong-tac-vien/ung-vien"])
  test(`${path} cần đăng nhập`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dang-nhap/);
  });
