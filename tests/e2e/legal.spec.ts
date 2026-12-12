import { expect, test } from "@playwright/test";

test.describe("Trang văn bản pháp lý", () => {
  test("hiện tiêu đề, mục lục và bấm mục lục thì cuộn mượt tới đúng mục", async ({ page, isMobile }) => {
    await page.goto("/dieu-khoan");
    await expect(page.getByRole("heading", { level: 1, name: "Điều khoản dịch vụ" })).toBeVisible();
    // Chế độ xem giao diện (chưa có cơ sở dữ liệu) chỉ hiện lời báo, không có nội dung văn bản
    test.skip(await page.getByText("Bạn đang xem bản giao diện thử nghiệm").isVisible(), "Chưa có cơ sở dữ liệu");

    await expect(page.getByText(/Phiên bản \d+\.\d+\.\d+/).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Các văn bản khác" })).toBeVisible();

    // Điện thoại: mục lục thu gọn, phải mở ra trước; máy tính: mục lục dính bên phải
    const toc = isMobile ? page.locator("details").filter({ hasText: "Mục lục" }) : page.getByRole("navigation", { name: "Mục lục" });
    if (isMobile) await toc.locator("summary").click();
    const links = toc.getByRole("link");
    expect(await links.count()).toBeGreaterThan(3);
    const target = links.nth(3);
    const href = await target.getAttribute("href");
    expect(href).toMatch(/^#[a-z0-9-]+$/);

    await target.click();
    // Cuộn mượt kéo dài dưới 1 giây; xong thì tiêu đề mục nằm ngay dưới thanh đầu trang và địa chỉ có neo
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 5_000 }).toBeGreaterThan(300);
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    // id có thể bắt đầu bằng chữ số ("4-ve-...") nên không dùng bộ chọn #id
    const heading = page.locator(`[id="${href!.slice(1)}"]`);
    await expect
      .poll(async () => Math.round((await heading.boundingBox())?.y ?? -1), { timeout: 5_000 })
      .toBeLessThan(140);
    expect((await heading.boundingBox())!.y).toBeGreaterThan(40);

    // Máy tính: mục đang đọc được đánh dấu
    if (!isMobile) await expect(toc.locator('a[aria-current="location"]')).toHaveAttribute("href", href!);
  });

  test("người chọn giảm chuyển động thì nhảy thẳng tới mục", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/dieu-khoan");
    test.skip(await page.getByText("Bạn đang xem bản giao diện thử nghiệm").isVisible(), "Chưa có cơ sở dữ liệu");
    const link = page.getByRole("navigation", { name: "Mục lục" }).getByRole("link").nth(3);
    await link.click();
    // Không có hiệu ứng: vị trí cuộn đổi ngay trong một khung hình
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await expect(page.locator(".toc-flash")).toHaveCount(0);
    await context.close();
  });

  test("các văn bản pháp lý đều mở được", async ({ page }) => {
    for (const [path, title] of [
      ["/bao-mat", "Chính sách bảo mật"],
      ["/cookie", "Chính sách cookie"],
      ["/chinh-sach-ai", "Thông báo sử dụng AI"],
      ["/chinh-sach-nhan-tin", "Chính sách gửi tin & huỷ đăng ký"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    }
  });
});
