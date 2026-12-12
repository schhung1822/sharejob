import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * scripts/release.sh (phát hành: đẩy nhánh, vào main, gắn tag) và deploy/remote-update.sh (SSH chạy update.sh trên VPS).
 * Chạy bằng bash thật trên kho git tạm với remote là thư mục bare (không cần mạng, SSH hay Docker); phần SSH chỉ test
 * các bước kiểm tra đầu vào, nơi script dừng trước khi gọi ssh.
 */

// Windows: dùng Git Bash (bash.exe trong System32 là WSL - đường dẫn khác hệ)
const GIT_BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
const BASH = process.platform === "win32" ? (existsSync(GIT_BASH) ? GIT_BASH : null) : "bash";
const hasBash = Boolean(BASH) && spawnSync(BASH!, ["--version"], { encoding: "utf8" }).status === 0;
// Bỏ \r: bản checkout trên Windows (autocrlf) có CRLF, trên máy chủ Linux là LF
const lf = (file: string) => readFileSync(join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");

const SLOW = 40_000;

/**
 * Dựng kho tạm: remote bare + bản làm việc có tag v1.0.0, v1.1.0 đã đẩy, đang ở nhánh feat/x hơn main một commit.
 * `setup` chạy trong bản làm việc trước khi gọi `cmd`; `$T` là thư mục tạm, `$T/remote.git` là remote.
 */
function scenario(cmd: string, setup = "") {
  const script = `
set -e
T="$(mktemp -d)"; export GIT_CONFIG_GLOBAL="$T/gitconfig"
printf '[user]\\n\\tname = t\\n\\temail = t@t\\n[init]\\n\\tdefaultBranch = main\\n' > "$GIT_CONFIG_GLOBAL"
git init -q --bare "$T/remote.git"
git init -q "$T/work"; cd "$T/work"
git remote add sharejob "$T/remote.git"
mkdir scripts deploy
printf '%s' "$RELEASE_SH" > scripts/release.sh
printf '%s' "$REMOTE_SH" > deploy/remote-update.sh
git add -A; git commit -q -m c1; git tag v1.0.0
git commit -q --allow-empty -m c2; git tag v1.1.0
git push -q sharejob main --tags
git checkout -q -b feat/x
echo x > f.txt; git add f.txt; git commit -q -m "feat: x"
${setup}
set +e
${cmd} 2>&1 </dev/null
echo "EXIT=$?"
echo "MAIN_IS_HEAD=$([ "$(git -C "$T/remote.git" rev-parse main)" = "$(git rev-parse HEAD)" ] && echo yes || echo no)"
echo "REMOTE_TAGS=$(git -C "$T/remote.git" tag -l | tr '\\n' ' ')"
echo "REMOTE_BRANCHES=$(git -C "$T/remote.git" branch --list | tr -d ' *' | tr '\\n' ' ')"
rm -rf "$T"
`;
  const r = spawnSync(BASH!, ["-c", script], {
    encoding: "utf8",
    env: { ...process.env, RELEASE_SH: lf("scripts/release.sh"), REMOTE_SH: lf("deploy/remote-update.sh") },
  });
  return r.stdout;
}

describe("scripts/release.sh", () => {
  it.skipIf(!hasBash)("cú pháp bash hợp lệ (bash -n) - release.sh và remote-update.sh", () => {
    for (const f of ["scripts/release.sh", "deploy/remote-update.sh"]) {
      const r = spawnSync(BASH!, ["-n"], { input: lf(f), encoding: "utf8" });
      expect(r.stderr, f).toBe("");
      expect(r.status, f).toBe(0);
    }
  });

  it.skipIf(!hasBash)(
    "phát hành thật: đẩy nhánh, đưa vào main bằng fast-forward, gắn và đẩy tag PATCH tiếp theo",
    () => {
      const out = scenario("bash scripts/release.sh --yes --skip-checks");
      expect(out).toContain("sẽ phát hành v1.1.1");
      expect(out).toContain("Sẽ đưa 1 commit vào sharejob/main");
      expect(out).toContain("Đã phát hành v1.1.1 lên sharejob");
      expect(out).toContain("Bước tiếp theo");
      expect(out).toContain("EXIT=0");
      expect(out).toContain("MAIN_IS_HEAD=yes");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 v1.1.1 ");
      expect(out).toContain("REMOTE_BRANCHES=feat/x main \n");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "--minor tăng số giữa; --dry-run chỉ in lệnh, không đẩy nhánh, không gắn tag, không cần xác nhận",
    () => {
      const out = scenario("bash scripts/release.sh --dry-run --skip-checks --minor");
      expect(out).toContain("sẽ phát hành v1.2.0");
      expect(out).toContain("[dry-run] git push");
      expect(out).toContain("[dry-run] git tag -a v1.2.0");
      expect(out).toContain("EXIT=0");
      expect(out).toContain("MAIN_IS_HEAD=no");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
      // Nhánh làm việc chưa được đẩy: remote chỉ có main
      expect(out).toContain("REMOTE_BRANCHES=main \n");
      // Dòng "Bản mới nhất" in đúng một lần số phiên bản
      expect(out).toContain("Bản mới nhất trên sharejob: v1.1.0  →");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "không có --yes và không có bàn phím: dừng, không đẩy gì",
    () => {
      const out = scenario("bash scripts/release.sh --skip-checks");
      expect(out).toContain("Không có bàn phím để hỏi xác nhận");
      expect(out).toContain("EXIT=1");
      expect(out).toContain("MAIN_IS_HEAD=no");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "còn thay đổi chưa commit: từ chối (tag chỉ gắn lên commit)",
    () => {
      const out = scenario("bash scripts/release.sh --yes --skip-checks", `echo y >> f.txt`);
      expect(out).toContain("Còn thay đổi chưa commit");
      expect(out).toContain("EXIT=1");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "tag đã tồn tại, phiên bản không lớn hơn bản mới nhất, hoặc sai định dạng: từ chối",
    () => {
      const exists = scenario("bash scripts/release.sh --yes --skip-checks v1.1.0");
      expect(exists).toContain("Tag v1.1.0 đã tồn tại");
      expect(exists).toContain("EXIT=1");
      const lower = scenario("bash scripts/release.sh --yes --skip-checks v1.0.5");
      expect(lower).toContain("không lớn hơn bản mới nhất (v1.1.0)");
      expect(lower).toContain("EXIT=1");
      const bad = scenario("bash scripts/release.sh --yes --skip-checks v1.2");
      expect(bad).toContain("Phiên bản 'v1.2' không hợp lệ");
      expect(bad).toContain("EXIT=1");
      for (const out of [exists, lower, bad]) {
        expect(out).toContain("MAIN_IS_HEAD=no");
        expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
      }
    },
    SLOW * 2,
  );

  it.skipIf(!hasBash)(
    "main trên GitHub có commit mới mà nhánh chưa có: không ghi đè, không gắn tag",
    () => {
      const out = scenario(
        "bash scripts/release.sh --yes --skip-checks",
        `git clone -q "$T/remote.git" "$T/other"; git -C "$T/other" commit -q --allow-empty -m other; git -C "$T/other" push -q origin main`,
      );
      expect(out).toContain("không thể fast-forward");
      expect(out).toContain("EXIT=1");
      expect(out).toContain("MAIN_IS_HEAD=no");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "docs/share-jobs-doc đang được git theo dõi: từ chối (tài liệu nội bộ không lên GitHub)",
    () => {
      const out = scenario(
        "bash scripts/release.sh --yes --skip-checks",
        `mkdir -p docs/share-jobs-doc; echo a > docs/share-jobs-doc/a.md; git add docs; git commit -q -m docs`,
      );
      expect(out).toContain("docs/share-jobs-doc đang được git theo dõi");
      expect(out).toContain("EXIT=1");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "RELEASE_REMOTE đổi được remote (và deploy kiểm tra tag trên cùng remote); thiếu remote mặc định thì báo cách thêm",
    () => {
      const out = scenario(
        "RELEASE_REMOTE=mirror bash scripts/release.sh --yes --skip-checks",
        `git remote rename sharejob mirror`,
      );
      expect(out).toContain("Đã phát hành v1.1.1 lên mirror");
      expect(out).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 v1.1.1 ");

      const missing = scenario("bash scripts/release.sh --yes --skip-checks", `git remote rename sharejob mirror`);
      expect(missing).toContain("Không có remote 'sharejob'");
      expect(missing).toContain("EXIT=1");
      expect(missing).toContain("REMOTE_TAGS=v1.0.0 v1.1.0 \n");
    },
    SLOW * 2,
  );

  it("mọi lệnh git push đều nhắm vào $REMOTE (không remote khác) và không có --force", () => {
    const src = lf("scripts/release.sh");
    // Chỉ các dòng LỆNH (có thể đứng sau "if ! " hoặc "run "), không tính câu hướng dẫn trong thông báo
    const pushes = src.split("\n").filter((l) => /^\s*(if ! )?(run )?git push\b/.test(l));
    expect(pushes.length).toBeGreaterThan(0);
    for (const l of pushes) {
      expect(l, l).toContain('"$REMOTE"');
      expect(l, l).not.toMatch(/--force|\s-f\b|--force-with-lease|\+HEAD|:\+/);
    }
  });
});

describe("deploy/remote-update.sh", () => {
  it.skipIf(!hasBash)(
    "từ chối máy chủ, thư mục, cổng, tag, địa chỉ web sai dạng trước khi chạm tới ssh",
    () => {
      const cases: Array<[string, string]> = [
        ["bash deploy/remote-update.sh 'x;rm -rf /' v1.1.0", "Máy chủ không hợp lệ"],
        ["bash deploy/remote-update.sh -oProxyCommand=evil v1.1.0", "Máy chủ không hợp lệ"],
        ["bash deploy/remote-update.sh root@1.2.3.4 'v1.1.0; id'", "Tag không hợp lệ"],
        ["bash deploy/remote-update.sh root@1.2.3.4 main", "Tag không hợp lệ"],
        ["DEPLOY_DIR=/opt/../etc bash deploy/remote-update.sh root@1.2.3.4 v1.1.0", "DEPLOY_DIR không hợp lệ"],
        ["DEPLOY_SSH_PORT=22x bash deploy/remote-update.sh root@1.2.3.4 v1.1.0", "DEPLOY_SSH_PORT không hợp lệ"],
        ["DEPLOY_URL='http://a b' bash deploy/remote-update.sh root@1.2.3.4 v1.1.0", "DEPLOY_URL không hợp lệ"],
        ["bash deploy/remote-update.sh", "Thiếu máy chủ"],
      ];
      for (const [cmd, expected] of cases) {
        const out = scenario(cmd);
        expect(out, cmd).toContain(expected);
        expect(out, cmd).toContain("EXIT=1");
      }
    },
    SLOW * 3,
  );

  it.skipIf(!hasBash)(
    "tag chưa được đẩy lên GitHub: dừng và chỉ cách đẩy, không SSH",
    () => {
      const out = scenario("bash deploy/remote-update.sh root@1.2.3.4 v9.9.9");
      expect(out).toContain("Tag v9.9.9 chưa có trên GitHub");
      expect(out).toContain("EXIT=1");
    },
    SLOW,
  );

  it("ssh nhận host sau '--' (không bị hiểu thành tuỳ chọn) và có ssh -t để hỏi được mật khẩu sudo", () => {
    const src = lf("deploy/remote-update.sh");
    expect(src).toMatch(/ssh -t [^\n]*-- "\$HOST" "\$REMOTE_CMD"/);
  });
});
