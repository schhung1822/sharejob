import { expect, test } from "@playwright/test";

test.describe("Trang việc làm", () => {
  test("trang chủ: chọn tỉnh, tìm việc và mở được một tin", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm việc làm");
    await page.getByRole("combobox", { name: "Tỉnh/thành" }).selectOption("ha-noi");
    await page.getByRole("button", { name: "Tìm việc" }).click();
    await expect(page).toHaveURL(/\/viec-lam\?tinh=ha-noi/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Việc làm");

    const card = page.getByRole("article").first();
    await expect(card).toBeVisible();
    await card.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/viec-lam\/[a-z0-9-]+-\d+$/);
    await expect(page.getByRole("button", { name: "Ứng tuyển ngay" })).toBeVisible();
  });

  test("ba khu: chuyển khu thì đổi trang, menu và nút chính; cộng tác viên chỉ có link ở chân trang", async ({
    page,
  }) => {
    await page.goto("/");
    const header = page.getByRole("banner");
    // Từ 1024px nút chuyển khu nằm trên thanh; hẹp hơn thì gom vào nút mở rộng (hai bản không cùng hiện)
    const switcher = page.getByRole("navigation", { name: "Bạn là" });
    const wide = await switcher.isVisible();
    const goTo = async (name: string) => {
      if (wide) {
        await switcher.getByRole("link", { name }).click();
      } else {
        await header.getByRole("button", { name: "Mở menu" }).click();
        await page.getByRole("menuitem", { name }).click();
      }
    };

    if (wide) {
      await expect(switcher.getByRole("link", { name: "Ứng viên" })).toHaveAttribute("aria-current", "true");
      // Khu cộng tác viên không có tab ở đầu trang
      await expect(switcher.getByRole("link", { name: "Cộng tác viên" })).toHaveCount(0);
    } else {
      await expect(switcher).toBeHidden();
    }
    // Một nút chính duy nhất trên thanh
    await expect(header.getByRole("link", { name: "Tạo CV miễn phí" })).toHaveAttribute("href", /\/tiep-tuc\?den=/);

    await goTo("Nhà tuyển dụng");
    await expect(page).toHaveURL(/\/nha-tuyen-dung$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Đăng tin tuyển dụng miễn phí");
    await expect(header.getByRole("link", { name: "Đăng tin miễn phí" })).toHaveAttribute("href", /\/tiep-tuc\?den=/);
    // Thẻ ứng viên minh hoạ có đủ 4 thẻ, ghi chú hình minh hoạ, và KHÔNG có điểm "khớp x/4 tiêu chí" (chưa có tính năng thật)
    await expect(page.getByRole("list", { name: "Ví dụ ứng viên" }).getByRole("listitem")).toHaveCount(4);
    await expect(page.getByText("Hình minh hoạ. Theo dõi trạng thái ứng viên")).toBeVisible();
    await expect(page.getByText(/tiêu chí khớp|\d\/4/)).toHaveCount(0);

    // Link tới khu cộng tác viên còn ở chân trang; trang đó vẫn có nút chính riêng
    await page.getByRole("contentinfo").getByRole("link", { name: "Chương trình cộng tác viên" }).click();
    await expect(page).toHaveURL(/\/cong-tac-vien$/);
    await expect(header.getByRole("link", { name: "Đăng ký trước" })).toHaveAttribute("href", /\/tiep-tuc\?den=/);
  });

  test("mục Bản đồ việc làm ẩn khỏi menu đầu trang và chân trang khi chưa bật trong Admin", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Bản đồ việc làm" })).toHaveCount(0);
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Bản đồ việc làm" })).toHaveCount(0);
    // Trang bản đồ vẫn mở được bằng đường dẫn
    await page.goto("/ban-do-viec-lam");
    await expect(page.getByRole("heading", { level: 1, name: "Bản đồ việc làm" })).toBeVisible();
  });

  test("cộng tác viên: ước tính hoa hồng đổi theo hạng và mức phí", async ({ page }) => {
    await page.goto("/cong-tac-vien");
    const result = page.locator("output");
    await expect(result).toContainText("10,5 triệu");
    await page.getByRole("group", { name: "Hạng của bạn" }).getByText("Kim cương").click();
    await expect(result).toContainText("18 triệu");
    // Thanh kéo của React Bits: phím End đưa về mức cao nhất (100 triệu)
    await page.getByRole("slider", { name: /Phí doanh nghiệp trả/ }).press("End");
    await expect(result).toContainText("60 triệu");
  });

  test("ngày đăng: thẻ ghi 'N giờ/ngày trước', trang chi tiết ghi dd/mm/yyyy; ngành lấy từ 16 ngành cố định", async ({
    page,
  }) => {
    await page.goto("/viec-lam");
    const card = page.getByRole("article").first();
    // Thẻ: thời gian tương đối, không bao giờ là ngày đầy đủ; ngày đầy đủ nằm ở tooltip
    const time = card.locator("time");
    await expect(time).toHaveText(/^(Vừa đăng|\d+ (phút|giờ|ngày|tháng|năm) trước)$/);
    await expect(time).toHaveAttribute("title", /^Đăng ngày \d{2}\/\d{2}\/\d{4}$/);

    // Bộ lọc ngành: đúng 16 ngành cố định (+ "Tất cả")
    const options = page.locator('select[name="nganh"] option');
    await expect(options).toHaveCount(17);
    await expect(options.first()).toHaveText("Tất cả ngành nghề");

    // Chi tiết: ngày đăng và hạn nộp theo dd/mm/yyyy
    await card.getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/· Đăng ngày \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
    const posted = page.locator("dt", { hasText: "Ngày đăng" }).first();
    await expect(posted.locator("xpath=following-sibling::dd[1]")).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/);
  });

  test("trang chi tiết: mức lương có giá trị, báo cáo tin và dữ liệu JobPosting đúng theo loại tin", async ({
    page,
  }) => {
    await page.goto("/viec-lam");
    await page.getByRole("article").first().getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Mức lương luôn có giá trị đi kèm tiêu đề (kể cả "Thoả thuận")
    const salary = page.locator("dt", { hasText: "Mức lương" }).first();
    await expect(salary).toBeVisible();
    await expect(salary.locator("xpath=following-sibling::dd[1]")).not.toBeEmpty();

    const ldScripts = page.locator('script[type="application/ld+json"]');
    const isSample = (await page.getByText("dữ liệu minh hoạ", { exact: false }).count()) > 0;
    if (isSample) {
      // Tin minh hoạ: không gắn dữ liệu có cấu trúc, không có nút báo cáo (không có nhà tuyển dụng thật)
      await expect(ldScripts).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Báo cáo tin này" })).toHaveCount(0);
      return;
    }

    // Tin thật: hộp báo cáo bắt chọn lý do, chặn số giấy tờ, rồi gửi thẳng từ máy chủ tới hộp thư hỗ trợ
    await page.getByRole("button", { name: "Báo cáo tin này" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Báo cáo tin này" });
    await dialog.getByRole("button", { name: "Gửi báo cáo" }).click();
    await expect(dialog.getByText("Bạn chọn một lý do nhé.")).toBeVisible();
    await dialog.getByLabel("Thu phí hoặc yêu cầu đặt cọc").click();
    await dialog.getByLabel("Mô tả thêm").fill("Số CCCD của tôi: 012345678901");
    await expect(dialog.getByText("Không nhập số CCCD")).toBeVisible();
    await dialog.getByLabel("Mô tả thêm").fill("Yêu cầu chuyển phí giữ chỗ.");
    // Gửi thật: máy chủ có kênh email thì hiện "Đã gửi báo cáo"; chưa có (bản xem thử, máy kiểm thử) thì báo lỗi
    // tiếng Việt kèm đường lui gửi bằng email của chính người xem
    await dialog.getByRole("button", { name: "Gửi báo cáo" }).click();
    await expect(
      page
        .getByRole("heading", { name: "Đã gửi báo cáo" })
        .or(dialog.getByRole("button", { name: "Gửi bằng email của bạn" })),
    ).toBeVisible();

    // Dữ liệu có cấu trúc: tin có địa điểm hợp lệ thì đủ trường bắt buộc của Google for Jobs;
    // tin chỉ ở nước ngoài (không rõ nước) thì không xuất để khỏi báo lỗi
    if ((await ldScripts.count()) > 0) {
      const ld = JSON.parse((await ldScripts.first().textContent()) ?? "{}");
      expect(ld["@type"]).toBe("JobPosting");
      expect(ld.title).toBeTruthy();
      expect(ld.datePosted).toBeTruthy();
      expect(ld.hiringOrganization?.name).toBeTruthy();
      expect(ld.url).toContain("/viec-lam/");
      expect(Boolean(ld.jobLocation?.length) || ld.jobLocationType === "TELECOMMUTE").toBe(true);
    }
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

  test("công ty nào trên thẻ việc làm cũng có logo", async ({ page }) => {
    // Mỗi công ty có ảnh logo hoặc logo tự vẽ, không còn ô chữ cái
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
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length))
      .toBe(0);
    const heading = page.getByRole("heading", { level: 2, name: "Câu hỏi thường gặp" });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
  });

  test("trang chủ chỉ giữ các mục phục vụ ứng tuyển: việc, công ty, CV, riêng tư, cẩm nang, hỏi đáp", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Việc làm đang tuyển" }).getByRole("article")).toHaveCount(6);
    // CV theo tin + chấm CV, quyền riêng tư
    await expect(
      page.getByRole("heading", { level: 2, name: "Tạo CV khớp từng tin, chấm CV trước khi gửi" }),
    ).toBeAttached();
    await expect(page.getByRole("heading", { level: 2, name: /AI giúp viết CV/ })).toBeAttached();
    // Các mục không liên quan tới ứng tuyển đã bỏ
    for (const name of [
      "Bạn muốn làm việc gì, ở đâu?",
      "Xin việc gọn trong vài bước",
      "Người tìm việc, doanh nghiệp và cộng tác viên",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name })).toHaveCount(0);
    }

    const faq = page.getByRole("region", { name: "Câu hỏi thường gặp" });
    await faq.getByText("Người tìm việc có phải trả phí không?").click();
    await expect(faq.getByText(/đều miễn phí/)).toBeVisible();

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

  test("trang không tìm thấy: gợi ý trang trong thư mục, chọn bằng bàn phím thì chuyển trang", async ({ page }) => {
    const response = await page.goto("/trang-khong-ton-tai");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Không tìm thấy");
    // Vẫn có thanh đầu trang và chân trang như mọi trang công khai
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeAttached();
    const folder = page.getByRole("button", { name: /Có thể bạn quan tâm/ });
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    // Các thẻ trôi lơ lửng nên không chờ "đứng yên" để bấm: tới thẻ bằng bàn phím rồi Enter
    const suggestion = page.getByRole("button", { name: "Bản đồ việc làm" });
    await expect(suggestion).toBeVisible();
    await suggestion.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ban-do-viec-lam$/);
  });

  test("trang giới thiệu tạo CV bằng AI nằm ở /cv-ai", async ({ page }) => {
    await page.goto("/cv-ai");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /Tạo CV ngay/ })).toBeVisible();
  });
});
