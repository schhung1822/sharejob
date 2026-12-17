import { expect, test } from "@playwright/test";

test.describe("Cẩm nang xin việc và trang giới thiệu", () => {
  test("lọc theo chủ đề, tìm bài rồi mở bài viết có mục lục và nhãn AI", async ({ page }) => {
    await page.goto("/cam-nang");
    await expect(page.getByRole("heading", { level: 1, name: "Cẩm nang xin việc" })).toBeVisible();

    await page.getByRole("button", { name: "Phỏng vấn" }).click();
    await expect(page.getByRole("button", { name: "Phỏng vấn" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 3 })).toHaveCount(2);

    await page.getByRole("button", { name: "Tất cả", exact: true }).click();
    await page.getByRole("searchbox", { name: "Tìm trong cẩm nang" }).fill("dam phan luong");
    const result = page.getByRole("heading", { level: 3 });
    await expect(result).toHaveCount(1);
    await result.click();

    await expect(page).toHaveURL(/\/cam-nang\/dam-phan-luong/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Đàm phán lương");
    await expect(page.getByText("Nội dung được hỗ trợ bởi AI")).toBeVisible();
    await expect(page.getByRole("link", { name: "Chia sẻ lên Facebook" }).first()).toHaveAttribute(
      "href",
      /facebook\.com\/sharer/,
    );
    await expect(page.getByRole("heading", { level: 2, name: "Bài viết liên quan" })).toBeVisible();
  });

  test("từ khoá không khớp hiện trạng thái trống và quay lại được toàn bộ bài", async ({ page }) => {
    await page.goto("/cam-nang");
    await page.getByRole("searchbox", { name: "Tìm trong cẩm nang" }).fill("khongcobainaonhuthe");
    await expect(page.getByText("Chưa có bài viết phù hợp")).toBeVisible();
    await page.getByRole("button", { name: "Xem tất cả bài viết" }).click();
    await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  });

  test("bài không tồn tại ra trang không tìm thấy bằng tiếng Việt", async ({ page }) => {
    await page.goto("/cam-nang/bai-khong-ton-tai");
    await expect(page.getByText("Không tìm thấy trang")).toBeVisible();
  });

  test("trang giới thiệu có phần mở đầu, tính năng và đủ logo đối tác", async ({ page }) => {
    await page.goto("/gioi-thieu");
    await expect(page.getByRole("heading", { level: 1, name: "Giới thiệu sharejob.vn" })).toBeAttached();
    await expect(page.getByRole("link", { name: "Tìm việc ngay" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Đối tác của dự án" })).toBeVisible();
    const main = page.getByRole("main"); // chân trang cũng có logo đối tác
    for (const name of ["Nextgency", "noti.vn", "DX Academy", "iConneX"]) {
      const logo = main.getByRole("img", { name: `Logo ${name}`, exact: true });
      await logo.scrollIntoViewIfNeeded(); // ảnh lười tải: chỉ có kích thước sau khi vào khung nhìn
      await expect(logo).toBeVisible();
    }
    await expect(main.getByRole("img", { name: /SOICT/ })).toBeVisible();
    await expect(main.getByRole("img", { name: /Kidemy/ })).toHaveCount(0);
    // logo có link mở website đối tác ở tab mới
    const link = main.getByRole("link", { name: "Mở website của noti.vn (tab mới)" }).first();
    await expect(link).toHaveAttribute("href", "https://noti.vn");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  });
});
