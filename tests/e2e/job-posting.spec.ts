import { expect, test, type Page } from "@playwright/test";
import { chooseRole, devLogin, dismissCookieBanner, submitSignup, uniqueEmail } from "./helpers";

/**
 * Form đăng tin tuyển dụng: bố cục hai cột (cột lớn: tên tin, nội dung, cách nộp hồ sơ; cột nhỏ: thông tin ứng tuyển)
 * và ô soạn văn bản cho ba phần nội dung. Tin gửi lên ở trạng thái "Chờ duyệt", không hiện công khai.
 */

async function pick(page: Page, id: string, option?: string) {
  await page.locator(`#${id}`).click();
  await (option ? page.getByRole("option", { name: option }).first() : page.getByRole("option").first()).click();
}

const toolbar = (page: Page, label: string) => page.getByRole("toolbar", { name: `Định dạng: ${label}` });
const tool = (page: Page, label: string, name: string) => toolbar(page, label).getByRole("button", { name });

test.describe("Đăng tin tuyển dụng - ô soạn văn bản", () => {
  test("bố cục hai cột, định dạng văn bản, gửi tin và mở lại đúng nội dung", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await submitSignup(page);
    await chooseRole(page, "Doanh nghiệp");
    await page.goto("/app/tin-tuyen-dung/moi");
    await expect(page.getByRole("heading", { level: 1, name: "Đăng tin tuyển dụng" })).toBeVisible();
    await dismissCookieBanner(page);

    // Ba ô soạn văn bản có nhãn, tải xong thì hiện thanh công cụ
    for (const label of ["Mô tả công việc", "Yêu cầu ứng viên", "Quyền lợi"])
      await expect(toolbar(page, label)).toBeVisible();
    await expect(page.locator("textarea#description, textarea#requirements, textarea#benefits")).toHaveCount(0);

    // Bố cục: màn rộng thì cột nhỏ nằm bên phải cột lớn; màn hẹp thì xếp dọc, cột lớn trước
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const [title, salary, description] = [await box("#title"), await box("#salaryMin"), await box("#description")];
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      expect(salary.x).toBeGreaterThan(title.x + title.width);
      expect(description.width).toBeGreaterThan(salary.width * 1.5);
    } else {
      expect(salary.y).toBeGreaterThan(description.y);
      expect(Math.abs(salary.x - title.x)).toBeLessThan(40);
    }

    // Phần bắt buộc
    await page.fill("#title", "Nhân viên kinh doanh thử nghiệm");
    await page.fill("#companyName", `Công ty Thử ${Date.now()}`);
    await page.fill("#companyWebsite", "https://vidu-thu.vn");
    await page.fill("#salaryMin", "12");
    await page.fill("#salaryMax", "18");
    await pick(page, "provinceSlugs");
    await pick(page, "fieldSlug");

    // Mô tả: chữ đậm, rồi danh sách gạch đầu dòng
    const description$ = page.locator("#description");
    await description$.click();
    await page.keyboard.type("Phụ trách ");
    await tool(page, "Mô tả công việc", "In đậm").click();
    await expect(tool(page, "Mô tả công việc", "In đậm")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.type("khách hàng lớn");
    await tool(page, "Mô tả công việc", "In đậm").click();
    await page.keyboard.type(" khu vực phía Nam, báo giá và theo dõi hợp đồng cùng bộ phận kỹ thuật cho đến khi bàn giao.");
    await page.keyboard.press("Enter");
    await tool(page, "Mô tả công việc", "Danh sách gạch đầu dòng").click();
    await page.keyboard.type("Chào hàng");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Chăm sóc sau bán");
    await expect(description$.locator("strong")).toHaveText("khách hàng lớn");
    await expect(description$.locator("ul > li")).toHaveCount(2);
    await expect(tool(page, "Mô tả công việc", "Danh sách gạch đầu dòng")).toHaveAttribute("aria-pressed", "true");

    // Yêu cầu: danh sách đánh số; phím Tab đi tiếp chứ không bị giữ lại trong danh sách
    const requirements = page.locator("#requirements");
    await requirements.click();
    await tool(page, "Yêu cầu ứng viên", "Danh sách đánh số").click();
    await page.keyboard.type("Tốt nghiệp đại học");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Biết dùng Excel");
    await expect(requirements.locator("ol > li")).toHaveCount(2);
    // Shift+Tab đi ngược lên thanh công cụ, không gỡ ý khỏi danh sách; Tab đi xuống ô kế tiếp
    await page.keyboard.press("Shift+Tab");
    await expect(requirements).not.toBeFocused();
    await expect(requirements.locator("ol > li")).toHaveCount(2);
    await requirements.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Tab");
    await expect(requirements).not.toBeFocused();
    await expect(requirements.locator("ol > li")).toHaveCount(2);

    // Quyền lợi: tiêu đề nhỏ, phím tắt in nghiêng; dán nội dung từ trang web chỉ giữ chữ, bỏ liên kết và ảnh
    const benefits = page.locator("#benefits");
    await benefits.click();
    await tool(page, "Quyền lợi", "Tiêu đề nhỏ").click();
    await page.keyboard.type("Chế độ");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+i");
    await page.keyboard.type("Thưởng tháng 13");
    await expect(benefits.locator("h3")).toHaveText("Chế độ");
    await expect(benefits.locator("em")).toHaveText("Thưởng tháng 13");
    await page.keyboard.press("Enter");
    await benefits.evaluate((el) => {
      const data = new DataTransfer();
      data.setData(
        "text/html",
        '<p><a href="https://khong-an-toan.example">bấm vào đây</a> <img src="x" onerror="alert(1)"> <b>đậm</b></p>',
      );
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(benefits).toContainText("bấm vào đây");
    await expect(benefits.locator("a, img")).toHaveCount(0);

    // Bộ đếm ký tự cập nhật theo nội dung
    await expect(page.locator("#description-count")).toHaveText(/^\d+\/5\.000 ký tự$/);

    // Danh tính doanh nghiệp (hồ sơ ứng viên gửi về sharejob.vn), cam kết và xác nhận, rồi gửi
    await page.fill("#taxCode", "0312345678");
    await page.fill("#legalName", "CÔNG TY TNHH THỬ NGHIỆM");
    await page.locator("#receiverDuty").click();
    await page.locator("#confirmed").click();
    await page.locator("#publicConsent").click();
    await page.getByRole("button", { name: "Gửi duyệt tin" }).click();
    await expect(page).toHaveURL(/\/app\/tin-tuyen-dung$/, { timeout: 60_000 });

    // Mở lại để sửa: nội dung vào đúng ô, định dạng còn nguyên
    await page.getByRole("link", { name: "Sửa tin" }).first().click();
    await expect(page).toHaveURL(/\/app\/tin-tuyen-dung\/[^/]+$/);
    await expect(page.locator("#title")).toHaveValue("Nhân viên kinh doanh thử nghiệm");
    await expect(page.locator("#description strong")).toHaveText("khách hàng lớn");
    await expect(page.locator("#description ul > li")).toHaveCount(2);
    await expect(page.locator("#requirements ol > li")).toHaveCount(2);
    await expect(page.locator("#benefits h3")).toHaveText("Chế độ");
    await expect(page.locator("#benefits em")).toHaveText("Thưởng tháng 13");
    await expect(page.locator("#benefits a, #benefits img")).toHaveCount(0);
  });

  test("gửi thiếu thông tin thì báo lỗi và đưa con trỏ về ô đầu tiên bị lỗi", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await submitSignup(page);
    await chooseRole(page, "Doanh nghiệp");
    await page.goto("/app/tin-tuyen-dung/moi");
    await dismissCookieBanner(page);
    await expect(toolbar(page, "Mô tả công việc")).toBeVisible();
    await page.getByRole("button", { name: "Gửi duyệt tin" }).click();
    await expect(page.locator("#title-error")).toBeVisible();
    await expect(page.locator("#title")).toBeFocused();
    // Mô tả công việc bắt buộc: ô trống thì báo lỗi, ngắn hơn mức tối thiểu cũng báo, có hướng dẫn số ký tự còn thiếu
    await expect(page.locator("#description-error")).toBeVisible();
    await expect(page.locator("#description-hint")).toContainText("Bắt buộc, tối thiểu");
    await page.locator("#description").click();
    await page.keyboard.type("Bán hàng");
    await expect(page.locator("#description-hint")).toContainText("còn thiếu");

    // Lỗi mức lương chỉ báo khi các ô khác đã hợp lệ. Nó hết khi người dùng làm theo gợi ý ở ô khác (tích "Thoả thuận")
    await page.fill("#title", "Nhân viên kinh doanh thử nghiệm");
    await page.fill("#companyName", "Công ty Thử");
    await page.fill("#companyWebsite", "https://vidu-thu.vn");
    await pick(page, "provinceSlugs");
    await pick(page, "fieldSlug");
    await page.locator("#description").click();
    await page.keyboard.type(" - chăm sóc khách hàng doanh nghiệp, báo giá, theo dõi hợp đồng và phối hợp cùng bộ phận kỹ thuật khi triển khai.");
    await expect(page.locator("#description-hint")).toContainText("đã đủ");
    await page.fill("#taxCode", "0312345678");
    await page.fill("#legalName", "CÔNG TY TNHH THỬ NGHIỆM");
    await page.locator("#receiverDuty").click();
    await page.locator("#confirmed").click();
    await page.locator("#publicConsent").click();
    await page.getByRole("button", { name: "Gửi duyệt tin" }).click();
    await expect(page.locator("#salaryMin-error")).toBeVisible();
    await expect(page.locator("#salaryMin")).toBeFocused();
    await page.locator("#negotiable").click();
    await expect(page.locator("#salaryMin-error")).toHaveCount(0);
  });

  test("thanh công cụ luôn còn đúng một điểm dừng Tab, kể cả khi nút đang giữ nó bị vô hiệu hoá", async ({ page }) => {
    await devLogin(page, uniqueEmail());
    await submitSignup(page);
    await chooseRole(page, "Doanh nghiệp");
    await page.goto("/app/tin-tuyen-dung/moi");
    await dismissCookieBanner(page);
    const bar = toolbar(page, "Quyền lợi");
    await expect(bar).toBeVisible();
    await page.locator("#benefits").click();
    await page.keyboard.type("Một dòng");
    // Shift+Tab lên thanh công cụ, End tới nút dùng được cuối cùng (Hoàn tác vì chưa có gì để làm lại), Enter hoàn tác
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("End");
    await expect(tool(page, "Quyền lợi", "Hoàn tác")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#benefits")).not.toContainText("Một dòng");
    await expect(tool(page, "Quyền lợi", "Hoàn tác")).toBeDisabled();
    await expect(bar.locator('button[tabindex="0"]')).toHaveCount(1);
  });
});
