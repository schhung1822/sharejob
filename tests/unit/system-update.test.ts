import { afterEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  checkForUpdate,
  currentVersion,
  describeVersion,
  githubConfig,
  GithubError,
  previewTag,
  relationOf,
  tagExists,
} from "@/server/system/version";
import { compareSemver, isValidTag, parseSemver, sortTags, TAG_RE } from "@/server/system/semver";
import { currentStep, supportsRef } from "@/server/system/updater";
import { clientIp } from "@/lib/client-ip";
import { isValidRef, parseUpdateBody, TAG_RE as UPDATER_TAG_RE } from "../../deploy/updater/ref.mjs";
import { startUpdateAction } from "@/server/system/actions";

const reauth = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/server/auth/session", () => ({
  assertAdmin: vi.fn(async () => ({ id: "admin_1", email: "owner@noti.vn", admin: { role: "OWNER" } })),
  assertReauth: vi.fn(async () => {
    reauth.calls++;
  }),
}));
vi.mock("@/server/audit", () => ({ audit: vi.fn(async () => {}) }));

const cfg = { username: "u", token: "ghp_x", repo: "gdtnoti/AI-CV-v2", branch: "main" };
const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);
const commit = (sha: string, msg: string) => ({
  sha,
  html_url: `https://github.com/x/y/commit/${sha}`,
  commit: {
    message: `${msg}\n\nchi tiết`,
    author: { name: "dev", date: "2026-11-06T01:00:00Z" },
    committer: { date: "2026-11-06T01:00:00Z" },
  },
  author: { login: "dev" },
});
const tag = (name: string, sha: string) => ({ name, commit: { sha } });

/** Route khớp theo đoạn URL; route dài hơn được ưu tiên (VD "/compare/v1...x" trước "/compare/"). */
function mockGithub(routes: Record<string, { status?: number; body?: unknown }>) {
  const calls: Array<{ url: string; auth: string | null; body?: string }> = [];
  const keys = Object.keys(routes).sort((a, b) => b.length - a.length);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, auth: new Headers(init.headers).get("authorization"), body: init.body as string | undefined });
      const key = keys.find((k) => url.includes(k));
      const r = key ? routes[key] : { status: 404 };
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("semver và tag", () => {
  it("chỉ nhận tag dạng v1.2.3 / 1.2.3 / v1.2.3-rc.1", () => {
    for (const ok of ["v1.2.3", "1.2.3", "v10.0.0", "v2.0.0-rc.1", "v1.0.0-beta-2"]) expect(isValidTag(ok)).toBe(true);
    for (const bad of [
      "",
      "v1.2",
      "1.2.3.4",
      "-v1.2.3",
      "v1.2.3;rm -rf /",
      "v1.2.3 ",
      "v1.2.3\nmain",
      "$(id)",
      "main",
      "V1.2.3",
      "v1.2.3+build",
      `v1.2.3-${"x".repeat(80)}`,
    ])
      expect(isValidTag(bad), bad).toBe(false);
    expect(isValidTag(123)).toBe(false);
  });

  it("so sánh theo semver (không theo chữ), pre-release thấp hơn bản chính thức", () => {
    const v = (t: string) => parseSemver(t)!;
    expect(compareSemver(v("v1.10.0"), v("v1.9.9"))).toBe(1);
    expect(compareSemver(v("1.2.0"), v("v1.2.0"))).toBe(0);
    expect(compareSemver(v("v2.0.0-rc.1"), v("v2.0.0"))).toBe(-1);
    expect(compareSemver(v("v2.0.0-rc.2"), v("v2.0.0-rc.10"))).toBe(-1);
    expect(compareSemver(v("v2.0.0-alpha"), v("v2.0.0-alpha.1"))).toBe(-1);
    expect(compareSemver(v("v2.0.0-1"), v("v2.0.0-alpha"))).toBe(-1);
    expect(parseSemver("v1.0.0-rc..1")).toBeNull();
  });

  it("lọc tag lạ, bỏ trùng, mới nhất trước, mặc định ẩn pre-release", () => {
    const tags = ["v1.2.0", "v1.10.0", "junk", "1.9.3", "v2.0.0-rc.1", "v1.10.0", "release-5"];
    expect(sortTags(tags).map((t) => t.tag)).toEqual(["v1.10.0", "1.9.3", "v1.2.0"]);
    expect(sortTags(tags, { includePrerelease: true })[0].tag).toBe("v2.0.0-rc.1");
  });

  it("regex của web, của bộ cập nhật và của update.sh giống nhau", () => {
    expect(UPDATER_TAG_RE.source).toBe(TAG_RE.source);
    const sh = readFileSync(join(process.cwd(), "deploy/update.sh"), "utf8");
    expect(sh).toContain(`TAG_RE='^v?[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.-]+)?$'`);
  });
});

describe("bộ cập nhật: kiểm tra dữ liệu POST /update", () => {
  it("nhận tag hợp lệ, bỏ trống = tag mới nhất", () => {
    expect(parseUpdateBody(JSON.stringify({ requestedBy: "a@b.vn", ref: "v1.4.0" }))).toEqual({
      ok: true,
      requestedBy: "a@b.vn",
      ref: "v1.4.0",
    });
    expect(parseUpdateBody(JSON.stringify({ requestedBy: "a@b.vn" }))).toEqual({
      ok: true,
      requestedBy: "a@b.vn",
      ref: null,
    });
    expect(parseUpdateBody("")).toEqual({ ok: true, requestedBy: null, ref: null });
  });

  it("từ chối ref không phải tag semver (chặn chèn lệnh / tuỳ chọn git)", () => {
    for (const ref of ["main", "--upload-pack=x", "v1.2.3;id", "v1.2.3$(id)", "v1.2.3\n", 1, ["v1.2.3"], { a: 1 }])
      expect(parseUpdateBody(JSON.stringify({ ref })).ok, String(ref)).toBe(false);
    expect(parseUpdateBody("{không phải json").ok).toBe(false);
    expect(parseUpdateBody("[]").ok).toBe(false);
    expect(isValidRef("v1.2.3")).toBe(true);
  });

  it("cắt requestedBy quá dài", () => {
    const r = parseUpdateBody(JSON.stringify({ requestedBy: "x".repeat(500) }));
    expect(r.ok && r.requestedBy?.length).toBe(200);
  });

  it("nhận biết bộ cập nhật đời cũ (không có features)", () => {
    expect(supportsRef({ features: ["ref"] })).toBe(true);
    expect(supportsRef({})).toBe(false);
    expect(supportsRef(null)).toBe(false);
  });
});

describe("phiên bản đang chạy", () => {
  it("có tag: hiện tag + commit", () => {
    vi.stubEnv("GIT_SHA", A);
    vi.stubEnv("GIT_TAG", "v1.4.0");
    const cur = currentVersion();
    expect(cur.tag).toBe("v1.4.0");
    expect(describeVersion(cur)).toEqual({ title: "v1.4.0", hint: "Commit aaaaaaa", tagged: true });
  });

  it("build từ nhánh: hiện commit, ghi rõ chưa gắn tag; tag tìm được trên GitHub thì dùng", () => {
    vi.stubEnv("GIT_SHA", A);
    vi.stubEnv("GIT_TAG", "");
    const cur = currentVersion();
    expect(cur.tag).toBeNull();
    expect(describeVersion(cur).title).toBe("aaaaaaa");
    expect(describeVersion(cur).hint).toMatch(/chưa gắn tag/);
    expect(describeVersion(cur, "v1.3.0").title).toBe("v1.3.0");
  });

  it("không có GIT_SHA thì là bản phát triển; GIT_TAG lạ bị bỏ qua", () => {
    vi.stubEnv("GIT_SHA", "unknown");
    vi.stubEnv("GIT_TAG", "$(id)");
    const cur = currentVersion();
    expect(cur.shortSha).toBe("dev");
    expect(cur.tag).toBeNull();
    expect(describeVersion(cur).hint).toBe("Môi trường phát triển");
  });

  it("quan hệ tag ↔ bản đang chạy", () => {
    const t = (name: string, sha: string) => ({ ...parseSemver(name)!, sha });
    const cur = parseSemver("v1.3.0");
    expect(relationOf(t("v1.4.0", B), cur, A)).toBe("newer");
    expect(relationOf(t("v1.2.0", C), cur, A)).toBe("older");
    expect(relationOf(t("v1.3.0", A), cur, A)).toBe("current");
    expect(relationOf(t("v1.0.0", A), null, A)).toBe("current");
    expect(relationOf(t("v1.0.0", B), null, A)).toBe("unknown");
  });
});

describe("kiểm tra cập nhật theo tag trên GitHub", () => {
  it("có tag mới: hasUpdate, changelog (mới nhất trước), ẩn pre-release, xác định tag đang chạy", async () => {
    vi.stubEnv("GIT_SHA", A);
    vi.stubEnv("GIT_TAG", "v1.3.0");
    const calls = mockGithub({
      "/tags?": { body: [tag("v1.4.0", B), tag("v2.0.0-rc.1", C), tag("v1.3.0", A), tag("nightly", C)] },
      [`/commits/${B}`]: { body: commit(B, "feat: mẫu CV mới") },
      "/releases/tags/v1.4.0": { body: { name: "Tháng 11", body: "Ghi chú", html_url: "https://gh/rel" } },
      "/compare/": {
        body: {
          status: "ahead",
          ahead_by: 2,
          behind_by: 0,
          html_url: "https://github.com/x/y/compare",
          files: [{}, {}, {}],
          commits: [commit(C, "fix: một"), commit(B, "feat: mẫu CV mới")],
        },
      },
    });
    const r = await checkForUpdate(cfg);
    expect(r.hasUpdate).toBe(true);
    expect(r.latest?.tag).toBe("v1.4.0");
    expect(r.latest?.release?.notes).toBe("Ghi chú");
    expect(r.changelog?.direction).toBe("forward");
    expect(r.changelog?.count).toBe(2);
    expect(r.changelog?.filesChanged).toBe(3);
    expect(r.changelog?.commits.map((c) => c.message)).toEqual(["feat: mẫu CV mới", "fix: một"]);
    expect(r.tags.map((t) => [t.name, t.relation])).toEqual([
      ["v1.4.0", "newer"],
      ["v1.3.0", "current"],
    ]);
    expect(calls[0].auth).toBe(`Basic ${Buffer.from("u:ghp_x").toString("base64")}`);
    expect(calls.some((c) => c.url.includes(`/compare/${A}...v1.4.0`))).toBe(true);
  });

  it("build từ nhánh chưa gắn tag: tìm tag theo commit đang chạy", async () => {
    vi.stubEnv("GIT_SHA", A);
    vi.stubEnv("GIT_TAG", "");
    mockGithub({
      "/tags?": { body: [tag("v1.4.0", A), tag("v1.3.0", C)] },
      "/compare/": { body: { status: "identical", ahead_by: 0, behind_by: 0, html_url: "x", commits: [] } },
    });
    const r = await checkForUpdate(cfg);
    expect(r.current.resolvedTag).toBe("v1.4.0");
    expect(r.hasUpdate).toBe(false);
    expect(r.tags.map((t) => t.relation)).toEqual(["current", "older"]);
  });

  it("build từ nhánh mới hơn tag: không báo cập nhật, có ghi chú", async () => {
    vi.stubEnv("GIT_SHA", A);
    vi.stubEnv("GIT_TAG", "");
    mockGithub({
      "/tags?": { body: [tag("v1.4.0", B)] },
      [`/compare/${A}...v1.4.0`]: { body: { status: "behind", ahead_by: 0, behind_by: 3, html_url: "x", commits: [] } },
      [`/compare/v1.4.0...${A}`]: {
        body: { status: "ahead", ahead_by: 3, behind_by: 0, html_url: "y", commits: [commit(C, "wip")] },
      },
    });
    const r = await checkForUpdate(cfg);
    expect(r.hasUpdate).toBe(false);
    expect(r.changelog?.direction).toBe("backward");
    expect(r.note).toMatch(/build từ nhánh/);
  });

  it("repo chưa có tag: không lỗi, có hướng dẫn", async () => {
    vi.stubEnv("GIT_SHA", A);
    mockGithub({ "/tags?": { body: [] } });
    const r = await checkForUpdate(cfg);
    expect(r.latest).toBeNull();
    expect(r.hasUpdate).toBe(false);
    expect(r.note).toMatch(/chưa có tag/);
  });

  it("phân trang danh sách tag", async () => {
    vi.stubEnv("GIT_SHA", "unknown");
    const page1 = Array.from({ length: 100 }, (_, i) => tag(`v1.0.${i}`, C));
    const calls = mockGithub({
      "&page=1": { body: page1 },
      "&page=2": { body: [tag("v1.1.0", B)] },
    });
    const r = await checkForUpdate(cfg);
    expect(r.latest?.tag).toBe("v1.1.0");
    expect(r.tags).toHaveLength(30);
    expect(calls.filter((c) => c.url.includes("/tags?"))).toHaveLength(2);
    expect(r.note).toMatch(/môi trường phát triển/);
  });

  it("xem trước tag cũ hơn: liệt kê thay đổi sẽ bị gỡ", async () => {
    vi.stubEnv("GIT_SHA", A);
    vi.stubEnv("GIT_TAG", "v1.4.0");
    mockGithub({
      "/tags?": { body: [tag("v1.4.0", A), tag("v1.3.0", C)] },
      [`/compare/${A}...v1.3.0`]: { body: { status: "behind", ahead_by: 0, behind_by: 1, html_url: "x", commits: [] } },
      [`/compare/v1.3.0...${A}`]: {
        body: { status: "ahead", ahead_by: 1, behind_by: 0, html_url: "y", commits: [commit(A, "feat: bị gỡ")] },
      },
    });
    const p = await previewTag(cfg, "v1.3.0");
    expect(p.relation).toBe("older");
    expect(p.changelog?.direction).toBe("backward");
    expect(p.changelog?.commits[0].message).toBe("feat: bị gỡ");
    await expect(previewTag(cfg, "v9.9.9")).rejects.toThrow(/Không tìm thấy tag/);
  });

  it("tagExists: 404 = không có", async () => {
    mockGithub({ "/git/ref/tags/v1.4.0": { body: { ref: "refs/tags/v1.4.0" } } });
    expect(await tagExists(cfg, "v1.4.0")).toBe(true);
    expect(await tagExists(cfg, "v1.5.0")).toBe(false);
  });

  it("token sai: báo lỗi tiếng Việt rõ ràng", async () => {
    mockGithub({ "/tags?": { status: 401 } });
    await expect(checkForUpdate(cfg)).rejects.toBeInstanceOf(GithubError);
    await expect(checkForUpdate(cfg)).rejects.toThrow(/Token GitHub không hợp lệ/);
  });

  it("đọc cấu hình GitHub từ .env, từ chối repo sai định dạng", () => {
    vi.stubEnv("GITHUB_USERNAME", "u");
    vi.stubEnv("GITHUB_TOKEN", "ghp_x");
    vi.stubEnv("GITHUB_REPO", "gdtnoti/AI-CV-v2");
    vi.stubEnv("GITHUB_BRANCH", "");
    expect(githubConfig()).toEqual({ username: "u", token: "ghp_x", repo: "gdtnoti/AI-CV-v2", branch: "main" });
    vi.stubEnv("GITHUB_REPO", "../../etc");
    expect(githubConfig()).toBeNull();
  });
});

describe("startUpdateAction: kiểm tra trước khi dùng mã 2FA", () => {
  function setup(updaterStatus: Record<string, unknown>, routes: Record<string, { status?: number; body?: unknown }>) {
    reauth.calls = 0;
    vi.stubEnv("UPDATER_URL", "http://updater:9000");
    vi.stubEnv("UPDATER_TOKEN", "x".repeat(32));
    vi.stubEnv("GITHUB_USERNAME", "u");
    vi.stubEnv("GITHUB_TOKEN", "ghp_x");
    vi.stubEnv("GITHUB_REPO", "gdtnoti/AI-CV-v2");
    return mockGithub({
      "updater:9000/status": { body: { status: "idle", running: false, log: "", history: [], ...updaterStatus } },
      "updater:9000/update": { status: 202, body: { started: true } },
      "/tags?": { body: [tag("v1.4.0", B), tag("v1.3.0", A)] },
      ...routes,
    });
  }

  it("bộ cập nhật đời cũ: chặn tag không phải bản mới nhất, không dùng mã 2FA", async () => {
    const calls = setup({}, {});
    const r = await startUpdateAction({ code: "123456", ref: "v1.3.0" });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/bản cũ.*v1\.4\.0/);
    expect(reauth.calls).toBe(0);
    expect(calls.some((c) => c.url.endsWith("9000/update"))).toBe(false);
  });

  it("bộ cập nhật đời cũ: cho cập nhật lên tag mới nhất, báo refHonored=false", async () => {
    const calls = setup({}, {});
    const r = await startUpdateAction({ code: "123456", ref: "v1.4.0" });
    expect(r.ok && r.data).toEqual({ started: true, ref: "v1.4.0", refHonored: false });
    expect(reauth.calls).toBe(1);
    expect(JSON.parse(calls.find((c) => c.url.endsWith("9000/update"))!.body!)).toEqual({
      requestedBy: "owner@noti.vn",
      ref: "v1.4.0",
    });
  });

  it("bộ cập nhật mới: tag không có trên GitHub → lỗi, không dùng mã 2FA; có tag → chạy", async () => {
    setup({ features: ["ref"] }, { "/git/ref/tags/v1.3.0": { body: { ref: "refs/tags/v1.3.0" } } });
    const missing = await startUpdateAction({ code: "123456", ref: "v1.2.0" });
    expect(!missing.ok && missing.error).toMatch(/Không tìm thấy tag v1\.2\.0/);
    expect(reauth.calls).toBe(0);
    const ok = await startUpdateAction({ code: "123456", ref: "v1.3.0" });
    expect(ok.ok && ok.data.refHonored).toBe(true);
    expect(reauth.calls).toBe(1);
  });

  it("đang có lần cập nhật chạy / tag sai định dạng → từ chối trước 2FA", async () => {
    setup({ running: true, status: "running", features: ["ref"] }, {});
    expect((await startUpdateAction({ code: "123456", ref: "v1.4.0" })).ok).toBe(false);
    expect((await startUpdateAction({ code: "123456", ref: "main" })).ok).toBe(false);
    expect(reauth.calls).toBe(0);
  });
});

// Windows: dùng Git Bash (bash.exe trong System32 là WSL - đường dẫn khác hệ)
const GIT_BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
const BASH = process.platform === "win32" ? (existsSync(GIT_BASH) ? GIT_BASH : null) : "bash";
const hasBash = Boolean(BASH) && spawnSync(BASH!, ["--version"], { encoding: "utf8" }).status === 0;
// Bỏ \r: bản checkout trên Windows (autocrlf) có CRLF, trên máy chủ Linux là LF
const lf = (file: string) => readFileSync(join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");

/** Chạy update.sh với repo git giả (không cần Docker - các kịch bản dưới dừng trước bước sao lưu). */
function runUpdateScenario(setup: string, args = "", env = "") {
  const script = `
set -e
T="$(mktemp -d)"; export GIT_CONFIG_GLOBAL="$T/gitconfig"; : > "$GIT_CONFIG_GLOBAL"
g() { git -c user.email=t@t -c user.name=t -c init.defaultBranch=main "$@"; }
cat > "$T/update.sh"
g init -q "$T/src"; cd "$T/src"
g commit -q --allow-empty -m c1; g tag v1.0.0
g commit -q --allow-empty -m c2; g tag v1.1.0
g commit -q --allow-empty -m c3
g clone -q "$T/src" "$T/app"; cd "$T/app"
printf 'GITHUB_USERNAME=u\\nGITHUB_TOKEN=t\\nGITHUB_REPO=o/r\\nGITHUB_BRANCH=main\\n' > .env
${setup}
set +e
APP_DIR="$T/app" RUN_FROM_UPDATER=1 UPDATE_REMOTE_URL="$T/src" ${env} bash "$T/update.sh" ${args} 2>&1
echo "EXIT=$?"
echo "HEAD=$(git -C "$T/app" log -1 --format=%s)"
echo "TAGS=$(git -C "$T/app" tag -l | tr '\\n' ' ')"
rm -rf "$T"
`;
  return spawnSync(BASH!, ["-c", script], { input: lf("deploy/update.sh"), encoding: "utf8" }).stdout;
}

// Hai test dưới chạy bash thật trên kho git tạm: trên Windows mất vài giây, quá 5 giây mặc định khi cả bộ test chạy song song
const SLOW = 40_000;

describe("deploy/update.sh", () => {
  it.skipIf(!hasBash)("cú pháp bash hợp lệ (bash -n) - update.sh và install.sh", () => {
    for (const f of ["deploy/update.sh", "deploy/install.sh"]) {
      const r = spawnSync(BASH!, ["-n"], { input: lf(f), encoding: "utf8" });
      expect(r.stderr, f).toBe("");
      expect(r.status, f).toBe(0);
    }
  });

  it.skipIf(!hasBash)(
    "không tự hạ phiên bản khi đang chạy bản mới hơn tag mới nhất; tag xoá trên GitHub bị prune",
    () => {
      const out = runUpdateScenario(`git -C "$T/src" tag -d v1.1.0 >/dev/null`);
      expect(out).toContain("Đang chạy bản mới hơn v1.0.0");
      expect(out).toContain("CAP_NHAT_THANH_CONG");
      expect(out).toContain("EXIT=0");
      expect(out).toContain("HEAD=c3");
      expect(out).toContain("TAGS=v1.0.0 \n");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "từ chối tag sai định dạng và tag không tồn tại",
    () => {
      const bad = runUpdateScenario("", "main");
      expect(bad).toContain("Tag không hợp lệ");
      expect(bad).toContain("EXIT=1");
      const missing = runUpdateScenario("", "", "UPDATE_REF=v9.9.9");
      expect(missing).toContain("Không tìm thấy tag v9.9.9");
      expect(missing).toContain("EXIT=1");
      expect(missing).toContain("HEAD=c3");
    },
    SLOW,
  );

  it("fetch tag bằng refspec tường minh (để --prune xoá được tag)", () => {
    expect(lf("deploy/update.sh")).toContain(`"+refs/tags/*:refs/tags/*"`);
  });

  it("tag chỉ đi vào script qua biến môi trường, không nối vào lệnh", () => {
    const server = readFileSync(join(process.cwd(), "deploy/updater/server.mjs"), "utf8");
    expect(server).toMatch(/UPDATE_REF: ref \|\| ""/);
    expect(server).toMatch(/spawn\("bash", \[script\]/);
  });
});

describe("tiến độ cập nhật và IP người dùng", () => {
  it("đọc bước hiện tại từ log", () => {
    expect(currentStep("==> [1/7] Lấy\n...\n==> [4/7] Build phiên bản mới")).toEqual({
      n: 4,
      total: 7,
      label: "Build phiên bản mới",
    });
    expect(currentStep("chưa có gì")).toBeNull();
  });

  it("chỉ tin CF-Connecting-IP khi TRUST_CF_HEADERS=true", () => {
    // X-Forwarded-For: lấy phần tử cuối (do proxy gần nhất thêm) - phần tử đầu client tự gửi được
    const h = new Headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9, 10.0.0.1" });
    expect(clientIp(h)).toBe("10.0.0.1");
    vi.stubEnv("TRUST_CF_HEADERS", "true");
    expect(clientIp(h)).toBe("1.1.1.1");
  });
});
