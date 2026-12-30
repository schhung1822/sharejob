import { describe, expect, it } from "vitest";
import { AdminRole } from "@prisma/client";
import {
  ADMIN_ROLES,
  PERMISSIONS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  can,
  type Permission,
} from "@/server/auth/rbac";
import { ADMIN_NAV, ADMIN_TABS } from "@/config/nav";
import { USER_TABS, userTabHref, userTabOf } from "@/lib/user-tabs";

const whoCan = (p: Permission) => ADMIN_ROLES.filter((r) => can(r, p));

describe("phân quyền quản trị viên", () => {
  it("mọi vai trò trong cơ sở dữ liệu đều có trong danh sách, có tên và mô tả", () => {
    expect([...ADMIN_ROLES].sort()).toEqual(Object.values(AdminRole).sort());
    for (const r of ADMIN_ROLES) {
      expect(ROLE_LABELS[r]).toBeTruthy();
      expect(ROLE_DESCRIPTIONS[r]).toBeTruthy();
    }
    expect(new Set(Object.values(ROLE_LABELS)).size).toBe(ADMIN_ROLES.length);
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it("quyền quyết định cao nhất chỉ của chủ sở hữu", () => {
    for (const p of ["admins.manage", "legal.manage", "system.update", "identity.view"] as const)
      expect(whoCan(p)).toEqual(["OWNER"]);
    expect(ROLE_PERMISSIONS.OWNER.size).toBe(PERMISSIONS.length);
  });

  it("người chốt đi làm không phải người chi tiền", () => {
    expect(whoCan("referrals.payout")).toEqual(["OWNER", "FINANCE"]);
    for (const r of ADMIN_ROLES)
      if (r !== "OWNER") expect(can(r, "referrals.manage") && can(r, "referrals.payout")).toBe(false);
  });

  it("thông tin cá nhân: xoá, xuất, xem đủ chỉ ở vai trò cần tới", () => {
    expect(whoCan("candidates.delete")).toEqual(["OWNER", "ADMIN"]);
    expect(whoCan("candidates.export")).toEqual(["OWNER", "ADMIN"]);
    expect(whoCan("candidates.viewPii")).toEqual(["OWNER", "ADMIN", "RECRUITER", "SUPPORT"]);
    expect(whoCan("applications.handle")).toEqual(["OWNER", "ADMIN", "RECRUITER"]);
    expect(whoCan("talentpool.view")).toEqual(["OWNER", "ADMIN", "RECRUITER"]);
  });

  it("Chỉ xem không có quyền sửa nào", () => {
    for (const p of ROLE_PERMISSIONS.VIEWER) expect(p.endsWith(".view")).toBe(true);
  });

  it("vai trò nào cũng vào được trang tổng quan (nơi bật 2FA) và có việc để làm trên menu và thanh tab điện thoại", () => {
    for (const r of ADMIN_ROLES) {
      expect(can(r, "dashboard.view")).toBe(true);
      const items = ADMIN_NAV.flatMap((g) => g.items).filter(
        (i) => !i.permission || can(r, i.permission as Permission),
      );
      const hrefs = new Set(items.map((i) => i.href));
      expect(items.length, r).toBeGreaterThan(3);
      expect(ADMIN_TABS.filter((t) => hrefs.has(t.href)).length, r).toBeGreaterThan(1);
    }
  });

  it("trang luôn dẫn sang chi tiết người dùng chỉ dành cho vai trò mở được trang đó", () => {
    for (const p of ["cv.view", "feedback.manage", "dsr.manage", "candidates.edit", "audit.view"] as const)
      for (const r of whoCan(p)) expect(can(r, "candidates.view"), `${r} ${p}`).toBe(true);
  });

  it("menu chỉ dùng quyền có thật", () => {
    for (const i of ADMIN_NAV.flatMap((g) => g.items)) if (i.permission) expect(PERMISSIONS).toContain(i.permission);
  });
});

describe("các mục của trang Người dùng", () => {
  it("chia đủ vai trò, tham số lạ về Tất cả", () => {
    expect(USER_TABS.map((t) => t.label)).toEqual([
      "Tất cả",
      "Ứng viên",
      "Doanh nghiệp",
      "Cộng tác viên",
      "Quản trị viên",
      "Chưa chọn vai trò",
    ]);
    expect(userTabOf("EMPLOYER")).toBe("EMPLOYER");
    expect(userTabOf("abc")).toBe("ALL");
    expect(userTabOf(undefined)).toBe("ALL");
  });

  it("đổi mục giữ bộ lọc chung, bỏ trang và bộ lọc hồ sơ không còn ý nghĩa", () => {
    const params = { q: "Minh Anh", field: "f1", status: "LOCKED", page: "3", role: "CANDIDATE" };
    expect(userTabHref("EMPLOYER", params)).toBe("/admin/nguoi-dung?q=Minh+Anh&status=LOCKED&role=EMPLOYER");
    expect(userTabHref("ALL", params)).toBe("/admin/nguoi-dung?q=Minh+Anh&field=f1&status=LOCKED");
    expect(userTabHref("ALL", {})).toBe("/admin/nguoi-dung");
  });
});
