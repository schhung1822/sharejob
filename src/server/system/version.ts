import "server-only";
import pkg from "../../../package.json";
import { compareSemver, isPrerelease, isValidTag, parseSemver, sortTags, type Semver } from "./semver";

/**
 * Phiên bản đang chạy: tag Git (GIT_TAG, rỗng nếu build từ nhánh), commit (GIT_SHA) và thời điểm build (BUILD_TIME)
 * được ghi vào ảnh Docker lúc build - xem Dockerfile và deploy/update.sh. `version` = package.json.
 */
export function currentVersion() {
  const sha = process.env.GIT_SHA && /^[0-9a-f]{7,40}$/i.test(process.env.GIT_SHA) ? process.env.GIT_SHA : null;
  const built = process.env.BUILD_TIME && process.env.BUILD_TIME !== "unknown" ? process.env.BUILD_TIME : null;
  const tag = isValidTag(process.env.GIT_TAG) ? process.env.GIT_TAG : null;
  return {
    version: pkg.version,
    tag,
    sha,
    shortSha: sha ? sha.slice(0, 7) : "dev",
    buildTime: built,
  };
}
export type CurrentVersion = ReturnType<typeof currentVersion>;

/** Nhãn hiển thị phiên bản đang chạy. `resolvedTag`: tag tìm được trên GitHub trỏ đúng commit đang chạy. */
export function describeVersion(
  cur: Pick<CurrentVersion, "version" | "tag" | "sha" | "shortSha">,
  resolvedTag?: string | null,
): { title: string; hint: string; tagged: boolean } {
  const tag = cur.tag ?? resolvedTag ?? null;
  if (tag) return { title: tag, hint: cur.sha ? `Commit ${cur.shortSha}` : "Không rõ commit", tagged: true };
  if (cur.sha) return { title: cur.shortSha, hint: `Build từ nhánh, chưa gắn tag · v${cur.version}`, tagged: false };
  return { title: `v${cur.version}`, hint: "Môi trường phát triển", tagged: false };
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
/** Quan hệ của một tag so với bản đang chạy. */
export type TagRelation = "newer" | "current" | "older" | "unknown";
export type TagInfo = { name: string; sha: string; prerelease: boolean; relation: TagRelation };
export type Changelog = {
  /** forward: tag mới hơn (thêm thay đổi) · backward: tag cũ hơn (gỡ thay đổi) · same: trùng commit */
  direction: "forward" | "backward" | "same";
  count: number;
  commits: UpdateCommit[];
  filesChanged: number;
  url: string | null;
};
export type Release = { name: string | null; notes: string | null; url: string };
export type TagTarget = {
  tag: string;
  sha: string;
  date: string | null;
  message: string | null;
  release: Release | null;
};
export type UpdateCheck = {
  current: CurrentVersion & { resolvedTag: string | null };
  latest: TagTarget | null;
  hasUpdate: boolean;
  tags: TagInfo[];
  changelog: Changelog | null;
  /** Ghi chú khi không so sánh được (bản dev, commit không có trên GitHub...) */
  note: string | null;
};

type GhCommit = {
  sha: string;
  html_url: string;
  commit: { message: string; author?: { name?: string; date?: string } | null; committer?: { date?: string } | null };
  author?: { login?: string } | null;
};
type GhTag = { name: string; commit: { sha: string } };
type GhCompare = {
  status: "ahead" | "behind" | "identical" | "diverged";
  ahead_by: number;
  behind_by: number;
  commits: GhCommit[];
  files?: unknown[];
  html_url: string;
};

export class GithubError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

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
    throw new GithubError("Token GitHub không hợp lệ hoặc đã hết hạn. Cập nhật GITHUB_TOKEN trong .env.", 401);
  if (res.status === 403) throw new GithubError("GitHub từ chối (hết lượt gọi API hoặc token thiếu quyền repo).", 403);
  if (res.status === 404) throw new GithubError("Không tìm thấy repo/tag hoặc token thiếu quyền repo.", 404);
  if (!res.ok) throw new GithubError(`GitHub trả lỗi ${res.status}.`, res.status);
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
const ref = (r: string) => encodeURIComponent(r);

const TAG_PAGES = 5; // tối đa 500 tag - đủ cho nhiều năm phát hành
const TAGS_SHOWN = 30;

/** Mọi tag semver hợp lệ trên GitHub (kể cả pre-release), mới nhất trước. */
export async function listTags(cfg: GithubConfig): Promise<Array<Semver & { sha: string }>> {
  const raw: GhTag[] = [];
  for (let page = 1; page <= TAG_PAGES; page++) {
    const batch = await gh<GhTag[]>(cfg, `/tags?per_page=100&page=${page}`);
    raw.push(...batch);
    if (batch.length < 100) break;
  }
  const shaOf = new Map(raw.map((t) => [t.name, t.commit.sha]));
  return sortTags(
    raw.map((t) => t.name),
    { includePrerelease: true },
  ).map((v) => ({ ...v, sha: shaOf.get(v.tag)! }));
}

/** Thay đổi khi chuyển từ `from` (commit/tag đang chạy) sang `to` (tag đích). null nếu GitHub không so sánh được. */
export async function changelogBetween(cfg: GithubConfig, from: string, to: string): Promise<Changelog | null> {
  try {
    const cmp = await gh<GhCompare>(cfg, `/compare/${ref(from)}...${ref(to)}`);
    if (cmp.status === "identical")
      return { direction: "same", count: 0, commits: [], filesChanged: 0, url: cmp.html_url };
    if (cmp.status === "behind") {
      // Tag đích cũ hơn: liệt kê các thay đổi sẽ bị gỡ (có trong bản đang chạy, không có trong tag)
      const back = await gh<GhCompare>(cfg, `/compare/${ref(to)}...${ref(from)}`);
      return {
        direction: "backward",
        count: back.ahead_by,
        commits: back.commits.map(toCommit).reverse().slice(0, 50),
        filesChanged: back.files?.length ?? 0,
        url: back.html_url,
      };
    }
    return {
      direction: "forward",
      count: cmp.ahead_by,
      commits: cmp.commits.map(toCommit).reverse().slice(0, 50),
      filesChanged: cmp.files?.length ?? 0,
      url: cmp.html_url,
    };
  } catch (e) {
    // 404: commit đang chạy không có trên GitHub (build tay từ máy khác) - không chặn cả trang
    if (e instanceof GithubError && e.status === 404) return null;
    throw e;
  }
}

async function tagTarget(cfg: GithubConfig, tag: string, sha: string): Promise<TagTarget> {
  const [commit, release] = await Promise.all([
    gh<GhCommit>(cfg, `/commits/${ref(sha)}`).catch(() => null),
    gh<{ name?: string | null; body?: string | null; html_url: string }>(cfg, `/releases/tags/${ref(tag)}`).catch(
      () => null,
    ),
  ]);
  return {
    tag,
    sha,
    date: commit?.commit.committer?.date ?? commit?.commit.author?.date ?? null,
    message: commit ? firstLine(commit.commit.message) : null,
    release: release
      ? {
          name: release.name?.trim() || null,
          notes: release.body?.trim().slice(0, 5000) || null,
          url: release.html_url,
        }
      : null,
  };
}

/** Quan hệ tag ↔ bản đang chạy theo semver (nếu bản đang chạy có tag) hoặc theo commit. */
export function relationOf(tag: Semver & { sha: string }, cur: Semver | null, curSha: string | null): TagRelation {
  if (curSha && tag.sha === curSha) return "current";
  if (!cur) return "unknown";
  const d = compareSemver(tag, cur);
  return d > 0 ? "newer" : d < 0 ? "older" : "current";
}

/** So sánh bản đang chạy với tag semver mới nhất trên GitHub (bỏ pre-release). */
export async function checkForUpdate(cfg: GithubConfig): Promise<UpdateCheck> {
  const current = currentVersion();
  const all = await listTags(cfg);
  const stable = all.filter((t) => !isPrerelease(t));
  // Bản đang chạy chưa có GIT_TAG (build từ nhánh, hoặc bản cập nhật bằng script cũ) - thử tìm tag trỏ đúng commit
  const resolvedTag = current.tag ?? (current.sha ? (all.find((t) => t.sha === current.sha)?.tag ?? null) : null);
  const curSemver = resolvedTag ? parseSemver(resolvedTag) : null;
  const tags: TagInfo[] = stable.slice(0, TAGS_SHOWN).map((t) => ({
    name: t.tag,
    sha: t.sha,
    prerelease: false,
    relation: relationOf(t, curSemver, current.sha),
  }));
  const top = stable[0];
  const base = { current: { ...current, resolvedTag }, tags };
  if (!top) {
    return {
      ...base,
      latest: null,
      hasUpdate: false,
      changelog: null,
      note: "Repo chưa có tag phiên bản nào (dạng v1.2.3). Tạo tag phát hành theo hướng dẫn trong README.",
    };
  }
  const latest = await tagTarget(cfg, top.tag, top.sha);
  const from = current.sha ?? resolvedTag;
  if (!from) {
    return {
      ...base,
      latest,
      hasUpdate: false,
      changelog: null,
      note: "Bản đang chạy không có thông tin commit (môi trường phát triển) nên không so sánh được.",
    };
  }
  const changelog = await changelogBetween(cfg, from, top.tag);
  const relation = relationOf(top, curSemver, current.sha);
  // Có tag thì so theo semver; build từ nhánh thì so theo commit (tag có thay đổi chưa có trong bản đang chạy)
  const hasUpdate =
    relation === "newer" || (relation === "unknown" && changelog?.direction === "forward" && changelog.count > 0);
  let note: string | null = null;
  if (!changelog) note = "Không so sánh được: commit đang chạy không có trên GitHub.";
  else if (!resolvedTag && !hasUpdate && changelog.direction !== "same")
    note = `Bản đang chạy build từ nhánh và mới hơn ${top.tag}. Chọn một tag bên dưới để chuyển về bản phát hành.`;
  return { ...base, latest, hasUpdate, changelog, note };
}

/** Xem trước thay đổi khi chuyển sang một tag bất kỳ (kể cả tag cũ hơn - quay lại). */
export async function previewTag(cfg: GithubConfig, tag: string) {
  const current = currentVersion();
  const all = await listTags(cfg);
  const t = all.find((x) => x.tag === tag);
  if (!t) throw new GithubError(`Không tìm thấy tag ${tag} trên GitHub.`, 404);
  const resolvedTag = current.tag ?? (current.sha ? (all.find((x) => x.sha === current.sha)?.tag ?? null) : null);
  const curSemver = resolvedTag ? parseSemver(resolvedTag) : null;
  const from = current.sha ?? resolvedTag;
  const [target, changelog] = await Promise.all([
    tagTarget(cfg, t.tag, t.sha),
    from ? changelogBetween(cfg, from, t.tag) : Promise.resolve(null),
  ]);
  let relation = relationOf(t, curSemver, current.sha);
  if (relation === "unknown" && changelog)
    relation = changelog.direction === "backward" ? "older" : changelog.direction === "same" ? "current" : "newer";
  return { target, relation, changelog };
}

/** Tag có tồn tại trên GitHub không (khớp chính xác). */
export async function tagExists(cfg: GithubConfig, tag: string): Promise<boolean> {
  try {
    await gh(cfg, `/git/ref/tags/${ref(tag)}`);
    return true;
  } catch (e) {
    if (e instanceof GithubError && e.status === 404) return false;
    throw e;
  }
}
