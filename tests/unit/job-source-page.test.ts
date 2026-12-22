import { beforeEach, describe, expect, it, vi } from "vitest";

/* readSourcePage: từ HTML tải về tới chữ sạch đưa cho AI; trang không có chữ thì báo, không gọi AI với chuỗi rỗng. */

const fetchSourcePage = vi.fn<(url: string) => Promise<string>>();
vi.mock("@/server/jobposting/source-fetch", async () => {
  class SourceFetchError extends Error {
    readonly userMessage: string;
    constructor(message: string) {
      super(message);
      this.userMessage = message;
    }
  }
  return { SourceFetchError, fetchSourcePage: (url: string) => fetchSourcePage(url) };
});

import { readSourcePage } from "@/server/jobposting/source-page";
import { SourceFetchError } from "@/server/jobposting/source-fetch";

const longJob =
  "Phụ trách tìm kiếm và chăm sóc khách hàng doanh nghiệp, báo giá, theo dõi hợp đồng và phối hợp với bộ phận kỹ thuật để triển khai dịch vụ cho khách.";

beforeEach(() => {
  fetchSourcePage.mockReset();
});

describe("readSourcePage", () => {
  it("rút chữ của tin, che liên hệ và đường dẫn", async () => {
    fetchSourcePage.mockResolvedValue(
      `<html><body><nav>Trang chủ</nav><main><h1>Nhân viên kinh doanh</h1><p>${longJob}</p>
       <p>Yêu cầu: giao tiếp tốt, thành thạo tin học văn phòng, có tinh thần học hỏi và chịu được áp lực doanh số theo quý.</p>
       <p>Quyền lợi: lương thoả thuận theo năng lực, thưởng quý, bảo hiểm đầy đủ và được đào tạo bài bản khi vào làm việc.</p>
       <p>Gửi hồ sơ về tuyendung@congty.vn hoặc gọi 0912345678, xem https://congty.vn/ve-chung-toi</p></main></body></html>`,
    );
    const text = await readSourcePage("https://congty.vn/tuyen-dung");
    expect(fetchSourcePage).toHaveBeenCalledWith("https://congty.vn/tuyen-dung");
    expect(text).toContain("Nhân viên kinh doanh");
    expect(text).toContain("chăm sóc khách hàng doanh nghiệp");
    for (const leak of ["tuyendung@congty.vn", "0912345678", "congty.vn", "Trang chủ"]) expect(text).not.toContain(leak);
  });

  it("ưu tiên dữ liệu JobPosting có cấu trúc của trang", async () => {
    const ld = { "@type": "JobPosting", title: "Kế toán", description: longJob };
    fetchSourcePage.mockResolvedValue(
      `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><main>Chữ khác</main></body></html>`,
    );
    const text = await readSourcePage("https://congty.vn/ke-toan");
    expect(text).toContain("Job title: Kế toán");
    expect(text).not.toContain("Chữ khác");
  });

  it("trang gần như không có chữ (nội dung tải bằng JavaScript) thì báo cách dán tay", async () => {
    fetchSourcePage.mockResolvedValue('<html><body><div id="root"></div><script>window.app()</script></body></html>');
    const err = await readSourcePage("https://congty.vn/").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SourceFetchError);
    expect((err as SourceFetchError).userMessage).toMatch(/dán vào ô Ý chính/);
  });

  it("trang chỉ toàn thông tin liên hệ thì sau khi che không còn đủ chữ", async () => {
    fetchSourcePage.mockResolvedValue(
      "<html><body><main><p>Email: a@congty.vn</p><p>Hotline: 0912345678</p><p>Zalo: 0987654321</p></main></body></html>",
    );
    await expect(readSourcePage("https://congty.vn/lien-he")).rejects.toBeInstanceOf(SourceFetchError);
  });

  it("lỗi tải được chuyển nguyên cho người gọi", async () => {
    fetchSourcePage.mockRejectedValue(new SourceFetchError("Không tìm thấy trang này (lỗi 404)."));
    await expect(readSourcePage("https://congty.vn/khong-co")).rejects.toMatchObject({
      userMessage: "Không tìm thấy trang này (lỗi 404).",
    });
  });

  it("trang giống CV hay hồ sơ cá nhân thì từ chối, không đưa cho AI", async () => {
    fetchSourcePage.mockResolvedValue(
      `<html><body><main><h1>CURRICULUM VITAE</h1><p>Họ và tên: Nguyễn Văn An</p><p>Ngày sinh: 12/03/1996</p>
       <h2>Mục tiêu nghề nghiệp</h2><p>Trở thành kế toán trưởng trong ba năm tới tại một doanh nghiệp sản xuất.</p>
       <h2>Học vấn</h2><p>Đại học Kinh tế quốc dân, chuyên ngành Kế toán, tốt nghiệp loại khá năm 2018.</p>
       <h2>Kinh nghiệm làm việc</h2><p>2018 - 2022: Kế toán tổng hợp tại Công ty ABC, phụ trách sổ sách và báo cáo thuế.</p>
       <h2>Kỹ năng</h2><p>Excel, MISA, giao tiếp, làm việc nhóm.</p></main></body></html>`,
    );
    const err = await readSourcePage("https://congty.vn/ve-toi").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SourceFetchError);
    expect((err as SourceFetchError).userMessage).toMatch(/CV|hồ sơ cá nhân/);
  });

  it("dòng có liên hệ, tên lãnh đạo hay số giấy tờ bị bỏ nguyên dòng, phần mô tả việc còn lại", async () => {
    fetchSourcePage.mockResolvedValue(
      `<html><body><main><h1>Nhân viên kinh doanh</h1><p>${longJob}</p>
       <p>Yêu cầu: giao tiếp tốt, thành thạo tin học văn phòng, chịu được áp lực doanh số theo quý và làm việc nhóm hiệu quả.</p>
       <p>Giám đốc: Nguyễn Văn An</p><p>Liên hệ chị Lan để biết thêm</p><p>Zalo: 912 345 678</p><p>hr(at)congty(dot)vn</p>
       <p>CCCD: 0012 3456 7890</p><p>Hạn nộp hồ sơ 31/12/2026.</p></main></body></html>`,
    );
    const text = await readSourcePage("https://congty.vn/tuyen-dung");
    expect(text).toContain("chăm sóc khách hàng doanh nghiệp");
    expect(text).toContain("Hạn nộp hồ sơ 31/12/2026");
    expect(text).not.toMatch(/Nguyễn Văn An|chị Lan|912 345 678|congty|0012 3456/);
  });
});
