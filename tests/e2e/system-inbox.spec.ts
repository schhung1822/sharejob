import { expect, test } from "@playwright/test";

test.describe("Trung tâm thông báo", () => {
  test("mở bằng nút chuông: danh sách chỉ có tiêu đề, bấm vào mới đọc đầy đủ, Esc quay về danh sách", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /trung tâm thông báo/i }).click();
    const popup = page.getByRole("dialog", { name: "Trung tâm thông báo" });
    await expect(popup).toBeVisible();
    await expect(popup.getByText("Thông báo", { exact: true }).first()).toBeVisible();

    // Chỉ thông báo có nội dung chi tiết mới là nút bấm; chưa có thông báo nào thì chỉ kiểm tra khung hộp thư
    const openers = popup.getByRole("button", { name: /^Xem chi tiết: / });
    if ((await openers.count()) === 0) return;

    const first = openers.first();
    const label = (await first.getAttribute("aria-label")) ?? "";
    const title = label.replace(/^Xem chi tiết: /, "").replace(/(, mới)?(, cảnh báo)?$/, "");
    await first.click();

    await expect(popup.getByRole("heading", { level: 2, name: title })).toBeVisible();
    await expect(popup.getByRole("button", { name: "Quay lại danh sách thông báo" })).toBeVisible();

    // Esc ở màn chi tiết quay về danh sách, bấm lần nữa mới đóng
    await page.keyboard.press("Escape");
    await expect(
      popup.getByRole("button", { name: new RegExp(`^Xem chi tiết: ${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
  });
});
