import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ROLES,
  chooseRoleHref,
  destinationForRole,
  grantableRoles,
  pendingGrants,
  preferredHome,
  ROLE_INFO,
  roleForPath,
  roleCopy,
  roleFromSlug,
  roleLockedMessage,
} from "@/lib/account-role";
import { summarizePostings } from "@/lib/job-posting";
import { safeResumePath } from "@/lib/resume-path";
import { ROLE_NAV, ROLE_TABS } from "@/config/nav";

describe("khu theo đường dẫn", () => {
  it("mỗi đường dẫn thuộc đúng một khu; trang chung không thuộc khu nào", () => {
    expect(roleForPath("/app")).toBe("CANDIDATE");
    expect(roleForPath("/app/tao-cv?viec=abc")).toBe("CANDIDATE");
    expect(roleForPath("/app/ung-tuyen/ke-toan")).toBe("CANDIDATE");
    expect(roleForPath("/app/doanh-nghiep")).toBe("EMPLOYER");
    expect(roleForPath("/app/tin-tuyen-dung/abc/ho-so")).toBe("EMPLOYER");
    expect(roleForPath("/app/cong-tac-vien/viec-lam")).toBe("COLLABORATOR");
    for (const p of ["/app/tai-khoan", "/app/thong-bao", "/app/quyen-du-lieu"]) expect(roleForPath(p)).toBeNull();
    for (const p of ["/", "/admin", "/viec-lam", "/apple"]) expect(roleForPath(p)).toBeNull();
  });

  it("menu và tab của mỗi khu chỉ dẫn tới trang của khu đó hoặc trang chung", () => {
    for (const role of ACCOUNT_ROLES) {
      const hrefs = [
        ...ROLE_NAV[role].flatMap((g) => g.items.map((i) => i.href)),
        ...ROLE_TABS[role].map((t) => t.href),
      ];
      expect(hrefs).toContain(ROLE_INFO[role].home);
      for (const href of hrefs) expect([role, null]).toContain(roleForPath(href));
    }
  });

  it("slug trên URL đổi qua lại được", () => {
    for (const role of ACCOUNT_ROLES) expect(roleFromSlug(ROLE_INFO[role].slug)).toBe(role);
    expect(roleFromSlug("admin")).toBeNull();
    expect(roleFromSlug(undefined)).toBeNull();
    expect(chooseRoleHref("EMPLOYER")).toBe("/chon-vai-tro?vai-tro=doanh-nghiep");
  });
});

describe("câu giới thiệu vai trò cộng tác viên", () => {
  it("chương trình chưa mở thì là đăng ký trước; đã mở thì không còn nói 'chưa có ngày mở'", () => {
    expect(roleCopy("COLLABORATOR", { collaborator: false }).summary).toContain("chưa có ngày mở");
    const open = roleCopy("COLLABORATOR", { collaborator: true });
    expect(open.summary).not.toContain("chưa");
    expect(open.features.join(" ")).toContain("được duyệt");
    for (const role of ["CANDIDATE", "EMPLOYER"] as const)
      expect(roleCopy(role, { collaborator: true }).summary).toBe(ROLE_INFO[role].summary);
  });
});

describe("tự đăng ký một vai trò, mở thêm qua sharejob.vn", () => {
  it("lời báo nêu vai trò hiện có và dẫn tới hỗ trợ của sharejob.vn", () => {
    expect(roleLockedMessage(["CANDIDATE"])).toBe(
      "Tài khoản của bạn đang là ứng viên. Muốn mở thêm hoặc đổi vai trò, bạn liên hệ sharejob.vn để được hỗ trợ.",
    );
    // tài khoản cũ có nhiều vai trò: liệt kê đủ
    expect(roleLockedMessage(["CANDIDATE", "EMPLOYER"])).toContain("ứng viên, doanh nghiệp");
  });

  it("vai trò chờ xác nhận bỏ vai trò đã có; vai trò còn mở được bỏ cả vai trò đã có lẫn đã mở", () => {
    expect(pendingGrants(["EMPLOYER"], ["COLLABORATOR", "CANDIDATE"])).toEqual(["CANDIDATE", "COLLABORATOR"]);
    expect(pendingGrants(["EMPLOYER", "CANDIDATE"], ["CANDIDATE"])).toEqual([]);
    expect(pendingGrants(["EMPLOYER"], [])).toEqual([]);
    expect(grantableRoles(["EMPLOYER"], [])).toEqual(["CANDIDATE", "COLLABORATOR"]);
    expect(grantableRoles(["EMPLOYER"], ["CANDIDATE"])).toEqual(["COLLABORATOR"]);
    expect(grantableRoles(["CANDIDATE", "EMPLOYER", "COLLABORATOR"], [])).toEqual([]);
  });
});

describe("nơi tới sau đăng nhập và sau khi chọn vai trò", () => {
  it("chưa có vai trò thì không có trang đầu; có thì ưu tiên khu dùng gần nhất", () => {
    expect(preferredHome([], null)).toBeNull();
    expect(preferredHome(["CANDIDATE", "EMPLOYER"], "EMPLOYER")).toBe("/app/doanh-nghiep");
    expect(preferredHome(["EMPLOYER"], "CANDIDATE")).toBe("/app/doanh-nghiep");
    expect(preferredHome(["CANDIDATE"], null)).toBe("/app");
  });

  it("quay lại việc đang dở chỉ khi nó thuộc khu vừa chọn", () => {
    const resume = "/app/tin-tuyen-dung/moi";
    expect(destinationForRole("EMPLOYER", { resume, isNewRole: true, hasProfile: false })).toBe(resume);
    expect(destinationForRole("COLLABORATOR", { resume, isNewRole: true, hasProfile: false })).toBe(
      "/app/cong-tac-vien",
    );
  });

  it("ứng viên mới chưa có hồ sơ được dẫn đi nhập hồ sơ", () => {
    const at = (isNewRole: boolean, hasProfile: boolean) =>
      destinationForRole("CANDIDATE", { resume: null, isNewRole, hasProfile });
    expect(at(true, false)).toBe("/app/ho-so?lan-dau=1");
    expect(at(true, true)).toBe("/app");
    expect(at(false, false)).toBe("/app");
  });

  it("nút đăng ký ở trang giới thiệu là đích được phép nhớ lại", () => {
    expect(safeResumePath("/app/cong-tac-vien")).toBe("/app/cong-tac-vien");
    expect(safeResumePath("/app/doanh-nghiep")).toBe("/app/doanh-nghiep");
    expect(safeResumePath("/app/cong-tac-vien/../admin")).toBeNull();
  });
});

describe("số liệu tổng quan doanh nghiệp", () => {
  it("đếm theo trạng thái, tin quá hạn tính là đã kết thúc, cộng hồ sơ", () => {
    const now = new Date("2026-12-15T00:00:00Z");
    const later = new Date("2027-01-01T00:00:00Z");
    const earlier = new Date("2026-12-01T00:00:00Z");
    const summary = summarizePostings(
      [
        { id: "a", status: "PUBLISHED", deadline: later },
        { id: "b", status: "PUBLISHED", deadline: earlier },
        { id: "c", status: "PENDING", deadline: null },
        { id: "d", status: "REJECTED", deadline: null },
        { id: "e", status: "CLOSED", deadline: later },
      ],
      new Map([
        ["a", { total: 3, fresh: 2 }],
        ["e", { total: 1, fresh: 0 }],
      ]),
      now,
    );
    expect(summary).toEqual({ live: 1, pending: 1, rejected: 1, ended: 2, applications: 4, fresh: 2 });
  });
});
