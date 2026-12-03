import { expect, test } from "@playwright/test";

test.describe("Trang việc làm", () => {
  test("trang chủ có bản đồ việc làm; chọn tỉnh, tìm việc và mở được một tin", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm việc làm");
    // Mặc định: bản đồ đường phố của một khu vực, có chấm việc làm và nút mở bản đồ lớn
    await expect(page.getByRole("application", { name: /Bản đồ đường phố/ })).toBeVisible();
    await expect(page.locator(".job-dot").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Mở bản đồ lớn" })).toBeVisible();

    // Chế độ cả nước: bản đồ 34 tỉnh/thành + bảng xếp hạng; chọn tỉnh → ô tỉnh/thành của khung tìm kiếm đổi theo
    await page.getByRole("radio", { name: "Cả nước" }).first().click();
    await expect(page.getByRole("img", { name: /Bản đồ Việt Nam/ })).toBeVisible();
    const top = page.getByRole("list", { name: "Tỉnh/thành theo số việc làm" }).getByRole("button").first();
    await top.click();
    await expect(top).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("combobox", { name: "Tỉnh/thành" })).not.toHaveValue("");

    await page.getByRole("button", { name: "Tìm việc" }).click();
    await expect(page).toHaveURL(/\/viec-lam\?tinh=/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Việc làm");

    const card = page.getByRole("article").first();
    await expect(card).toBeVisible();
    await card.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/viec-lam\/[a-z0-9-]+-\d+$/);
    await expect(page.getByRole("button", { name: "Ứng tuyển ngay" })).toBeVisible();
  });

  test("lọc theo mức lương bằng link và bỏ lọc được", async ({ page }) => {
    await page.goto("/viec-lam?luong=15-25");
    const chip = page.getByRole("link", { name: "Bỏ lọc 15 - 25 triệu" });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page).toHaveURL(/\/viec-lam$/);
  });

  test("không có kết quả thì hiện trạng thái trống có nút bỏ bộ lọc", async ({ page }) => {
    await page.goto("/viec-lam?q=khong-co-viec-nao-ten-nhu-the-nay");
    await expect(page.getByText("Không tìm thấy việc làm phù hợp")).toBeVisible();
    await page.getByRole("link", { name: "Bỏ hết bộ lọc" }).click();
    await expect(page).toHaveURL(/\/viec-lam$/);
  });

  test("dải logo nhà tuyển dụng tạm dừng được và công ty nào cũng có logo", async ({ page }) => {
    await page.goto("/");
    const strip = page.getByRole("region", { name: "Nhà tuyển dụng đang tuyển" });
    await expect(strip.getByRole("link").first()).toBeVisible();
    await strip.getByRole("button", { name: "Tạm dừng dải logo" }).click();
    await expect(strip.getByRole("button", { name: "Chạy tiếp dải logo" })).toBeVisible();
    await expect(strip.locator(".marquee")).toHaveAttribute("data-paused", "true");

    // Thẻ việc làm: mỗi công ty có ảnh logo hoặc logo tự vẽ, không còn ô chữ cái
    await page.goto("/viec-lam");
    const cards = page.locator("article");
    await expect(cards.first()).toBeVisible();
    const withoutLogo = await cards.evaluateAll(
      (els) => els.filter((el) => !el.querySelector("img, span[style*='background'] svg")).length,
    );
    expect(withoutLogo).toBe(0);
  });

  test("người chọn giảm chuyển động vẫn thấy đủ nội dung, không có hiệu ứng chạy", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Chờ bản đồ tải xong (khung chờ có nhịp mờ dần của riêng nó), rồi mới đếm hiệu ứng trang trí
    await expect(page.locator(".job-dot").first()).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length))
      .toBe(0);
    await expect(page.getByRole("button", { name: "Tạm dừng dải logo" })).toBeHidden();
    const heading = page.getByRole("heading", { level: 2, name: "Công ty đang tuyển nhiều" });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
  });

  test("trang chủ có khối thị trường hôm nay, cẩm nang và các con số đếm từ dữ liệu", async ({ page }) => {
    await page.goto("/");
    const market = page.getByRole("region", { name: /Thị trường việc làm hôm nay/ });
    await market.scrollIntoViewIfNeeded();
    // Biểu đồ 7 ngày: mọi con số có trong bảng dành cho trình đọc màn hình
    await expect(market.getByRole("row")).toHaveCount(8);
    // Đổi cách xem nhu cầu tuyển dụng: ngành → tỉnh/thành, mỗi dòng là link tới danh sách đã lọc
    const demand = market.getByRole("list").last();
    await expect(demand.getByRole("link").first()).toHaveAttribute("href", /\/viec-lam\?nganh=/);
    await market.getByRole("button", { name: "Tỉnh/thành" }).click();
    await expect(market.getByRole("button", { name: "Tỉnh/thành" })).toHaveAttribute("aria-pressed", "true");
    await expect(demand.getByRole("link")).toHaveCount(5);
    await expect(demand.getByRole("link").first()).toHaveAttribute("href", /\/viec-lam\?tinh=/);

    // Con số ở khối "Con số ấn tượng" khớp với số việc ghi ở đầu trang
    const heroCount = (
      await page
        .getByText(/việc làm đang tuyển ·/)
        .first()
        .innerText()
    ).match(/[\d.]+/)?.[0];
    const numbers = page.getByRole("region", { name: "Con số ấn tượng" });
    await numbers.scrollIntoViewIfNeeded();
    await expect(numbers.getByText(heroCount ?? "", { exact: true }).first()).toBeAttached();
    await expect(numbers.getByRole("heading", { level: 3, name: "Vì sao chọn sharejob.vn?" })).toBeVisible();

    // Cẩm nang: 3 bài, bấm bài lớn thì mở trang bài viết
    const handbook = page.getByRole("region", { name: "Cẩm nang việc làm" });
    await handbook.scrollIntoViewIfNeeded();
    await expect(handbook.getByRole("heading", { level: 3 })).toHaveCount(3);
    await handbook.getByRole("heading", { level: 3 }).first().click();
    await expect(page).toHaveURL(/\/cam-nang\/.+/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("chân trang có link việc làm theo khu vực và ngành, không hiện thông tin pháp nhân chưa điền", async ({
    page,
  }) => {
    await page.goto("/cv-ai");
    const footer = page.getByRole("contentinfo");
    await footer.scrollIntoViewIfNeeded();
    const regions = footer.getByRole("navigation", { name: "Việc làm theo khu vực" });
    await expect(regions.getByRole("link").first()).toHaveAttribute("href", /\/viec-lam\?tinh=/);
    const fields = footer.getByRole("navigation", { name: "Việc làm theo ngành nghề" });
    await expect(fields.getByRole("link").first()).toHaveAttribute("href", /\/viec-lam\?nganh=/);
    await expect(footer.getByRole("link", { name: "Quyền dữ liệu của tôi" })).toBeVisible();
    await expect(footer.getByText("Đối tác của dự án", { exact: true }).last()).toBeVisible();
    // Giá trị mặc định dạng "[Tên pháp nhân]" trong Cài đặt không được lọt ra trang
    await expect(footer).not.toContainText(/\[[^\]]+\]/);

    await regions.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/viec-lam\?tinh=/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Việc làm");
  });

  test("trang bản đồ việc làm: bộ lọc nằm trên URL, đổi khu vực và xem cả nước", async ({ page }) => {
    await page.goto("/ban-do-viec-lam");
    await expect(page.getByRole("heading", { level: 1, name: "Bản đồ việc làm" })).toBeVisible();
    await expect(page.getByRole("application", { name: /Bản đồ đường phố/ })).toBeVisible();
    await expect(page.locator(".job-dot").first()).toBeVisible();

    // Màn hình hẹp: các bộ lọc phụ nằm sau nút "Thêm bộ lọc"
    const more = page.getByRole("button", { name: /Thêm bộ lọc/ });
    if (await more.isVisible()) await more.click();

    await page.getByRole("combobox", { name: "Ngành nghề" }).selectOption("it");
    await expect(page).toHaveURL(/\/ban-do-viec-lam\?.*nganh=it/);
    await expect(page.getByText(/khớp bộ lọc/)).toBeVisible();
    await page.getByRole("combobox", { name: "Mức lương" }).selectOption("15-25");
    await expect(page).toHaveURL(/luong=15-25/);

    const search = page.getByRole("search", { name: "Tìm việc trên bản đồ" });
    await search.getByRole("searchbox").fill("react");
    await search.getByRole("button", { name: "Tìm" }).click();
    await expect(page).toHaveURL(/q=react/);

    await page.getByRole("button", { name: "Xoá bộ lọc" }).click();
    await expect(page).not.toHaveURL(/nganh=|luong=|q=/);
    await expect(page.getByRole("combobox", { name: "Ngành nghề" })).toHaveValue("");

    await page.getByRole("combobox", { name: "Tỉnh/thành trên bản đồ" }).selectOption("ha-noi");
    await expect(page).toHaveURL(/tinh=ha-noi/);
    await expect(page.getByRole("link", { name: /Xem tất cả việc làm tại Hà Nội/ })).toBeVisible();

    // Cả nước: bản đồ 34 tỉnh/thành; chọn một tỉnh trong danh sách thì mở bản đồ đường phố của tỉnh đó
    await page.getByRole("radio", { name: "Cả nước" }).click();
    await expect(page.getByRole("img", { name: /Bản đồ Việt Nam/ })).toBeVisible();
    await page.getByRole("list", { name: "Tỉnh/thành theo số việc làm" }).getByRole("button").first().click();
    await expect(page.getByRole("application", { name: /Bản đồ đường phố/ })).toBeVisible();
  });

  test("link dán sẵn bộ lọc mở đúng trang bản đồ; giá trị lạ trên URL bị bỏ qua", async ({ page }) => {
    await page.goto("/ban-do-viec-lam?tinh=da-nang&nganh=marketing&luong=khong-co-muc-nay");
    await expect(page.getByRole("combobox", { name: "Tỉnh/thành trên bản đồ" })).toHaveValue("da-nang");
    const more = page.getByRole("button", { name: /Thêm bộ lọc/ });
    if (await more.isVisible()) await more.click();
    await expect(page.getByRole("combobox", { name: "Ngành nghề" })).toHaveValue("marketing");
    await expect(page.getByRole("combobox", { name: "Mức lương" })).toHaveValue("");
    await expect(page.getByRole("link", { name: /Xem tất cả việc làm tại Đà Nẵng/ })).toHaveAttribute(
      "href",
      /tinh=da-nang.*nganh=marketing/,
    );
  });

  test("trang giới thiệu tạo CV bằng AI nằm ở /cv-ai", async ({ page }) => {
    await page.goto("/cv-ai");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /Tạo CV ngay/ })).toBeVisible();
  });
});
