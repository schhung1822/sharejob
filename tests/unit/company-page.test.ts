import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  COMPANY_PAGE_MIN_PRIVACY_VERSION,
  COMPANY_PAGE_MIN_TERMS_VERSION,
  EMPTY_COMPANY_CONTENT,
  companyContentSchema,
  companyPageConsentText,
  companyWarnings,
  completeness,
  imageIdsOf,
  readCompanyContent,
  submitProblems,
  toCompanyForm,
} from "@/lib/company-page";
import { isDocVersionAtLeast } from "@/lib/job-application";

const LONG = "Chúng tôi làm phần mềm quản lý cho cửa hàng nhỏ. ".repeat(6);
const errorsOf = (input: unknown) => {
  const r = companyContentSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("khuôn nội dung trang công ty", () => {
  it("form trống lưu nháp được; lưu rồi đọc lại không đổi", () => {
    expect(readCompanyContent(EMPTY_COMPANY_CONTENT)).toEqual(EMPTY_COMPANY_CONTENT);
    const c = companyContentSchema.parse({ about: LONG, foundedYear: "2015", website: "congty.vn" });
    expect(c.foundedYear).toBe(2015);
    expect(c.website).toBe("https://congty.vn/");
    expect(companyContentSchema.parse(toCompanyForm(c))).toEqual(c);
  });

  it("dữ liệu hỏng thì trả null chứ không làm sập trang", () => {
    for (const bad of [null, undefined, "x", { values: "x" }, { photos: [{ id: "../a" }] }])
      expect(readCompanyContent(bad)).toBeNull();
  });

  it("mạng xã hội chỉ nhận đúng tên miền của mạng đó", () => {
    expect(errorsOf({ facebook: "facebook.com/congty" })).toEqual([]);
    expect(errorsOf({ facebook: "https://www.facebook.com/congty" })).toEqual([]);
    for (const url of ["https://facebook.com.lua-dao.vn/x", "https://notfacebook.com/x", "https://tiktok.com/@x"])
      expect(errorsOf({ facebook: url })).toEqual(["facebook"]);
  });

  it("website: không nhận javascript:, tên đăng nhập trong đường dẫn hay tên miền nội bộ", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,x", "https://a:b@congty.vn", "http://localhost"])
      expect(errorsOf({ website: url })).toEqual(["website"]);
  });

  it("ô tự do nào cũng chặn số giấy tờ", () => {
    const id = "CCCD 001099012345";
    expect(errorsOf({ about: id })).toEqual(["about"]);
    expect(errorsOf({ values: [{ title: "A", text: id }] })).toEqual(["values.0.text"]);
    expect(errorsOf({ perks: [{ type: "meal", text: id }] })).toEqual(["perks.0.text"]);
    expect(errorsOf({ photos: [{ id: "abcdefghij1", caption: id }] })).toEqual(["photos.0.caption"]);
  });

  it("dòng trống bị bỏ, dòng thiếu tên thì báo đúng dòng", () => {
    expect(
      companyContentSchema.parse({
        steps: [
          { title: "", text: "" },
          { title: "Gọi điện", text: "" },
        ],
      }).steps,
    ).toEqual([{ title: "Gọi điện", text: "" }]);
    expect(
      errorsOf({
        steps: [
          { title: "A", text: "" },
          { title: "", text: "mô tả" },
        ],
      }),
    ).toEqual(["steps.1.title"]);
  });

  it("năm thành lập phải là năm đã qua", () => {
    for (const y of ["abc", "1500", String(new Date().getFullYear() + 1), "2015.5"])
      expect(errorsOf({ foundedYear: y })).toEqual(["foundedYear"]);
  });
});

describe("gửi duyệt", () => {
  it("cần lời giới thiệu đủ dài, lĩnh vực và quy mô; ký hiệu định dạng không được tính", () => {
    expect(Object.keys(submitProblems(EMPTY_COMPANY_CONTENT, 150)).sort()).toEqual(["about", "fieldSlug", "sizeBand"]);
    const ok = companyContentSchema.parse({ about: LONG, fieldSlug: "cong-nghe", sizeBand: "10-49" });
    expect(submitProblems(ok, 150)).toEqual({});
    expect(submitProblems({ ...ok, about: "**a** ".repeat(40) }, 150).about).toContain("150");
  });

  it("danh sách mục đã có đổi theo nội dung", () => {
    const empty = toCompanyForm(EMPTY_COMPANY_CONTENT);
    expect(completeness(empty, 50).every((c) => !c.done)).toBe(true);
    expect(
      completeness({ ...empty, values: [{ title: "Nói thẳng", text: "" }] }, 50).find((c) => c.label === "Văn hoá"),
    ).toEqual({
      label: "Văn hoá",
      done: true,
    });
  });

  it("cảnh báo nội dung phân biệt đối xử ở mọi phần, kể cả giá trị và phúc lợi", () => {
    const at = (patch: object) => companyWarnings(companyContentSchema.parse(patch)).length;
    expect(at({ about: LONG })).toBe(0);
    expect(at({ culture: "Chỉ tuyển nữ, ngoại hình ưa nhìn" })).toBeGreaterThan(0);
    expect(at({ steps: [{ title: "Nộp hồ sơ", text: "Ứng viên đóng phí hồ sơ 200.000 đồng" }] })).toBeGreaterThan(0);
  });

  it("mã ảnh gồm logo, ảnh bìa và ảnh công ty", () => {
    const c = companyContentSchema.parse({
      logoId: "logo000001",
      coverId: "cover00001",
      photos: [{ id: "photo00001" }],
    });
    expect(imageIdsOf(c)).toEqual(["logo000001", "cover00001", "photo00001"]);
    expect(imageIdsOf(null)).toEqual([]);
  });

  it("đổi chữ câu đồng ý là đổi bằng chứng: phải cân nhắc sửa Chính sách bảo mật và test này", () => {
    expect(createHash("sha256").update(companyPageConsentText()).digest("hex").slice(0, 16)).toBe("f1b8c980516a722c");
  });

  it("văn bản trong dự án đã đủ phiên bản và có nêu trang công ty", () => {
    const doc = (f: string) => readFileSync(path.resolve(__dirname, `../../docs/legal/${f}`), "utf8");
    const version = (t: string) => t.match(/^version: (.+)$/m)![1]!.trim();
    const terms = doc("terms-of-service.md");
    const privacy = doc("privacy-policy.md");
    expect(isDocVersionAtLeast(version(terms), COMPANY_PAGE_MIN_TERMS_VERSION)).toBe(true);
    expect(isDocVersionAtLeast(version(privacy), COMPANY_PAGE_MIN_PRIVACY_VERSION)).toBe(true);
    expect(terms).toContain("4b.13. **Trang giới thiệu công ty.**");
    expect(privacy).toContain("| Trang giới thiệu công ty (chữ, logo, ảnh) |");
  });
});

describe("không lấy dữ liệu của hồ sơ xác minh", () => {
  it("mã trang công ty không đọc mã số thuế, tên pháp lý, địa chỉ trụ sở, người liên hệ; không gọi AI", () => {
    const root = path.resolve(__dirname, "../../src");
    for (const dir of ["server/company", "components/company"])
      for (const f of readdirSync(path.join(root, dir))) {
        const code = readFileSync(path.join(root, dir, f), "utf8");
        expect(code, f).not.toMatch(/taxCode|legalName|hqAddressEnc|contactEnc|idNumberEnc|@\/server\/ai/);
      }
  });
});
