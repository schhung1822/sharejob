import { describe, expect, it } from "vitest";
import { tokenSessionVersion } from "@/server/auth/session-version";

describe("tokenSessionVersion", () => {
  it("đăng nhập → lấy phiên bản hiện tại trong DB", () => {
    expect(tokenSessionVersion({ isSignIn: true, current: 1, dbVersion: 3 })).toBe(3);
    expect(tokenSessionVersion({ isSignIn: true, current: undefined, dbVersion: null })).toBe(0);
  });

  it("làm mới token (kể cả sau khi mở khoá, DB đã tăng) → giữ phiên bản cũ, không đồng bộ lại", () => {
    expect(tokenSessionVersion({ isSignIn: false, current: 1, dbVersion: 2 })).toBe(1);
  });

  it("JWT cũ chưa có sv → giữ rỗng (getAuthState coi là 0)", () => {
    expect(tokenSessionVersion({ isSignIn: false, current: undefined, dbVersion: 5 })).toBeUndefined();
  });
});
