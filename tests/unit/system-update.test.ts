import { afterEach, describe, expect, it, vi } from "vitest";
import { checkForUpdate, currentVersion, githubConfig, GithubError } from "@/server/system/version";
import { currentStep } from "@/server/system/updater";
import { clientIp } from "@/lib/client-ip";

const cfg = { username: "u", token: "ghp_x", repo: "gdtnoti/AI-CV-v2", branch: "main" };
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

function mockGithub(routes: Record<string, { status?: number; body?: unknown }>) {
  const calls: Array<{ url: string; auth: string | null }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, auth: new Headers(init.headers).get("authorization") });
      const key = Object.keys(routes).find((k) => url.includes(k));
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

describe("kiểm tra cập nhật từ GitHub", () => {
  it("có bản mới: trả số thay đổi, danh sách commit (mới nhất trước), version mới", async () => {
    vi.stubEnv("GIT_SHA", "a".repeat(40));
    const pkg = Buffer.from(JSON.stringify({ version: "1.2.0" })).toString("base64");
    const calls = mockGithub({
      "/commits/main": { body: commit("b".repeat(40), "feat: mẫu CV mới") },
      "/contents/package.json": { body: { content: pkg, encoding: "base64" } },
      "/compare/": {
        body: {
          status: "ahead",
          ahead_by: 2,
          behind_by: 0,
          html_url: "https://github.com/x/y/compare",
          files: [{}, {}, {}],
          commits: [commit("c".repeat(40), "fix: một"), commit("b".repeat(40), "feat: mẫu CV mới")],
        },
      },
    });
    const r = await checkForUpdate(cfg);
    expect(r.hasUpdate).toBe(true);
    expect(r.behindBy).toBe(2);
    expect(r.filesChanged).toBe(3);
    expect(r.latest.version).toBe("1.2.0");
    expect(r.commits.map((c) => c.message)).toEqual(["feat: mẫu CV mới", "fix: một"]);
    expect(calls[0].auth).toBe(`Basic ${Buffer.from("u:ghp_x").toString("base64")}`);
    expect(calls.some((c) => c.url.includes(`/compare/${"a".repeat(40)}...${"b".repeat(40)}`))).toBe(true);
  });

  it("đang ở bản mới nhất: không gọi compare", async () => {
    vi.stubEnv("GIT_SHA", "b".repeat(40));
    const calls = mockGithub({
      "/commits/main": { body: commit("b".repeat(40), "feat: x") },
      "/contents/": { status: 404 },
    });
    const r = await checkForUpdate(cfg);
    expect(r.hasUpdate).toBe(false);
    expect(calls.some((c) => c.url.includes("/compare/"))).toBe(false);
  });

  it("token sai: báo lỗi tiếng Việt rõ ràng", async () => {
    mockGithub({ "/commits/main": { status: 401 } });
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

  it("phiên bản: không có GIT_SHA thì là bản phát triển", () => {
    vi.stubEnv("GIT_SHA", "unknown");
    expect(currentVersion().shortSha).toBe("dev");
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
