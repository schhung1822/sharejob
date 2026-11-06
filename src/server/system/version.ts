import "server-only";
import pkg from "../../../package.json";

/**
 * Phiên bản đang chạy: version trong package.json + commit Git được ghi vào ảnh Docker lúc build
 * (GIT_SHA, BUILD_TIME - xem Dockerfile và deploy/update.sh).
 */
export function currentVersion() {
  const sha = process.env.GIT_SHA && process.env.GIT_SHA !== "unknown" ? process.env.GIT_SHA : null;
  const built = process.env.BUILD_TIME && process.env.BUILD_TIME !== "unknown" ? process.env.BUILD_TIME : null;
  return {
    version: pkg.version,
    sha,
    shortSha: sha ? sha.slice(0, 7) : "dev",
    buildTime: built,
  };
}

export type GithubConfig = { username: string; token: string; repo: string; branch: string };

export function githubConfig(): GithubConfig | null {
  const username = process.env.GITHUB_USERNAME?.trim();
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPO?.trim();
  if (!username || !token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  return { username, token, repo, branch: process.env.GITHUB_BRANCH?.trim() || "main" };
}

export type UpdateCommit = { sha: string; message: string; author: string; date: string | null; url: string };
export type UpdateCheck = {
  current: ReturnType<typeof currentVersion>;
  latest: { sha: string; message: string; date: string | null; version: string | null };
  behindBy: number;
  commits: UpdateCommit[];
  filesChanged: number;
  hasUpdate: boolean;
  compareUrl: string | null;
};

type GhCommit = {
  sha: string;
  html_url: string;
  commit: { message: string; author?: { name?: string; date?: string } | null; committer?: { date?: string } | null };
  author?: { login?: string } | null;
};

export class GithubError extends Error {}

async function gh<T>(cfg: GithubConfig, path: string): Promise<T> {
  const res = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Basic ${Buffer.from(`${cfg.username}:${cfg.token}`).toString("base64")}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "ai-cv-updater",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401)
    throw new GithubError("Token GitHub không hợp lệ hoặc đã hết hạn. Cập nhật GITHUB_TOKEN trong .env.");
  if (res.status === 403) throw new GithubError("GitHub từ chối (hết lượt gọi API hoặc token thiếu quyền repo).");
  if (res.status === 404) throw new GithubError("Không tìm thấy repo/nhánh hoặc token thiếu quyền repo.");
  if (!res.ok) throw new GithubError(`GitHub trả lỗi ${res.status}.`);
  return (await res.json()) as T;
}

const firstLine = (m: string) => m.split("\n")[0].slice(0, 200);
const toCommit = (c: GhCommit): UpdateCommit => ({
  sha: c.sha,
  message: firstLine(c.commit.message),
  author: c.author?.login ?? c.commit.author?.name ?? "",
  date: c.commit.author?.date ?? c.commit.committer?.date ?? null,
  url: c.html_url,
});

/** So sánh bản đang chạy với đầu nhánh trên GitHub. */
export async function checkForUpdate(cfg: GithubConfig): Promise<UpdateCheck> {
  const current = currentVersion();
  const head = await gh<GhCommit>(cfg, `/commits/${encodeURIComponent(cfg.branch)}`);
  let latestVersion: string | null = null;
  try {
    const file = await gh<{ content?: string; encoding?: string }>(cfg, `/contents/package.json?ref=${head.sha}`);
    if (file.content && file.encoding === "base64")
      latestVersion =
        (JSON.parse(Buffer.from(file.content, "base64").toString("utf8")) as { version?: string }).version ?? null;
  } catch {
    latestVersion = null;
  }
  const latest = {
    sha: head.sha,
    message: firstLine(head.commit.message),
    date: head.commit.committer?.date ?? null,
    version: latestVersion,
  };

  if (!current.sha) {
    // Bản chạy không có thông tin commit (VD môi trường phát triển): chỉ báo bản mới nhất
    return { current, latest, behindBy: 0, commits: [], filesChanged: 0, hasUpdate: false, compareUrl: null };
  }
  if (current.sha === head.sha) {
    return { current, latest, behindBy: 0, commits: [], filesChanged: 0, hasUpdate: false, compareUrl: null };
  }
  const cmp = await gh<{
    status: string;
    ahead_by: number;
    behind_by: number;
    commits: GhCommit[];
    files?: unknown[];
    html_url: string;
  }>(cfg, `/compare/${current.sha}...${head.sha}`);
  return {
    current,
    latest,
    behindBy: cmp.ahead_by,
    commits: cmp.commits.map(toCommit).reverse().slice(0, 50),
    filesChanged: cmp.files?.length ?? 0,
    hasUpdate: cmp.ahead_by > 0,
    compareUrl: cmp.html_url,
  };
}
