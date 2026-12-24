import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  INVITE_CODE_RE,
  INVITE_MAX_DAYS,
  buildHeadhuntConsent,
  checkInviteLabel,
  checkPitch,
  delaysAreOrdered,
  inviteInputSchema,
  inviteLimit,
  inviteState,
  isQualified,
  jobChannelSchema,
  opensAt,
  parseInviteCookie,
  pendingCapFor,
  referralConsentFor,
  reviewInputSchema,
  reviewRequiredFor,
  slowLevel,
  stepLabel,
  trackPhase,
  writeInviteCookie,
} from "@/lib/headhunt";
import { TIERS, buildReferralConsent } from "@/lib/collaborator";
import { settingSchemas } from "@/server/settings";

const rules = settingSchemas.headhunt.parse({});
const OPENED = new Date("2026-12-20T00:00:00Z");
const HOUR = 3_600_000;
const hoursLater = (n: number) => new Date(OPENED.getTime() + n * HOUR);

describe("phân phối việc tuyển hộ (đặc tả 01 §8.3)", () => {
  const pro = { plan: "pro", openedAt: OPENED };

  it("mặc định tắt; hạng cao thấy việc chuyên viên trước: 36, 18, 6, 0, 0 giờ", () => {
    expect(rules.enabled).toBe(false);
    expect(TIERS.map((t) => (opensAt(pro, t, rules).getTime() - OPENED.getTime()) / HOUR)).toEqual([36, 18, 6, 0, 0]);
  });

  it("thực tập, mới tốt nghiệp và khu công nghiệp mở ngay cho mọi hạng; người được mời đích danh không phải chờ", () => {
    for (const plan of ["intern", "early", "worker", "technician"])
      expect(opensAt({ plan, openedAt: OPENED }, "DONG", rules)).toEqual(OPENED);
    expect(opensAt(pro, "DONG", rules, true)).toEqual(OPENED);
  });

  it("trần hồ sơ chờ 3/5/10/15/25; Đồng và Bạc phải qua bước duyệt, hạng cao gửi thẳng", () => {
    expect(TIERS.map((t) => pendingCapFor(t, rules))).toEqual([3, 5, 10, 15, 25]);
    expect(TIERS.map((t) => reviewRequiredFor(t, rules))).toEqual([true, true, false, false, false]);
  });

  it("không lưu được cài đặt cho hạng thấp thấy việc trước hạng cao", () => {
    expect(delaysAreOrdered(rules)).toBe(true);
    expect(delaysAreOrdered({ ...rules, delayGoldHours: 24 })).toBe(false);
  });

  it("việc chưa có hồ sơ đạt: 5 ngày cảnh báo, 10 ngày gợi ý mời đích danh; có hồ sơ đạt thì thôi", () => {
    const at = (days: number, qualified = 0) =>
      slowLevel({ openedAt: OPENED, qualified }, rules, hoursLater(days * 24));
    expect([at(4), at(5), at(9), at(10), at(30, 1)]).toEqual([0, 1, 1, 2, 0]);
  });

  it("hồ sơ đạt = qua bước duyệt hoặc nhà tuyển dụng rút gọn trở lên", () => {
    expect(isQualified({ stage: "SUBMITTED", review: "APPROVED" })).toBe(true);
    expect(isQualified({ stage: "SUBMITTED", review: "PENDING" })).toBe(false);
    expect(isQualified({ stage: "VIEWED", review: "NONE" })).toBe(false);
    expect(isQualified({ stage: "SHORTLISTED" })).toBe(true);
  });

  it("phải bật ít nhất một kênh cho mỗi việc", () => {
    const base = { postingId: "posting00000001", brief: "" };
    expect(jobChannelSchema.safeParse({ ...base, headhunt: false, affiliate: false }).success).toBe(false);
    expect(jobChannelSchema.safeParse({ ...base, headhunt: true, affiliate: false }).success).toBe(true);
  });
});

describe("lời mời riêng", () => {
  const pitch =
    "Đã làm kế toán tổng hợp 4 năm ở công ty sản xuất, tự lập báo cáo tài chính và quyết toán thuế, muốn lên vai trò trưởng nhóm.";
  const valid = { postingId: "posting00000001", label: "Bạn cũ ở nhóm kế toán", pitch, talked: true };

  it("nhận nhận xét về công việc; bắt buộc xác nhận đã trao đổi", () => {
    expect(inviteInputSchema.safeParse(valid).success).toBe(true);
    expect(inviteInputSchema.safeParse({ ...valid, talked: false }).success).toBe(false);
    expect(inviteInputSchema.safeParse({ ...valid, pitch: "Rất tốt" }).success).toBe(false);
  });

  it("chặn liên hệ, đường dẫn, số giấy tờ và chuyện riêng tư trong nhận xét", () => {
    expect(checkPitch(pitch)).toBeNull();
    for (const bad of [
      "Liên hệ lan@vidu.vn để biết thêm",
      "Gọi 0912 345 678 nhé",
      "Gọi +84 912.345.678",
      "Xem https://vidu.vn/cv",
      "CCCD 001199012345",
      "Bạn này đang mang thai nhưng làm tốt",
    ])
      expect(checkPitch(bad), bad).not.toBeNull();
  });

  it("biệt danh không chứa email, số điện thoại hay số giấy tờ", () => {
    expect(checkInviteLabel("Anh kế toán lớp K12")).toBeNull();
    expect(checkInviteLabel("Lan 0912 345 678")).not.toBeNull();
    for (const bad of ["lan@vidu.vn", "@lan.ketoan", "facebook.com/lan", "https://vidu.vn/lan"])
      expect(checkInviteLabel(bad), bad).not.toBeNull();
  });

  it("quá hạn thì hết dùng được; trạng thái đã trả lời giữ nguyên", () => {
    expect(inviteState({ status: "ACTIVE", expiresAt: hoursLater(1) }, OPENED)).toBe("ACTIVE");
    expect(inviteState({ status: "ACTIVE", expiresAt: OPENED }, OPENED)).toBe("EXPIRED");
    expect(inviteState({ status: "DECLINED", expiresAt: OPENED }, OPENED)).toBe("DECLINED");
  });

  it("cookie nhớ lời mời theo từng tin: tin mới nhất đứng đầu, tối đa 5 tin, giá trị lạ bị bỏ", () => {
    const code = "abcdefgh23456789";
    const other = "zyxwvuts98765432";
    expect(INVITE_CODE_RE.test(code)).toBe(true);
    const value = writeInviteCookie(writeInviteCookie(undefined, "ke-toan", code), "ke-toan", other);
    expect([...parseInviteCookie(value)]).toEqual([["ke-toan", other]]);
    let many = "";
    for (let i = 0; i < 8; i++) many = writeInviteCookie(many, `tin-${i}`, code);
    expect([...parseInviteCookie(many).keys()]).toEqual(["tin-7", "tin-6", "tin-5", "tin-4", "tin-3"]);
    expect(parseInviteCookie("../admin:abc|x:<script>|:|").size).toBe(0);
    expect(parseInviteCookie(undefined).size).toBe(0);
  });

  it("mời lại không quá 14 ngày kể từ lúc tạo", () => {
    expect(inviteLimit(OPENED)).toEqual(hoursLater(INVITE_MAX_DAYS * 24));
    expect(INVITE_MAX_DAYS).toBe(14);
  });

  it("không chuyển hồ sơ thì phải có lý do", () => {
    const referralId = "referral0000001";
    expect(reviewInputSchema.safeParse({ referralId, decision: "reject" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ referralId, decision: "approve" }).success).toBe(true);
  });
});

describe("theo dõi từng bước", () => {
  const phase = (status: string, review = "NONE", placed = false) => trackPhase({ status, review, placed });

  it("xếp đúng cột: duyệt, nhà tuyển dụng, phỏng vấn, đề nghị, đi làm, dừng", () => {
    expect(phase("SUBMITTED", "PENDING")).toBe("review");
    expect(phase("SUBMITTED", "APPROVED")).toBe("employer");
    expect(phase("SHORTLISTED")).toBe("employer");
    expect(phase("INTERVIEW")).toBe("interview");
    expect(phase("OFFERED")).toBe("offer");
    expect(phase("HIRED")).toBe("offer");
    expect(phase("HIRED", "NONE", true)).toBe("placed");
    expect(phase("REJECTED")).toBe("closed");
    expect(phase("SUBMITTED", "REJECTED")).toBe("closed");
  });

  it("ghi rõ vòng phỏng vấn", () => {
    expect(stepLabel("INTERVIEW", 2)).toBe("Mời phỏng vấn vòng 2");
    expect(stepLabel("INTERVIEW")).toBe("Mời phỏng vấn");
  });
});

describe("câu đồng ý của lời mời riêng", () => {
  const input = { collaboratorName: "Lan", company: "Công ty A", jobTitle: "Kế toán trưởng" };
  const sha = (s: string) => createHash("sha256").update(s).digest("hex");

  it("nêu đủ những gì cộng tác viên, nhà tuyển dụng và người duyệt thấy", () => {
    const text = buildHeadhuntConsent({ ...input, reviewed: true });
    for (const part of [
      "đọc nhận xét về tôi",
      "họ tên của tôi",
      "không mở CV",
      "vòng và giờ phỏng vấn",
      "lý do nếu chưa phù hợp",
      "hoa hồng",
      "Không tích ô này tôi vẫn nộp hồ sơ bình thường",
    ])
      expect(text).toContain(part);
    const direct = buildHeadhuntConsent({ ...input, reviewed: false });
    expect(direct).not.toContain("người phụ trách của sharejob.vn");
    expect(direct).not.toContain("kết quả duyệt");
    expect(text).toContain("kết quả duyệt và lý do nếu chưa chuyển");
  });

  it("tin sharejob.vn nhận hồ sơ thay: nói rõ cả hai bên đọc nhận xét", () => {
    expect(buildHeadhuntConsent({ ...input, reviewed: false, viaPlatform: true })).toContain(
      "sharejob.vn (nhận hồ sơ thay Công ty A) và Công ty A đọc nhận xét về tôi",
    );
  });

  it("đổi chữ là đổi bằng chứng: sửa câu thì phải sửa mã băm này và Chính sách bảo mật", () => {
    expect(sha(buildHeadhuntConsent({ ...input, reviewed: true }))).toBe(
      "c63f18754a05c41ffdbf5990c9654dac5f8c0339b92998a20ee26c14ea030f1d",
    );
    expect(sha(buildHeadhuntConsent({ ...input, reviewed: false }))).toBe(
      "828cbd0cd8f47837ad90f7f69b4c99a1c6b27d12a15333d09d17cc541ff889a6",
    );
  });

  it("mỗi kênh một câu; kênh Chia sẻ link giữ nguyên câu cũ", () => {
    const view = { name: "Lan", pitch: null, review: false };
    expect(referralConsentFor({ ...view, kind: "AFFILIATE" }, input)).toBe(
      buildReferralConsent({ collaboratorName: "Lan", company: "Công ty A" }),
    );
    expect(referralConsentFor({ ...view, kind: "HEADHUNT", review: true }, input)).toBe(
      buildHeadhuntConsent({ ...input, reviewed: true }),
    );
  });
});
