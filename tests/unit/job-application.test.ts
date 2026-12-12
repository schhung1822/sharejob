import { describe, expect, it } from "vitest";
import { ID_NUMBER_MESSAGE } from "@/lib/sensitive-id";
import {
  APPLICATION_AI_NOTE,
  APPLICATION_MESSAGE_MAX,
  APPLICATION_MIN_DOC_VERSION,
  APPLICATION_WITHDRAW_NOTE,
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  APPLY_BLOCK_MESSAGES,
  applyFaqAnswer,
  applicationShareNotes,
  applyInputSchema,
  buildApplicationConsent,
  canApply,
  canViewApplicationFile,
  compareSemver,
  cvSharingFaqAnswer,
  isApplicationActive,
  isDocVersionAtLeast,
  parseSemver,
} from "@/lib/job-application";
import { settingSchemas } from "@/server/settings";

describe("trạng thái hồ sơ ứng tuyển", () => {
  it("đủ 8 trạng thái, nhãn tiếng Việt khác nhau, mỗi trạng thái có tông màu", () => {
    expect(APPLICATION_STATUSES).toHaveLength(8);
    const labels = APPLICATION_STATUSES.map((s) => APPLICATION_STATUS_LABELS[s]);
    expect(new Set(labels).size).toBe(8);
    expect(labels).toEqual([
      "Đã nộp",
      "Nhà tuyển dụng đã xem",
      "Vào danh sách rút gọn",
      "Mời phỏng vấn",
      "Đã gửi đề nghị",
      "Đã nhận việc",
      "Chưa phù hợp",
      "Đã rút",
    ]);
    for (const s of APPLICATION_STATUSES) expect(APPLICATION_STATUS_TONES[s]).toBeTruthy();
  });

  it("chỉ hồ sơ đã rút là không còn hiệu lực", () => {
    expect(APPLICATION_STATUSES.filter((s) => !isApplicationActive(s))).toEqual(["WITHDRAWN"]);
  });
});

describe("dữ liệu nộp hồ sơ", () => {
  const valid = {
    slug: "ke-toan-abc12345",
    cvId: "cm1234567890abcdefghij",
    message: "",
    consentShare: true,
    consentText: "Tôi đồng ý chia sẻ CV.",
  };

  it("nhận dữ liệu hợp lệ; lời nhắn mặc định rỗng và được cắt khoảng trắng", () => {
    expect(applyInputSchema.parse({ ...valid, message: undefined }).message).toBe("");
    expect(applyInputSchema.parse({ ...valid, message: "  Chào anh chị  " }).message).toBe("Chào anh chị");
  });

  it("bắt buộc đồng ý chia sẻ: thiếu, false hoặc chuỗi đều bị từ chối", () => {
    for (const consentShare of [false, undefined, "true", 1]) {
      const r = applyInputSchema.safeParse({ ...valid, consentShare });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("consentShare");
    }
  });

  it("bắt buộc kèm đúng câu đồng ý đã hiển thị (để máy chủ đối chiếu), tối đa 2000 ký tự", () => {
    expect(applyInputSchema.safeParse({ ...valid, consentText: undefined }).success).toBe(false);
    expect(applyInputSchema.safeParse({ ...valid, consentText: "a".repeat(2001) }).success).toBe(false);
    expect(applyInputSchema.safeParse({ ...valid, consentText: "a".repeat(2000) }).success).toBe(true);
  });

  it("lời nhắn tối đa 1000 ký tự", () => {
    expect(APPLICATION_MESSAGE_MAX).toBe(1000);
    expect(applyInputSchema.safeParse({ ...valid, message: "a".repeat(1000) }).success).toBe(true);
    const r = applyInputSchema.safeParse({ ...valid, message: "a".repeat(1001) });
    expect(r.success).toBe(false);
  });

  it("lời nhắn không được chứa số CCCD hay số giấy tờ tuỳ thân", () => {
    for (const message of ["Số CCCD của tôi là 001234567890", "CMND số: 123456789", "Hộ chiếu B1234567"]) {
      const r = applyInputSchema.safeParse({ ...valid, message });
      expect(r.success, message).toBe(false);
      if (!r.success) expect(r.error.issues[0]?.message).toBe(ID_NUMBER_MESSAGE);
    }
    // Số tiền, năm kinh nghiệm... không bị nhầm
    expect(
      applyInputSchema.safeParse({ ...valid, message: "Mong muốn lương 15.000.000 đồng, 5 năm kinh nghiệm" }).success,
    ).toBe(true);
  });

  it("mã tin và mã CV phải đúng dạng - chặn chuỗi lạ", () => {
    expect(applyInputSchema.safeParse({ ...valid, slug: "../admin" }).success).toBe(false);
    expect(applyInputSchema.safeParse({ ...valid, slug: "" }).success).toBe(false);
    expect(applyInputSchema.safeParse({ ...valid, cvId: "" }).success).toBe(false);
    expect(applyInputSchema.safeParse({ ...valid, cvId: "a b; drop table" }).success).toBe(false);
  });
});

describe("canApply - tin có nhận hồ sơ của người này lúc này không", () => {
  const NOW = new Date("2026-12-12T03:00:00Z");
  const base = {
    enabled: true,
    posting: { status: "PUBLISHED", deadline: new Date("2027-01-01T00:00:00Z"), acceptApplications: true },
    employerVerified: true,
    ownerStatus: "ACTIVE",
    ownerId: "owner",
    applicantId: "candidate",
    now: NOW,
  };

  it("đủ điều kiện thì cho nộp", () => {
    expect(canApply(base)).toEqual({ ok: true });
  });

  it("công tắc tổng tắt thì không ai nộp được, kể cả tin đã bật nhận hồ sơ", () => {
    expect(canApply({ ...base, enabled: false })).toMatchObject({ ok: false, reason: "disabled" });
  });

  it.each(["PENDING", "REJECTED", "CLOSED"])("tin %s không nhận hồ sơ", (status) => {
    expect(canApply({ ...base, posting: { ...base.posting, status } })).toMatchObject({
      ok: false,
      reason: "not-published",
    });
  });

  it("tin chưa có hạn hiển thị không nhận hồ sơ", () => {
    expect(canApply({ ...base, posting: { ...base.posting, deadline: null } })).toMatchObject({
      ok: false,
      reason: "not-published",
    });
  });

  it("tin hết hạn không nhận hồ sơ (kể cả đúng lúc hết hạn)", () => {
    expect(
      canApply({ ...base, posting: { ...base.posting, deadline: new Date("2026-12-11T00:00:00Z") } }),
    ).toMatchObject({
      ok: false,
      reason: "expired",
    });
    expect(canApply({ ...base, posting: { ...base.posting, deadline: NOW } })).toMatchObject({
      ok: false,
      reason: "expired",
    });
  });

  it("doanh nghiệp không bật nhận hồ sơ qua sharejob.vn thì không nộp được (tin cũ, tin nhập sẵn)", () => {
    expect(canApply({ ...base, posting: { ...base.posting, acceptApplications: false } })).toMatchObject({
      ok: false,
      reason: "not-accepting",
    });
  });

  it("doanh nghiệp chưa được quản trị viên xác minh thì chưa nhận hồ sơ", () => {
    expect(canApply({ ...base, employerVerified: false })).toMatchObject({
      ok: false,
      reason: "employer-unverified",
    });
  });

  it("tài khoản đăng tin bị khoá hoặc đã xoá thì tin không nhận hồ sơ", () => {
    for (const ownerStatus of ["LOCKED", "DELETED"])
      expect(canApply({ ...base, ownerStatus })).toMatchObject({ ok: false, reason: "owner-inactive" });
  });

  it("người đăng không nộp hồ sơ cho tin của chính mình", () => {
    expect(canApply({ ...base, applicantId: "owner" })).toMatchObject({ ok: false, reason: "own-posting" });
  });

  it("mỗi lý do chặn có thông báo tiếng Việt riêng", () => {
    const messages = Object.values(APPLY_BLOCK_MESSAGES);
    expect(messages).toHaveLength(7);
    expect(new Set(messages).size).toBe(7);
    const r = canApply({ ...base, enabled: false });
    if (!r.ok) expect(r.message).toBe(APPLY_BLOCK_MESSAGES.disabled);
  });
});

describe("quyền xem bản CV đã gửi", () => {
  it("hiện chỉ ứng viên đã nộp xem được", () => {
    expect(canViewApplicationFile("candidate", { applicantId: "candidate" })).toBe(true);
    expect(canViewApplicationFile("someone-else", { applicantId: "candidate" })).toBe(false);
    expect(canViewApplicationFile("", { applicantId: "candidate" })).toBe(false);
  });
});

describe("cài đặt ứng tuyển qua sharejob.vn", () => {
  it("công tắc tổng mặc định TẮT; hạn mức mặc định 20 hồ sơ mỗi ngày, từ 1 đến 200", () => {
    const jobs = settingSchemas.jobs.parse({});
    expect(jobs.applicationsEnabled).toBe(false);
    expect(jobs.applicationMaxPerDay).toBe(20);
    const parse = (v: unknown) => settingSchemas.jobs.safeParse({ applicationMaxPerDay: v });
    expect(parse(1).success).toBe(true);
    expect(parse(200).success).toBe(true);
    expect(parse(0).success).toBe(false);
    expect(parse(201).success).toBe(false);
    expect(parse(2.5).success).toBe(false);
  });
});

describe("câu đồng ý chia sẻ CV - một nguồn cho form và máy chủ", () => {
  const input = { company: "Công ty Ví Dụ", jobTitle: "Kế toán tổng hợp", cvTitle: "CV Kế toán", retentionDays: 180 };

  it("nêu chia sẻ gì, với ai (người đăng tin nhân danh công ty) và thời hạn lưu của sharejob.vn", () => {
    expect(buildApplicationConsent(input)).toBe(
      'Tôi đồng ý chia sẻ CV "CV Kế toán" (bản PDF chụp lúc nộp) và lời nhắn của tôi (nếu có) với người đăng tin "Kế toán tổng hợp", nhân danh Công ty Ví Dụ, để họ xét tuyển cho vị trí này. sharejob.vn giữ bản đã gửi khi tin còn hiển thị và tối đa 180 ngày sau khi tin đóng, bị từ chối hoặc hết hạn.',
    );
  });

  it("chỉ một mục đích: không lẫn lời xác nhận đã đọc chính sách (nằm ở câu riêng bên dưới ô chọn)", () => {
    const text = buildApplicationConsent(input);
    expect(text).not.toMatch(/đã đọc/);
    expect(text).not.toMatch(/Chính sách bảo mật|Điều khoản/);
  });

  it("giống hệt nhau với cùng dữ liệu, đổi bất kỳ dữ kiện nào thì khác (mã băm đổi theo)", () => {
    const base = buildApplicationConsent(input);
    expect(buildApplicationConsent({ ...input })).toBe(base);
    for (const patch of [
      { company: "Công ty Khác" },
      { jobTitle: "Kế toán trưởng" },
      { cvTitle: "CV khác" },
      { retentionDays: 90 },
    ])
      expect(buildApplicationConsent({ ...input, ...patch })).not.toBe(base);
  });

  it("chuẩn hoá khoảng trắng và xuống dòng trong tên để câu luôn một dòng và dựng lại được", () => {
    const text = buildApplicationConsent({ ...input, cvTitle: "  CV \n Kế   toán  ", company: "Công ty\tVí Dụ" });
    expect(text).toContain('CV "CV Kế toán"');
    expect(text).toContain("nhân danh Công ty Ví Dụ,");
    expect(text).not.toMatch(/[\n\t]/);
  });
});

describe("so sánh phiên bản Điều khoản và Chính sách bảo mật", () => {
  it("đọc semver, bỏ chữ v đầu, nhận bản tiền phát hành; chuỗi lạ thì null", () => {
    expect(parseSemver("1.4.0")).toEqual({ core: [1, 4, 0], pre: false });
    expect(parseSemver("v2.10.3")).toEqual({ core: [2, 10, 3], pre: false });
    expect(parseSemver("1.4.0-rc1")).toEqual({ core: [1, 4, 0], pre: true });
    for (const bad of ["", "1.4", "1.4.x", "abc", "1.4.0.1"]) expect(parseSemver(bad), bad).toBeNull();
  });

  it("so sánh theo số, không theo chuỗi (1.10.0 > 1.9.0)", () => {
    expect(compareSemver("1.9.0", "1.10.0")).toBe(-1);
    expect(compareSemver("1.10.0", "1.9.9")).toBe(1);
    expect(compareSemver("2.0.0", "1.99.99")).toBe(1);
    expect(compareSemver("1.4.0", "1.4.0")).toBe(0);
    expect(compareSemver("1.4.1", "1.4.0")).toBe(1);
    expect(compareSemver("1.4.0-rc1", "1.4.0")).toBe(-1);
    expect(compareSemver("1.4.0", "1.4.0-rc1")).toBe(1);
    expect(compareSemver("x", "1.4.0")).toBeNull();
  });

  it("bản tối thiểu để nhận hồ sơ là 1.4.0; thiếu, cũ hơn, bản nháp hay không đọc được đều không đạt", () => {
    expect(APPLICATION_MIN_DOC_VERSION).toBe("1.4.0");
    for (const ok of ["1.4.0", "1.4.1", "1.5.0", "2.0.0", "1.10.0", "v1.4.0"])
      expect(isDocVersionAtLeast(ok), ok).toBe(true);
    for (const bad of ["1.3.9", "1.3.0", "1.0.0", "0.9.9", "1.4.0-rc1", "abc", "", null, undefined])
      expect(isDocVersionAtLeast(bad), String(bad)).toBe(false);
  });
});

describe("lời lẽ trên form nộp hồ sơ", () => {
  const notes = applicationShareNotes({ company: "Công ty Ví Dụ", retentionDays: 180 });

  it("bốn ý đúng từng chữ: Gì, Với ai, Bao lâu, Rút lại", () => {
    expect(notes.map((n) => n.label)).toEqual(["Gì", "Với ai", "Bao lâu", "Rút lại"]);
    expect(notes[0].text).toBe(
      "CV bạn chọn dưới dạng bản PDF chụp ngay lúc nộp - gồm họ tên, email, số điện thoại, ảnh chân dung (nếu CV có) và mọi thông tin có trên CV - cùng lời nhắn của bạn (nếu có).",
    );
    expect(notes[1].text).toBe(
      "Người đăng tin này, nhân danh Công ty Ví Dụ. sharejob.vn kiểm duyệt nội dung tin và quản trị viên đối chiếu mã số thuế, tên pháp lý họ khai với đăng ký kinh doanh, nhưng không bảo đảm người đăng là người đại diện hợp pháp của doanh nghiệp. Họ xem và tải được bản PDF, dùng email, số điện thoại trên CV để liên hệ bạn, và tự chịu trách nhiệm về dữ liệu họ nhận. Họ tên, tên CV và lời nhắn của bạn hiện trong danh sách hồ sơ của họ; mỗi lần họ mở xem hoặc tải CV đều được ghi lại và bạn thấy lần mở đầu cùng số lần tải; bạn nhận email khi họ đổi trạng thái hồ sơ. sharejob.vn không gửi CV của bạn cho AI.",
    );
    expect(notes[2].text).toBe(
      "sharejob.vn giữ bản CV đã gửi khi tin còn hiển thị và tối đa 180 ngày sau khi tin đóng, bị từ chối hoặc hết hạn, rồi xoá. Bản Công ty Ví Dụ đã tải về hoặc lưu riêng do họ tự quản lý theo pháp luật và cam kết trong Điều khoản (mục 4b.7); sharejob.vn không quyết định được họ giữ bao lâu.",
    );
    expect(notes[3].text).toBe(
      "Bạn rút hồ sơ bất cứ lúc nào ở mục Việc đã ứng tuyển: bản CV đã gửi bị xoá khỏi sharejob.vn ngay, nhưng không thu hồi được bản nhà tuyển dụng đã tải về hoặc lưu riêng. Chúng tôi chỉ giữ dòng ghi nhận tối thiểu (tên tin, công ty, lúc bạn đồng ý và rút, nhật ký doanh nghiệp đã mở xem) để chứng minh tuân thủ. Bản sao lưu của chúng tôi hết hạn theo Chính sách bảo mật mục 7.",
    );
  });

  it("thời hạn lưu lấy từ cài đặt", () => {
    expect(applicationShareNotes({ company: "A", retentionDays: 30 })[2].text).toContain("tối đa 30 ngày");
  });

  it("ghi chú CV có AI hỗ trợ và ghi chú rút hồ sơ đúng từng chữ", () => {
    expect(APPLICATION_AI_NOTE).toBe(
      "CV có phần do AI hỗ trợ trình bày (nội dung được hỗ trợ bởi AI). Bạn đọc lại toàn bộ, nhất là họ tên, liên hệ và quá trình làm việc, rồi mới nộp. Bạn chịu trách nhiệm về thông tin trên CV.",
    );
    // Hộp xác nhận rút hồ sơ nói cùng ý với ý "Rút lại"
    expect(APPLICATION_WITHDRAW_NOTE).toBe(
      "Bản CV đã gửi bị xoá khỏi sharejob.vn ngay, nhưng không thu hồi được bản nhà tuyển dụng đã tải về hoặc lưu riêng. Bản sao lưu của chúng tôi hết hạn theo Chính sách bảo mật mục 7.",
    );
  });
});

describe("câu trả lời FAQ theo công tắc ứng tuyển qua sharejob.vn", () => {
  it("/cv-ai: tắt thì CV không đi đâu nếu bạn không tự gửi; bật thì nói rõ khi nào nhà tuyển dụng nhận được", () => {
    expect(cvSharingFaqAnswer(false)).toBe(
      "Không. CV chỉ nằm trong tài khoản của bạn. Bạn tải PDF và tự gửi cho nơi bạn muốn ứng tuyển.",
    );
    const on = cvSharingFaqAnswer(true);
    expect(on).toBe(
      "Không tự động. CV nằm trong tài khoản của bạn. Chỉ khi bạn bấm nộp hồ sơ ở một tin cho phép ứng tuyển trên sharejob.vn, bản PDF của CV bạn chọn mới được cho nhà tuyển dụng của tin đó xem và tải về. Bạn rút hồ sơ khỏi sharejob.vn được bất cứ lúc nào; bản nhà tuyển dụng đã tải về hoặc lưu riêng thì chúng tôi không thu hồi được. Bạn cũng có thể tải PDF và tự gửi cho nơi bạn muốn.",
    );
  });

  it("trang chủ: tắt thì chỉ nói gửi tới email hoặc đường dẫn nhà tuyển dụng; bật thì nhắc nút Ứng tuyển qua sharejob.vn", () => {
    expect(applyFaqAnswer(false)).toBe(
      "Mở tin bạn quan tâm, xem phần cách ứng tuyển rồi gửi CV tới email hoặc đường dẫn nhà tuyển dụng công bố. Chúng tôi không tự gửi hồ sơ của bạn cho ai.",
    );
    expect(applyFaqAnswer(false)).not.toContain("Ứng tuyển qua sharejob.vn");
    const on = applyFaqAnswer(true);
    expect(on).toContain('"Ứng tuyển qua sharejob.vn"');
    expect(on).toContain("email hoặc đường dẫn nhà tuyển dụng công bố");
    expect(on).toContain("CV chỉ được chuyển khi chính bạn bấm nộp");
  });
});
