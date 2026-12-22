import { beforeEach, describe, expect, it, vi } from "vitest";

/* Tải trang do người đăng tin dán: chặn chuyển hướng vào mạng nội bộ, đổi địa chỉ lúc phân giải, trang quá lớn / sai loại. */

const dnsLookup = vi.fn();
vi.mock("node:dns", () => ({ default: { lookup: (...args: unknown[]) => dnsLookup(...args) } }));

import {
  SourceFetchError,
  fetchSourcePage,
  guardedLookup,
  type RawResponse,
  type Transport,
} from "@/server/jobposting/source-fetch";
import { scrubSourceText } from "@/server/jobposting/source-page";

const html = (body: string, over: Partial<RawResponse> = {}): RawResponse => ({
  status: 200,
  contentType: "text/html; charset=utf-8",
  location: "",
  body: Buffer.from(body, "utf-8"),
  ...over,
});
const redirect = (location: string, status = 302): RawResponse => html("", { status, location });

/** Transport giả: trả lần lượt các phản hồi và ghi lại địa chỉ đã gọi. */
function script(...responses: RawResponse[]) {
  const calls: string[] = [];
  const transport: Transport = async (url) => {
    calls.push(url.toString());
    const next = responses.shift();
    if (!next) throw new Error("không còn phản hồi giả");
    return next;
  };
  return { transport, calls };
}
const message = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof SourceFetchError) return e.userMessage;
    throw e;
  }
  throw new Error("lẽ ra phải lỗi");
};

describe("fetchSourcePage", () => {
  it("trả HTML của trang công khai", async () => {
    const { transport, calls } = script(html("<p>Tuyển kế toán</p>"));
    expect(await fetchSourcePage("https://congty.vn/tuyen-dung", transport)).toBe("<p>Tuyển kế toán</p>");
    expect(calls).toEqual(["https://congty.vn/tuyen-dung"]);
  });

  it("địa chỉ không hợp lệ bị chặn trước khi gọi mạng", async () => {
    const { transport, calls } = script(html("x"));
    for (const raw of ["http://127.0.0.1/", "http://localhost/", "https://www.facebook.com/x", "ftp://a.vn/", ""])
      await expect(fetchSourcePage(raw, transport)).rejects.toBeInstanceOf(SourceFetchError);
    expect(calls).toEqual([]);
  });

  it("theo chuyển hướng (kể cả đường dẫn tương đối) và kiểm tra lại từng bước", async () => {
    const { transport, calls } = script(redirect("/vi/tuyen-dung", 301), redirect("https://www.congty.vn/job?id=1", 308), html("ok"));
    expect(await fetchSourcePage("https://congty.vn/", transport)).toBe("ok");
    expect(calls).toEqual(["https://congty.vn/", "https://congty.vn/vi/tuyen-dung", "https://www.congty.vn/job?id=1"]);
  });

  it.each([
    "http://127.0.0.1:80/",
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost/admin",
    "http://[::1]/",
    "http://10.0.0.1/",
    "http://2130706433/",
    "https://www.facebook.com/congty",
    "https://congty.vn:8443/",
    "file:///etc/passwd",
    "gopher://congty.vn/",
  ])("chuyển hướng sang %s bị chặn, không gọi tiếp", async (target) => {
    const { transport, calls } = script(redirect(target), html("bí mật nội bộ"));
    await expect(fetchSourcePage("https://congty.vn/", transport)).rejects.toBeInstanceOf(SourceFetchError);
    expect(calls).toEqual(["https://congty.vn/"]);
  });

  it("chuyển hướng quá 3 lần thì dừng", async () => {
    const { transport, calls } = script(
      redirect("/a"),
      redirect("/b"),
      redirect("/c"),
      redirect("/d"),
      html("không bao giờ tới"),
    );
    expect(await message(fetchSourcePage("https://congty.vn/", transport))).toMatch(/quá nhiều lần/);
    expect(calls).toHaveLength(4);
  });

  it("không đọc trang cá nhân, kể cả khi bị chuyển hướng tới đó", async () => {
    for (const raw of [
      "https://docs.google.com/document/d/abc/edit",
      "https://drive.google.com/file/d/abc/view",
      "https://www.topcv.vn/xem-cv/abc123",
      "https://github.com/ten-nguoi-dung",
      "https://medium.com/@ten-nguoi-dung",
      "https://congty.vn/ho-so?email=nguyenvana@gmail.com",
      "https://congty.vn/lien-he/0912345678",
    ]) {
      const { transport, calls } = script(html("x"));
      await expect(fetchSourcePage(raw, transport)).rejects.toBeInstanceOf(SourceFetchError);
      expect(calls).toEqual([]);
    }
    const { transport, calls } = script(redirect("https://docs.google.com/document/d/abc/edit"), html("bí mật"));
    expect(await message(fetchSourcePage("https://congty.vn/", transport))).toMatch(/CV|cá nhân/i);
    expect(calls).toEqual(["https://congty.vn/"]);
  });

  it("không đọc khi trang https chuyển xuống http, nhưng http sang https thì được", async () => {
    const down = script(redirect("http://congty.vn/tuyen-dung"), html("không tới được"));
    expect(await message(fetchSourcePage("https://congty.vn/", down.transport))).toMatch(/https/);
    expect(down.calls).toEqual(["https://congty.vn/"]);
    const up = script(redirect("https://congty.vn/tuyen-dung"), html("ok"));
    expect(await fetchSourcePage("http://congty.vn/", up.transport)).toBe("ok");
  });

  it("tối đa 3 lần tải chạy cùng lúc, lần thứ 4 bị từ chối ngay và chỗ được trả lại khi xong", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const slow: Transport = async () => {
      await gate;
      return html("<p>xong</p>");
    };
    const running = [1, 2, 3].map((i) => fetchSourcePage(`https://congty.vn/${i}`, slow));
    await Promise.resolve();
    const { transport } = script(html("không được gọi"));
    expect(await message(fetchSourcePage("https://congty.vn/4", transport))).toMatch(/nhiều trang cùng lúc/);
    release();
    await Promise.all(running);
    expect(await fetchSourcePage("https://congty.vn/5", script(html("ok")).transport)).toBe("ok");
  });

  it("chuyển hướng không có Location thì coi như phản hồi lỗi, không treo", async () => {
    const { transport } = script(html("", { status: 302, location: "" }));
    expect(await message(fetchSourcePage("https://congty.vn/", transport))).toMatch(/lỗi \(302\)/);
  });

  it.each([
    [401, /cần đăng nhập/],
    [403, /cần đăng nhập/],
    [404, /404/],
    [410, /404/],
    [429, /giới hạn truy cập/],
    [500, /lỗi \(500\)/],
    [503, /lỗi \(503\)/],
  ])("mã %i cho lời nhắn tiếng Việt dễ hiểu", async (status, pattern) => {
    const { transport } = script(html("x", { status }));
    expect(await message(fetchSourcePage("https://congty.vn/", transport))).toMatch(pattern);
  });

  it("chỉ nhận trang web: PDF, ảnh, JSON bị từ chối", async () => {
    for (const contentType of ["application/pdf", "image/png", "application/json", "application/octet-stream", ""]) {
      const { transport } = script(html("x", { contentType }));
      expect(await message(fetchSourcePage("https://congty.vn/a.pdf", transport))).toMatch(/không phải trang web/);
    }
    for (const contentType of ["text/html", "TEXT/HTML; charset=UTF-8", "application/xhtml+xml", "text/plain"]) {
      const { transport } = script(html("ok", { contentType }));
      expect(await fetchSourcePage("https://congty.vn/", transport)).toBe("ok");
    }
  });

  it("đọc đúng bảng mã khai báo ở tiêu đề hoặc ở thẻ meta, bảng mã lạ thì dùng UTF-8", async () => {
    const latin = Buffer.from("Caf\xe9 tuyển", "latin1");
    const { transport: a } = script(html("", { contentType: "text/html; charset=iso-8859-1", body: Buffer.from("Caf\xe9", "latin1") }));
    expect(await fetchSourcePage("https://congty.vn/", a)).toBe("Café");
    const meta = Buffer.concat([Buffer.from('<meta charset="windows-1252">', "latin1"), Buffer.from("Caf\xe9", "latin1")]);
    const { transport: b } = script(html("", { contentType: "text/html", body: meta }));
    expect(await fetchSourcePage("https://congty.vn/", b)).toContain("Café");
    const { transport: c } = script(html("", { contentType: "text/html; charset=khong-co-that", body: Buffer.from("Tuyển dụng") }));
    expect(await fetchSourcePage("https://congty.vn/", c)).toBe("Tuyển dụng");
    expect(latin.length).toBeGreaterThan(0);
  });

  it("lỗi mạng cho lời nhắn riêng, không lộ chi tiết kỹ thuật", async () => {
    const fail = (code: string): Transport => async () => {
      throw Object.assign(new Error(`chi tiết nội bộ ${code}`), { code });
    };
    expect(await message(fetchSourcePage("https://khong-co.vn/", fail("ENOTFOUND")))).toMatch(/Không tìm thấy trang web/);
    expect(await message(fetchSourcePage("https://khong-co.vn/", fail("EAI_AGAIN")))).toMatch(/Không tìm thấy trang web/);
    expect(await message(fetchSourcePage("https://x.vn/", fail("CERT_HAS_EXPIRED")))).toMatch(/Chứng chỉ/);
    expect(await message(fetchSourcePage("https://x.vn/", fail("DEPTH_ZERO_SELF_SIGNED_CERT")))).toMatch(/Chứng chỉ/);
    expect(await message(fetchSourcePage("https://x.vn/", fail("SOURCE_BLOCKED")))).toMatch(/không phải trang web công khai/);
    const timeout = await message(fetchSourcePage("https://x.vn/", fail("ETIMEDOUT")));
    expect(timeout).toMatch(/không phản hồi kịp/);
    expect(timeout).not.toMatch(/chi tiết nội bộ|ETIMEDOUT/);
  });
});

describe("guardedLookup (chống đổi địa chỉ lúc phân giải)", () => {
  const run = (hostname: string, options: { all?: boolean } = {}) =>
    new Promise<{ err: (Error & { code?: string }) | null; address: unknown; family: unknown }>((resolve) => {
      (guardedLookup as unknown as (h: string, o: object, cb: (...a: unknown[]) => void) => void)(
        hostname,
        options,
        (err: unknown, address: unknown, family: unknown) => resolve({ err: err as never, address, family }),
      );
    });
  const answer = (...addresses: Array<[string, number]>) =>
    dnsLookup.mockImplementation((_h: string, _o: unknown, cb: (e: null, a: unknown) => void) =>
      cb(null, addresses.map(([address, family]) => ({ address, family }))),
    );

  beforeEach(() => {
    dnsLookup.mockReset();
  });

  it("cho kết nối khi mọi địa chỉ đều công khai, dùng chính địa chỉ đã kiểm tra", async () => {
    answer(["8.8.8.8", 4], ["2606:4700:4700::1111", 6]);
    expect(await run("congty.vn")).toMatchObject({ err: null, address: "8.8.8.8", family: 4 });
    const all = await run("congty.vn", { all: true });
    expect(all.err).toBeNull();
    expect(all.address).toEqual([
      { address: "8.8.8.8", family: 4 },
      { address: "2606:4700:4700::1111", family: 6 },
    ]);
    expect(dnsLookup.mock.calls[0]![1]).toMatchObject({ all: true, verbatim: true });
  });

  it.each([
    ["tên miền trỏ về máy chủ nội bộ", [["127.0.0.1", 4]]],
    ["tên miền trỏ vào mạng riêng", [["192.168.1.10", 4]]],
    ["tên miền trỏ vào dịch vụ siêu dữ liệu đám mây", [["169.254.169.254", 4]]],
    ["một địa chỉ công khai lẫn một địa chỉ nội bộ", [["8.8.8.8", 4], ["10.0.0.5", 4]]],
    ["IPv6 nội bộ", [["::1", 6]]],
    ["IPv4 viết trong IPv6", [["::ffff:127.0.0.1", 6]]],
    ["không có địa chỉ nào", []],
  ] as Array<[string, Array<[string, number]>]>)("từ chối: %s", async (_name, addresses) => {
    answer(...addresses);
    const r = await run("ke-tan-cong.example");
    expect(r.err?.code).toBe("SOURCE_BLOCKED");
    expect(r.address).toBe("");
  });

  it("lỗi phân giải được chuyển tiếp để báo 'không tìm thấy'", async () => {
    dnsLookup.mockImplementation((_h: string, _o: unknown, cb: (e: Error) => void) =>
      cb(Object.assign(new Error("not found"), { code: "ENOTFOUND" })),
    );
    expect((await run("khong-co.example")).err?.code).toBe("ENOTFOUND");
  });
});

describe("scrubSourceText", () => {
  it("che email, số điện thoại, số giấy tờ và mọi đường dẫn trước khi đưa cho AI", () => {
    const text = [
      "Nhân viên kế toán tổng hợp tại văn phòng.",
      "Gửi CV về hr@congty.vn hoặc gọi 0912345678.",
      "Xem thêm tại https://congty.vn/tuyen-dung và www.facebook.com/congty",
      "Số CCCD của người liên hệ: 012345678901",
      "Quyền lợi: thưởng quý, bảo hiểm đầy đủ.",
    ].join("\n");
    const out = scrubSourceText(text);
    expect(out).toContain("Nhân viên kế toán tổng hợp");
    expect(out).toContain("Quyền lợi: thưởng quý");
    for (const leak of ["hr@congty.vn", "0912345678", "congty.vn", "facebook.com", "012345678901", "https://", "www."])
      expect(out).not.toContain(leak);
  });

  it("bỏ cả dòng còn dấu hiệu liên hệ sau khi che, ví dụ email viết lách hoặc số có dấu cách", () => {
    const out = scrubSourceText(
      ["Mô tả công việc chính", "Liên hệ: nguyen.van.a@gmail.com", "Hotline 0 9 1 2 3 4 5 6 7 8", "Yêu cầu: tốt nghiệp đại học"].join("\n"),
    );
    expect(out).toContain("Mô tả công việc chính");
    expect(out).toContain("Yêu cầu: tốt nghiệp đại học");
    expect(out).not.toMatch(/@|gmail/);
  });

  const KEEP = "Phụ trách sổ sách kế toán và báo cáo thuế hằng tháng.";
  it.each([
    ["điện thoại có mã vùng và số 0 trong ngoặc", "Gọi +84 (0) 912 345 678 để đặt lịch"],
    ["điện thoại đầu 0084", "Điện thoại 0084912345678"],
    ["điện thoại ngăn bằng dấu gạch chéo", "0912/345/678"],
    ["điện thoại có dấu ngoặc", "(0912) 345 678"],
    ["điện thoại ngăn bằng gạch ngang dài", "0912\u2013345\u2013678"],
    ["điện thoại ngăn bằng gạch nối không ngắt", "0912\u2011345\u2011678"],
    ["điện thoại chen ký tự rộng bằng không", "09\u200b12\u00ad345\u200c678"],
    ["Zalo thiếu số 0 đầu", "Zalo: 912 345 678"],
    ["đường dây nóng 1900", "1900 636 468"],
    ["số nước ngoài", "+65 6123 4567"],
    ["email viết (at) (dot)", "hr(at)congty(dot)vn"],
    ["email dấu @ toàn chiều rộng", "hr\uff20congty.vn"],
    ["email mã &commat;", "hr&commat;congty.vn"],
    ["email chen ký tự rộng bằng không", "hr@con\u200cgty.vn"],
    ["email phần tên có dấu", "nguyễn.văn.an@congty.vn"],
    ["CMND có nhãn", "CMND: 123456789"],
    ["hộ chiếu có nhãn", "Hộ chiếu: B1234567"],
    ["CCCD chia nhóm bốn", "CCCD: 0012 3456 7890"],
    ["mã số thuế không bắt đầu bằng 0", "Mã số thuế: 1801234567"],
    ["số tài khoản", "STK 1234567890123 tại Vietcombank"],
    ["tên lãnh đạo có chức danh", "Giám đốc: Nguyễn Văn An"],
    ["người liên hệ có kính ngữ", "Liên hệ chị Lan để được hướng dẫn"],
    ["tên có kính ngữ tiếng Anh", "Mr. Minh sẽ phỏng vấn bạn"],
    ["Skype", "Skype: live:nguyenvana"],
    ["Telegram", "Telegram: @nguyenvana"],
  ])("bỏ dòng có %s", (_name, line) => {
    const out = scrubSourceText([KEEP, line].join("\n"));
    expect(out).toContain("Phụ trách sổ sách kế toán");
    expect(out).not.toContain(line);
    expect(out).not.toMatch(/912|345|636|6123|congty|1801|1234|B1234567|Nguyễn Văn An|chị Lan|Minh|nguyenvana/);
  });

  it("không bỏ nhầm dòng bình thường: năm, mức lương, tên tỉnh, kinh nghiệm", () => {
    const lines = [
      "Mức lương từ 12 đến 18 triệu mỗi tháng, thưởng theo quý.",
      "Làm việc tại Bà Rịa - Vũng Tàu, từ thứ hai đến thứ sáu.",
      "Yêu cầu tối thiểu 2 năm kinh nghiệm, thành thạo Excel và MISA.",
      "Công ty thành lập năm 2012, quy mô 150 nhân sự.",
    ];
    const out = scrubSourceText(lines.join("\n"));
    for (const line of lines) expect(out).toContain(line);
  });

  it("bỏ ký tự vô hình (ký tự 'thẻ' U+E0000, đổi chiều chữ, rộng bằng không) khỏi chữ đưa cho AI", () => {
    const hidden = String.fromCodePoint(0xe0049, 0xe0067, 0xe006e) + "\u202e\u200d\ufeff";
    const out = scrubSourceText(`Kế toán tổng hợp${hidden} cho khối văn phòng`);
    expect(out).toBe("Kế toán tổng hợp cho khối văn phòng");
  });

  it("cắt theo giới hạn độ dài", () => {
    const out = scrubSourceText(Array.from({ length: 3000 }, (_, i) => `Dòng ${i} mô tả công việc`).join("\n"));
    expect(out.length).toBeLessThanOrEqual(6000);
  });
});
