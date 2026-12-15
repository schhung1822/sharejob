import { describe, expect, it } from "vitest";
import {
  EMPLOYER_COMMITMENTS,
  EMPLOYER_METHODS,
  checkEmailDomain,
  employerCommitmentText,
  employerNoteSchema,
  employerProfileSchema,
  emailDomain,
  missingForSubmit,
  normalizeVnPhone,
  statusAfterEdit,
  statusAfterPostingIdentityChange,
  websiteHost,
} from "@/lib/employer-verify";

const FULL = {
  companyName: "Công ty Ví Dụ",
  legalName: "CÔNG TY TNHH VÍ DỤ",
  taxCode: "0312345678",
  hqAddress: "12 Nguyễn Huệ, Quận 1",
  website: "https://vidu.vn",
  fieldSlug: "cong-nghe-thong-tin",
  sizeBand: "10-49",
  provinceSlug: "ho-chi-minh",
  contactName: "Nguyễn Văn An",
  contactTitle: "Trưởng phòng nhân sự",
  contactEmail: "an@vidu.vn",
  contactPhone: "0901 234 567",
  commitAuthorized: true,
  commitNoFee: true,
  commitDataProtection: true,
  commitContact: true,
};

describe("employerProfileSchema - lưu nháp và gửi xác minh", () => {
  it("lưu nháp: chỉ cần tên công ty", () => {
    const r = employerProfileSchema.safeParse({ companyName: "Công ty Ví Dụ" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.submit).toBe(false);
  });

  it("lưu nháp vẫn kiểm tra định dạng trường đã điền", () => {
    for (const patch of [
      { contactEmail: "khong-phai-email" },
      { website: "vidu.vn" },
      { contactPhone: "123" },
      { taxCode: "12" },
    ]) {
      expect(employerProfileSchema.safeParse({ companyName: "Công ty Ví Dụ", ...patch }).success).toBe(false);
    }
  });

  it("gửi xác minh: đủ thông tin và bốn cam kết thì hợp lệ", () => {
    expect(employerProfileSchema.safeParse({ ...FULL, submit: true }).success).toBe(true);
  });

  it("gửi xác minh: thiếu trường nào báo đúng trường đó", () => {
    const r = employerProfileSchema.safeParse({ ...FULL, legalName: "", contactEmail: "", submit: true });
    expect(r.success).toBe(false);
    if (!r.success) {
      const paths = r.error.issues.map((i) => i.path[0]);
      expect(paths).toContain("legalName");
      expect(paths).toContain("contactEmail");
      expect(paths).not.toContain("hqAddress");
    }
  });

  it.each([["commitAuthorized"], ["commitNoFee"], ["commitDataProtection"], ["commitContact"]])(
    "gửi xác minh: thiếu cam kết %s",
    (key) => {
      const r = employerProfileSchema.safeParse({ ...FULL, [key]: false, submit: true });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues.map((i) => i.path[0])).toContain("commitments");
    },
  );

  it("lưu nháp không cần cam kết", () => {
    expect(
      employerProfileSchema.safeParse({
        ...FULL,
        commitAuthorized: false,
        commitNoFee: false,
        commitDataProtection: false,
        commitContact: false,
      }).success,
    ).toBe(true);
  });

  it("mã số thuế 12 số (trùng số căn cước) bị từ chối ở cả hai chế độ", () => {
    expect(employerProfileSchema.safeParse({ ...FULL, taxCode: "012345678901" }).success).toBe(false);
    expect(employerProfileSchema.safeParse({ ...FULL, taxCode: "012345678901", submit: true }).success).toBe(false);
  });

  it("ô tự do không nhận số giấy tờ", () => {
    for (const key of ["companyName", "legalName", "hqAddress", "contactName", "contactTitle"] as const) {
      const r = employerProfileSchema.safeParse({ ...FULL, [key]: "Số CCCD 012345678901" });
      expect(r.success, key).toBe(false);
    }
  });

  it("số điện thoại ở nhiều dạng đều về 10 số", () => {
    for (const v of ["0901 234 567", "0901.234.567", "+84 901 234 567", "84901234567", "0084901234567"]) {
      expect(normalizeVnPhone(v)).toBe("0901234567");
    }
    expect(employerProfileSchema.safeParse({ ...FULL, contactPhone: "+84 901 234 567" }).success).toBe(true);
  });
});

describe("đối chiếu tên miền email với website", () => {
  it("cùng tên miền (kể cả tên miền con)", () => {
    expect(checkEmailDomain("an@vidu.vn", "https://vidu.vn")).toEqual({ result: "match", domain: "vidu.vn" });
    expect(checkEmailDomain("an@vidu.vn", "https://www.vidu.vn/tuyen-dung")).toMatchObject({ result: "match" });
    expect(checkEmailDomain("an@mail.vidu.vn", "https://vidu.vn")).toMatchObject({ result: "match" });
    expect(checkEmailDomain("an@vidu.vn", "https://tuyendung.vidu.vn")).toMatchObject({ result: "match" });
  });

  it("khác tên miền", () => {
    expect(checkEmailDomain("an@congty-khac.vn", "https://vidu.vn")).toEqual({
      result: "mismatch",
      emailDomain: "congty-khac.vn",
      host: "vidu.vn",
    });
  });

  it("không khớp nhầm tên miền chỉ trùng đuôi chuỗi", () => {
    expect(checkEmailDomain("an@vidu.vn", "https://khongvidu.vn")).toMatchObject({ result: "mismatch" });
    expect(checkEmailDomain("an@notvidu.vn", "https://vidu.vn")).toMatchObject({ result: "mismatch" });
  });

  it("email miễn phí không dùng làm bằng chứng", () => {
    expect(checkEmailDomain("an@gmail.com", "https://vidu.vn")).toEqual({
      result: "free_mail",
      emailDomain: "gmail.com",
    });
    expect(checkEmailDomain("an@yahoo.com.vn", "https://vidu.vn")).toMatchObject({ result: "free_mail" });
  });

  it("website là mạng xã hội hoặc trang dùng chung thì không đối chiếu được", () => {
    expect(checkEmailDomain("an@vidu.vn", "https://www.facebook.com/vidu")).toEqual({
      result: "shared_site",
      host: "facebook.com",
    });
    expect(checkEmailDomain("an@vidu.vn", "https://vidu.wixsite.com/trang")).toMatchObject({ result: "shared_site" });
  });

  it("thiếu hoặc sai dữ liệu: missing", () => {
    expect(checkEmailDomain("", "https://vidu.vn")).toEqual({ result: "missing" });
    expect(checkEmailDomain("an@vidu.vn", "")).toEqual({ result: "missing" });
    expect(checkEmailDomain("khong-co-a-cong", "javascript:alert(1)")).toEqual({ result: "missing" });
  });

  it("bóc tên miền và máy chủ", () => {
    expect(emailDomain("An@ViDu.VN")).toBe("vidu.vn");
    expect(emailDomain("khong-hop-le")).toBeNull();
    expect(websiteHost("https://WWW.Vidu.vn/abc?x=1")).toBe("vidu.vn");
    expect(websiteHost("ftp://vidu.vn")).toBeNull();
  });
});

describe("statusAfterEdit - trạng thái sau khi người đăng lưu hồ sơ", () => {
  it("lưu nháp giữ nguyên trạng thái khi không đổi thông tin pháp lý", () => {
    for (const s of ["DRAFT", "PENDING", "NEEDS_INFO", "VERIFIED", "REJECTED"] as const) {
      expect(statusAfterEdit(s, { identityChanged: false, submit: false })).toEqual({
        ok: true,
        status: s,
        resetVerification: false,
        submitted: false,
      });
    }
  });

  it("gửi xác minh từ nháp, cần bổ sung, bị từ chối hoặc đang chờ: về Chờ xác minh", () => {
    for (const s of ["DRAFT", "PENDING", "NEEDS_INFO", "REJECTED"] as const) {
      expect(statusAfterEdit(s, { identityChanged: true, submit: true })).toEqual({
        ok: true,
        status: "PENDING",
        resetVerification: false,
        submitted: true,
      });
    }
  });

  it("doanh nghiệp đã xác minh: sửa thông tin hiển thị rồi gửi thì vẫn Đã xác minh", () => {
    expect(statusAfterEdit("VERIFIED", { identityChanged: false, submit: true })).toEqual({
      ok: true,
      status: "VERIFIED",
      resetVerification: false,
      submitted: false,
    });
  });

  it("doanh nghiệp đã xác minh: đổi mã số thuế hoặc tên pháp lý thì phải gửi lại, và mất xác minh", () => {
    expect(statusAfterEdit("VERIFIED", { identityChanged: true, submit: true })).toEqual({
      ok: true,
      status: "PENDING",
      resetVerification: true,
      submitted: true,
    });
    expect(statusAfterEdit("VERIFIED", { identityChanged: true, submit: false })).toEqual({
      ok: false,
      reason: "RESUBMIT_REQUIRED",
    });
  });

  it("đổi thông tin từ form đăng tin: chỉ hạ doanh nghiệp đã xác minh về Chờ xác minh", () => {
    expect(statusAfterPostingIdentityChange("VERIFIED")).toBe("PENDING");
    for (const s of ["DRAFT", "PENDING", "NEEDS_INFO", "REJECTED"] as const)
      expect(statusAfterPostingIdentityChange(s)).toBe(s);
  });
});

describe("cam kết và lời nhắn", () => {
  it("chuỗi băm làm bằng chứng gồm đủ bốn cam kết và câu phạm vi sử dụng", () => {
    const text = employerCommitmentText();
    expect(EMPLOYER_COMMITMENTS).toHaveLength(4);
    for (const c of EMPLOYER_COMMITMENTS) expect(text).toContain(c.text);
    expect(text).toContain("không hiển thị công khai");
    // Người liên hệ có thể là người khác: phải có cam kết riêng về việc họ đồng ý
    expect(EMPLOYER_COMMITMENTS.some((c) => c.key === "contactConsent" && c.text.includes("đồng ý"))).toBe(true);
    // Ổn định giữa các lần gọi: mã băm lưu trong ConsentRecord phải tái tạo được
    expect(employerCommitmentText()).toBe(text);
  });

  it("không có cách xác nhận bằng giấy giới thiệu (hay in số CCCD, nhận ngoài hệ thống)", () => {
    expect([...EMPLOYER_METHODS]).toEqual(["EMAIL_DOMAIN", "PHONE_CALL"]);
  });

  it("lời nhắn: 5-300 ký tự, không số giấy tờ", () => {
    expect(employerNoteSchema.safeParse("Bổ sung website chính thức.").success).toBe(true);
    expect(employerNoteSchema.safeParse("ngắn").success).toBe(false);
    expect(employerNoteSchema.safeParse("x".repeat(301)).success).toBe(false);
    expect(employerNoteSchema.safeParse("CCCD 012345678901 không khớp.").success).toBe(false);
  });

  it("missingForSubmit liệt kê trường còn thiếu theo thứ tự trên form", () => {
    expect(missingForSubmit({})).toEqual([
      "Tên pháp lý",
      "Mã số thuế",
      "Địa chỉ trụ sở",
      "Website hoặc fanpage",
      "Ngành",
      "Quy mô",
      "Tỉnh/thành",
      "Người liên hệ",
      "Chức danh",
      "Email công việc",
    ]);
    const strings: Record<string, string> = {};
    for (const [k, v] of Object.entries(FULL)) if (typeof v === "string") strings[k] = v;
    expect(missingForSubmit(strings)).toEqual([]);
  });
});
