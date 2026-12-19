import { describe, expect, it } from "vitest";
import { CV_UPLOAD_MAX_BYTES, UPLOAD_MIN_DOC_VERSION, uploadFileTitle } from "@/lib/job-application";
import { containsIdNumber } from "@/lib/sensitive-id";
import { reviewCvText } from "@/server/cv/review";
import { UPLOAD_ID_NUMBER_MESSAGE, readCvForReview, readCvPdf } from "@/server/cv/upload";

/** PDF một trang tối thiểu với các dòng chữ ASCII (bảng xref đúng vị trí byte). */
function makePdf(lines: string[], extraCatalog = ""): Buffer {
  const stream = `BT /F1 11 Tf 14 TL 40 800 Td ${lines
    .map((l) => `(${l.replace(/[\\()]/g, "\\$&")}) Tj T*`)
    .join(" ")} ET`;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${extraCatalog}>>`,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = body.length;
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

const LINES = [
  "Nguyen Van A - a@example.com - 0912345678",
  "Kinh nghiem",
  "- Tang doanh so 30% trong 6 thang cho nhom 5 nguoi",
  "Ky nang: Excel, ban hang, cham soc khach hang",
];
const file = (bytes: Buffer, name = "cv.pdf") => new File([new Uint8Array(bytes)], name);

describe("readCvPdf - tệp CV để nộp", () => {
  it("nhận PDF có chữ và trả đúng byte gốc", async () => {
    const pdf = makePdf(LINES);
    const r = await readCvPdf(file(pdf));
    expect(r.bytes.equals(pdf)).toBe(true);
    expect(r.pages).toBe(1);
    expect(r.text).toContain("Tang doanh so 30%");
  });

  it.each([
    ["không phải PDF", file(Buffer.from("PK\u0003\u0004 khong phai pdf"), "cv.pdf"), /Chỉ nhận tệp PDF/],
    ["quá 5 MB", file(Buffer.alloc(CV_UPLOAD_MAX_BYTES + 1, "a")), /tối đa 5 MB/],
    ["hỏng", file(Buffer.from("%PDF-1.4\nrac")), /Không đọc được|gần như không có chữ/],
    ["ảnh quét (gần như không có chữ)", file(makePdf(["CV"])), /gần như không có chữ/],
    [
      "có mã lệnh",
      file(makePdf(LINES, "/OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> ")),
      /mã lệnh hoặc tệp đính kèm/,
    ],
  ])("từ chối tệp %s", async (_name, input, message) => {
    await expect(readCvPdf(input)).rejects.toThrow(message);
  });

  it("từ chối tệp có số CCCD trong nội dung hoặc trong tên tệp", async () => {
    await expect(readCvPdf(file(makePdf([...LINES, "CCCD: 001203004567"])))).rejects.toThrow(UPLOAD_ID_NUMBER_MESSAGE);
    await expect(readCvPdf(file(makePdf(LINES), "cv 001203004567.pdf"))).rejects.toThrow(UPLOAD_ID_NUMBER_MESSAGE);
  });
});

describe("readCvForReview", () => {
  it("chấm được PDF, không chặn số giấy tờ (không lưu gì) nhưng từ chối định dạng lạ", async () => {
    await expect(readCvForReview(file(makePdf([...LINES, "CCCD: 001203004567"])))).resolves.toMatchObject({ pages: 1 });
    await expect(readCvForReview(file(Buffer.from("xin chao"), "cv.txt"))).rejects.toThrow(/PDF hoặc Word/);
  });
});

describe("tên tệp dùng trong câu đồng ý", () => {
  it("bỏ đường dẫn, dấu nháy, ký tự điều khiển và cắt ngắn mà giữ đuôi", () => {
    expect(uploadFileTitle('C:\\tai-lieu\\CV "An"\n2026.pdf')).toBe("CV An 2026.pdf");
    expect(uploadFileTitle("a/b/CV.pdf")).toBe("CV.pdf");
    expect(uploadFileTitle("")).toBe("CV.pdf");
    const long = uploadFileTitle(`${"x".repeat(200)}.pdf`);
    expect(long.length).toBe(120);
    expect(long.endsWith(".pdf")).toBe(true);
    expect(UPLOAD_MIN_DOC_VERSION).toBe("1.7.0");
  });
});

describe("chữ do người dùng quyết định không làm treo máy chủ", () => {
  it("dò số giấy tờ trên chuỗi khoảng trắng rất dài vẫn nhanh, và vẫn bắt đúng các dạng cũ", () => {
    const started = performance.now();
    expect(containsIdNumber(`cccd${" ".repeat(50_000)}x`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(1000);
    for (const text of [
      "CCCD: 123456789",
      "cmnd số 123456789",
      "Hộ chiếu - B1234567",
      "passport no. C1234567",
      "cccd123456",
    ])
      expect(containsIdNumber(text), text).toBe(true);
  });

  it("chấm chữ dài không có khoảng ngắt vẫn nhanh", () => {
    const started = performance.now();
    reviewCvText(`${"a".repeat(30_000)}\n- ${".".repeat(30_000)}x`, { resultWords: ["tăng"], weakStarters: [] });
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
