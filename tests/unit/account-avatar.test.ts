import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { avatarKind, avatarSrc, googleImageAt, googleImageUrl } from "@/lib/avatar";

/**
 * Ảnh đại diện của tài khoản: mặc định ảnh Google, người dùng tải ảnh riêng hoặc chọn không hiện ảnh. Chính sách bảo
 * mật cam kết ảnh chỉ hiện với chính người dùng; phần cuối tệp này giữ cam kết đó ở cấp mã.
 */

const GOOGLE = "https://lh3.googleusercontent.com/a/ACg8ocJx-abc_DEF=s96-c";

describe("googleImageUrl chỉ nhận địa chỉ ảnh của Google", () => {
  it("nhận ảnh hồ sơ Google qua https", () => {
    expect(googleImageUrl(GOOGLE)).toBe(GOOGLE);
    expect(googleImageUrl("https://lh5.googleusercontent.com/-x/photo.jpg")).not.toBeNull();
  });

  it.each([
    ["http", "http://lh3.googleusercontent.com/a/x=s96-c"],
    ["tên miền khác", "https://example.com/a.png"],
    ["tên miền giả đuôi", "https://lh3.googleusercontent.com.evil.example/a.png"],
    ["tên miền giả đầu", "https://evil-lh3.googleusercontent.com/a.png"],
    ["tên miền con lạ", "https://storage.googleusercontent.com/a.png"],
    ["có tài khoản trong địa chỉ", "https://user:pw@lh3.googleusercontent.com/a.png"],
    ["có cổng", "https://lh3.googleusercontent.com:8443/a.png"],
    ["data", "data:image/png;base64,AAAA"],
    ["javascript", "javascript:alert(1)"],
    ["đường dẫn nội bộ", "/api/tai-khoan/anh?v=1"],
    ["không phải địa chỉ", "ảnh của tôi"],
  ])("từ chối %s", (_name, value) => {
    expect(googleImageUrl(value)).toBeNull();
  });

  it("từ chối giá trị rỗng và địa chỉ quá dài", () => {
    expect(googleImageUrl(null)).toBeNull();
    expect(googleImageUrl(undefined)).toBeNull();
    expect(googleImageUrl("")).toBeNull();
    expect(googleImageUrl(`https://lh3.googleusercontent.com/${"a".repeat(700)}`)).toBeNull();
  });
});

describe("googleImageAt đổi cỡ ảnh Google", () => {
  it("đổi đuôi cỡ ảnh", () => {
    expect(googleImageAt(GOOGLE, 192)).toBe("https://lh3.googleusercontent.com/a/ACg8ocJx-abc_DEF=s192-c");
    expect(googleImageAt("https://lh3.googleusercontent.com/a/x=s64", 192)).toBe(
      "https://lh3.googleusercontent.com/a/x=s192-c",
    );
  });

  it("địa chỉ không có đuôi cỡ thì giữ nguyên", () => {
    expect(googleImageAt("https://lh3.googleusercontent.com/-x/photo.jpg", 192)).toBe(
      "https://lh3.googleusercontent.com/-x/photo.jpg",
    );
  });
});

describe("thứ tự chọn ảnh: ảnh riêng, rồi ảnh Google, rồi chữ cái đầu", () => {
  const at = new Date("2026-12-31T03:00:00Z");

  it("mặc định là ảnh Google", () => {
    const state = { avatarAt: null, avatarHidden: false, imageUrl: GOOGLE };
    expect(avatarKind(state)).toBe("google");
    expect(avatarSrc(state)).toBe("https://lh3.googleusercontent.com/a/ACg8ocJx-abc_DEF=s192-c");
  });

  it("ảnh riêng thắng ảnh Google và mang mốc thời gian để trình duyệt tải lại khi đổi ảnh", () => {
    const state = { avatarAt: at, avatarHidden: false, imageUrl: GOOGLE };
    expect(avatarKind(state)).toBe("custom");
    expect(avatarSrc(state)).toBe(`/api/tai-khoan/anh?v=${at.getTime()}`);
  });

  it("chọn không hiện ảnh thì không dùng ảnh Google", () => {
    const state = { avatarAt: null, avatarHidden: true, imageUrl: GOOGLE };
    expect(avatarKind(state)).toBe("none");
    expect(avatarSrc(state)).toBeNull();
  });

  it("không có ảnh Google, hoặc địa chỉ đã lưu không phải của Google, thì hiện chữ cái đầu", () => {
    expect(avatarKind({ avatarAt: null, avatarHidden: false, imageUrl: null })).toBe("none");
    const odd = { avatarAt: null, avatarHidden: false, imageUrl: "https://example.com/a.png" };
    expect(avatarKind(odd)).toBe("none");
    expect(avatarSrc(odd)).toBeNull();
  });
});

const ROOT = path.resolve(__dirname, "../../src");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("ảnh tự tải lên chỉ chính chủ xem", () => {
  /** Thêm tệp vào danh sách này là mở rộng nơi đọc ảnh của người dùng: phải sửa Chính sách bảo mật và hỏi chủ dịch vụ. */
  const ALLOWED = [
    "server/account/avatar.ts",
    "server/account/avatar-actions.ts",
    "app/api/tai-khoan/anh/route.ts",
    // Bản tải dữ liệu cá nhân của chính chủ (quyền nhận bản sao)
    "app/api/privacy/export/route.ts",
    "server/privacy/erase.ts",
  ];

  it("chỉ các tệp được phép chạm bảng ảnh", () => {
    const hits = filesIn(ROOT)
      .filter((f) => /userAvatar|UserAvatar|readAvatar\(|@\/server\/account\/avatar"/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f).replace(/\\/g, "/"))
      .filter((f) => !ALLOWED.includes(f) && !f.startsWith("app/app/tai-khoan/"));
    expect(hits).toEqual([]);
  });

  it("trang Tài khoản chỉ hỏi cổng tải ảnh, không đọc ảnh", () => {
    for (const f of filesIn(path.join(ROOT, "app/app/tai-khoan"))) {
      const src = fs.readFileSync(f, "utf8");
      expect(src).not.toMatch(/readAvatar\(|userAvatar|saveAvatar\(/);
    }
  });

  it("route ảnh lấy người dùng từ phiên đăng nhập, không nhận mã người dùng", () => {
    const src = read("app/api/tai-khoan/anh/route.ts");
    expect(src).toContain("readAvatar(st.userId)");
    expect(src).not.toMatch(/params|searchParams\.get\("(?!v")/);
    expect(src).toContain('"private, max-age=604800, immutable"');
    expect(src).not.toMatch(/"public/);
    expect(src).toContain('vary: "Cookie"');
  });

  it("tải ảnh: kiểm tra đăng nhập trước, rồi cổng phiên bản, rồi hạn mức, rồi mới xử lý ảnh", () => {
    const src = read("server/account/avatar-actions.ts");
    const upload = src.slice(src.indexOf("export async function uploadAvatarAction"), src.indexOf("const modeSchema"));
    const order = ["assertUser()", "avatarUploadOpen()", "hitRateLimit(", "saveAvatar(viewer.id"];
    const at = order.map((s) => upload.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("bỏ ảnh luôn làm được: không đi qua cổng phiên bản và chỉ tác động tới người gọi", () => {
    const src = read("server/account/avatar-actions.ts");
    const mode = src.slice(src.indexOf("export async function setAvatarModeAction"));
    expect(mode).toContain("assertUser()");
    expect(mode).toContain("clearAvatar(viewer.id");
    expect(mode).not.toContain("avatarUploadOpen");
  });

  it("bản tải dữ liệu chỉ đọc ảnh của người đang tải", () => {
    const src = read("app/api/privacy/export/route.ts");
    expect(src).toContain("readAvatar(viewer.id)");
    expect(src.match(/readAvatar\(/g)?.length).toBe(1);
  });

  it("cổng tải ảnh xét cả Điều khoản và Chính sách bảo mật", () => {
    const src = read("server/account/avatar.ts");
    expect(src).toContain("AVATAR_MIN_TERMS_VERSION");
    expect(src).toContain("AVATAR_MIN_PRIVACY_VERSION");
  });

  it("ảnh được chuẩn hoá và mã hoá trước khi lưu", () => {
    const src = read("server/account/avatar.ts");
    expect(src).toContain("normalizeImage(input, SPEC)");
    expect(src).toContain("encrypt(");
    expect(src).toContain('import "server-only"');
  });

  it("AI, CV, MCP, gửi tin, nhà tuyển dụng, cộng tác viên, quản trị không đọc ảnh đại diện tài khoản", () => {
    const areas = [
      "server/ai",
      "server/cv",
      "server/mcp",
      "server/messaging",
      "server/jobapply",
      "server/employer",
      "server/collaborator",
      "server/talentpool",
      "server/admin",
      "app/admin",
    ];
    const hits = areas
      .flatMap((a) => filesIn(path.join(ROOT, a)))
      .filter((f) => /avatarAt|avatarHidden|@\/lib\/avatar"|\buser\.imageUrl\b/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f).replace(/\\/g, "/"));
    expect(hits).toEqual([]);
  });
});

describe("ảnh Google làm mới khi đăng nhập", () => {
  it("chỉ chạy ở bước đăng nhập bằng Google, cho tài khoản đang hoạt động", () => {
    const src = read("auth.ts");
    expect(src).toMatch(/account\?\.provider === "google" && found\?\.status === "ACTIVE"\)\s+await syncGoogleImage\(/);
  });

  it("chỉ lưu địa chỉ đã qua kiểm tra, lỗi không làm hỏng đăng nhập", () => {
    const src = read("server/auth/google-image.ts");
    expect(src).toContain("googleImageUrl(image)");
    expect(src).toMatch(/try \{[\s\S]+\} catch \{/);
    expect(src).not.toMatch(/avatarAt|avatarHidden|userAvatar/);
  });

  it("đăng ký cũng chỉ lưu địa chỉ ảnh của Google", () => {
    expect(read("server/auth/signup.ts")).toContain("imageUrl: googleImageUrl(st.image)");
  });
});
