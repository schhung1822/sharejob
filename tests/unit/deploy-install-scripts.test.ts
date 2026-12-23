import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";

/**
 * deploy/remote-install.sh (cài lần đầu từ máy bạn qua SSH) và deploy/preflight.sh (kiểm tra chỉ đọc trên VPS).
 * Không cần mạng, SSH hay Docker: `ssh`, `sudo`, `docker`, `ss`... là bản giả đặt đầu PATH, ghi lại tham số
 * để kiểm tra lệnh thật sự sẽ gửi lên VPS.
 */

const GIT_BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
const BASH = process.platform === "win32" ? (existsSync(GIT_BASH) ? GIT_BASH : null) : "bash";
const hasBash = Boolean(BASH) && spawnSync(BASH!, ["--version"], { encoding: "utf8" }).status === 0;
const isRoot = hasBash && spawnSync(BASH!, ["-c", "id -u"], { encoding: "utf8" }).stdout.trim() === "0";
// Bỏ \r: bản checkout trên Windows (autocrlf) có CRLF, trên máy chủ Linux là LF
const lf = (file: string) => readFileSync(join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
const posix = (p: string) => p.replace(/\\/g, "/");

const SLOW = 40_000;
// Host không thể phân giải (TLD .invalid theo RFC 2606): lỡ ssh giả không được dùng thì cũng không chạm mạng thật
const HOST = "deploy@vps.invalid";
// bash của Git trên Windows là login shell và xếp lại PATH khi khởi động, nên đặt PATH giả BÊN TRONG bash rồi mới chạy script
// (cygpath: C:/x/bin có dấu ":" nên không đặt thẳng vào PATH được)
const WITH_STUBS =
  'if command -v cygpath >/dev/null 2>&1; then STUB_BIN="$(cygpath -u "$STUB_BIN")"; fi; export PATH="$STUB_BIN:$PATH"; exec bash "$0" "$@"';
const tmpDirs: string[] = [];
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), "aicv-deploytest-"));
  tmpDirs.push(d);
  return d;
}

/** Ghi một lệnh giả (shell script) vào `bin`. */
function stub(bin: string, name: string, body: string) {
  mkdirSync(bin, { recursive: true });
  const file = join(bin, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  chmodSync(file, 0o755);
}

/** `ssh` giả: ghi mỗi tham số một dòng vào $FAKE_SSH_LOG; mode "run" chạy lệnh từ xa như sshd (sh -c). */
function fakeSsh(bin: string) {
  stub(
    bin,
    "ssh",
    `: > "$FAKE_SSH_LOG"
for a in "$@"; do printf '%s\\n' "$a" >> "$FAKE_SSH_LOG"; done
if [ "\${FAKE_SSH_MODE:-record}" = run ]; then
  for last; do :; done
  exec sh -c "$last"
fi
exit "\${FAKE_SSH_EXIT:-0}"`,
  );
}

type Run = { status: number | null; out: string; sshArgs: string[] | null };

function runRemoteInstall(
  args: string[],
  opts: { env?: Record<string, string>; root?: string; bin?: string; mode?: "record" | "run"; sshExit?: number } = {},
): Run {
  const dir = tmp();
  const bin = opts.bin ?? join(dir, "bin");
  fakeSsh(bin);
  const log = join(dir, "ssh.log");
  const r = spawnSync(
    BASH!,
    ["-c", WITH_STUBS, posix(join(opts.root ?? process.cwd(), "deploy/remote-install.sh")), ...args],
    {
      cwd: opts.root ?? process.cwd(),
      encoding: "utf8",
      input: "",
      env: {
        ...process.env,
        STUB_BIN: posix(bin),
        FAKE_SSH_LOG: posix(log),
        FAKE_SSH_MODE: opts.mode ?? "record",
        FAKE_SSH_EXIT: String(opts.sshExit ?? 0),
        ...opts.env,
      },
    },
  );
  const sshArgs = existsSync(log) ? readFileSync(log, "utf8").split("\n").slice(0, -1) : null;
  return { status: r.status, out: `${r.stdout}${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, ""), sshArgs };
}

/** Giải tar (GNU, tên ngắn) thành { tên: nội dung }. */
function untar(buf: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let off = 0;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = h
      .subarray(0, 100)
      .toString("utf8")
      .replace(/\0[\s\S]*$/, "");
    const size = parseInt(
      h
        .subarray(124, 136)
        .toString("utf8")
        .replace(/\0[\s\S]*$/, "")
        .trim() || "0",
      8,
    );
    files[name.replace(/^\.\//, "")] = buf.subarray(off + 512, off + 512 + size).toString("utf8");
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

/** Lấy gói đã nén từ lệnh gửi lên VPS (đối số cuối của ssh). */
function payloadOf(remoteCmd: string): Record<string, string> {
  const m = /echo "([A-Za-z0-9+/=]+)" \| base64 -d/.exec(remoteCmd);
  expect(m, "lệnh từ xa phải chứa gói base64").not.toBeNull();
  return untar(gunzipSync(Buffer.from(m![1], "base64")));
}

describe("deploy/remote-install.sh", () => {
  it.skipIf(!hasBash)("cú pháp bash hợp lệ (bash -n) - remote-install, preflight, install", () => {
    for (const f of ["deploy/remote-install.sh", "deploy/preflight.sh", "deploy/install.sh"]) {
      const r = spawnSync(BASH!, ["-n"], { input: lf(f), encoding: "utf8" });
      expect(r.stderr, f).toBe("");
      expect(r.status, f).toBe(0);
    }
  });

  it.skipIf(!hasBash)("từ chối đầu vào xấu và không bao giờ gọi ssh", () => {
    const cases: { args: string[]; env?: Record<string, string>; expect: string }[] = [
      { args: [], expect: "Thiếu máy chủ" },
      { args: ["-oProxyCommand=touch_x"], expect: "Tham số không hiểu" },
      { args: ["a;rm"], expect: "Máy chủ không hợp lệ" },
      { args: ["a b"], expect: "Máy chủ không hợp lệ" },
      { args: [], env: { DEPLOY_HOST: "-oProxyCommand=x" }, expect: "Máy chủ không hợp lệ" },
      { args: [HOST], env: { DEPLOY_SSH_PORT: "22;x" }, expect: "DEPLOY_SSH_PORT không hợp lệ" },
      { args: ["a@1.1.1.1", "b@2.2.2.2"], expect: "Chỉ nhận một máy chủ" },
    ];
    for (const c of cases) {
      const r = runRemoteInstall(c.args, { env: c.env });
      expect(r.out, JSON.stringify(c)).toContain(c.expect);
      expect(r.status, JSON.stringify(c)).toBe(1);
      expect(r.sshArgs, `ssh không được gọi: ${JSON.stringify(c)}`).toBeNull();
    }
  });

  it.skipIf(!hasBash)("--dry-run: kiểm tra bộ cài, không SSH, gói còn dưới giới hạn dòng lệnh Windows", () => {
    const r = runRemoteInstall([HOST, "--dry-run"]);
    expect(r.status).toBe(0);
    expect(r.out).toContain("Dry-run");
    expect(r.sshArgs).toBeNull();
    const size = Number(/\((\d+) ký tự sau khi nén\)/.exec(r.out)?.[1]);
    expect(size).toBeGreaterThan(1000);
    expect(size).toBeLessThanOrEqual(24_000);
  });

  it.skipIf(!hasBash)(
    "lệnh gửi lên VPS: ssh -t, host sau --, một gói duy nhất gồm install/preflight/run, không nháy đơn thừa",
    () => {
      const r = runRemoteInstall([HOST, "--yes"], { env: { DEPLOY_SSH_PORT: "2222" } });
      expect(r.status).toBe(0);
      expect(r.out).toContain("Cài đặt hoàn tất");
      const a = r.sshArgs!;
      expect(a.slice(0, 7)).toEqual([
        "-t",
        "-p",
        "2222",
        "-o",
        "ServerAliveInterval=30",
        "-o",
        "ServerAliveCountMax=20",
      ]);
      expect(a[7]).toBe("--");
      expect(a[8]).toBe(HOST);
      expect(a).toHaveLength(10);
      const cmd = a[9];
      expect(cmd.startsWith("bash -c '")).toBe(true);
      expect(cmd.endsWith("'")).toBe(true);
      // Chỉ 2 nháy đơn (bọc ngoài) - bên trong có nháy đơn thì lệnh bị cắt sai trên VPS
      expect(cmd.split("'").length - 1).toBe(2);
      expect(cmd).toContain("mktemp -d /tmp/aicv-install.");
      expect(cmd).toContain('rm -rf "$d"');

      const files = payloadOf(cmd);
      expect(Object.keys(files).sort()).toEqual(["install.sh", "preflight.sh", "run.sh"]);
      expect(files["install.sh"]).toBe(lf("deploy/install.sh"));
      expect(files["preflight.sh"]).toBe(lf("deploy/preflight.sh"));
      // run.sh: xin sudo, kiểm tra trước, hỏi lại rồi mới cài; không chứa bí mật
      const run = files["run.sh"];
      expect(run).toContain("sudo -v");
      expect(run).toContain('bash "$D/preflight.sh"');
      expect(run).toContain('bash "$D/install.sh"');
      expect(run.indexOf("preflight.sh")).toBeLessThan(run.indexOf("install.sh"));
      expect(run).toContain("Tiếp tục cài AI-CV?");
      expect(run).not.toMatch(/ghp_|password|token/i);
    },
    SLOW,
  );

  it.skipIf(!hasBash)("file checkout kiểu Windows (CRLF) vẫn gửi đi dạng LF và qua kiểm tra cú pháp", () => {
    const root = tmp();
    mkdirSync(join(root, "deploy"));
    writeFileSync(join(root, "deploy/remote-install.sh"), lf("deploy/remote-install.sh"));
    for (const f of ["install.sh", "preflight.sh"]) {
      writeFileSync(join(root, "deploy", f), lf(`deploy/${f}`).replace(/\n/g, "\r\n"));
    }
    const r = runRemoteInstall([HOST, "--yes"], { root });
    expect(r.out).not.toContain("lỗi cú pháp");
    expect(r.status).toBe(0);
    const files = payloadOf(r.sshArgs![9]);
    expect(files["install.sh"]).not.toContain("\r");
    expect(files["preflight.sh"]).not.toContain("\r");
    expect(files["install.sh"]).toBe(lf("deploy/install.sh"));
  });

  it.skipIf(!hasBash)("bản cài có lỗi cú pháp thì dừng trước khi SSH", () => {
    const root = tmp();
    mkdirSync(join(root, "deploy"));
    writeFileSync(join(root, "deploy/remote-install.sh"), lf("deploy/remote-install.sh"));
    writeFileSync(join(root, "deploy/install.sh"), "if then fi (\n");
    writeFileSync(join(root, "deploy/preflight.sh"), lf("deploy/preflight.sh"));
    const r = runRemoteInstall([HOST, "--yes"], { root });
    expect(r.out).toContain("deploy/install.sh có lỗi cú pháp");
    expect(r.status).toBe(1);
    expect(r.sshArgs).toBeNull();
  });

  it.skipIf(!hasBash)("không có bàn phím thì đòi --yes thay vì tự kết nối", () => {
    const r = runRemoteInstall([HOST]);
    expect(r.out).toContain("Thêm --yes");
    expect(r.status).toBe(1);
    expect(r.sshArgs).toBeNull();
  });

  it.skipIf(!hasBash)(
    "đổi mã thoát của VPS thành thông báo dễ hiểu",
    () => {
      const cases: [number, string, number][] = [
        [255, `Không SSH được vào ${HOST}`, 1],
        [10, "không dùng được sudo", 1],
        [11, "chưa đủ điều kiện cài", 1],
        [12, "Đã dừng theo yêu cầu", 0],
        [1, "Cài đặt dừng giữa chừng", 1],
      ];
      for (const [sshExit, text, status] of cases) {
        const r = runRemoteInstall([HOST, "--yes"], { sshExit });
        expect(r.out, `mã ${sshExit}`).toContain(text);
        expect(r.status, `mã ${sshExit}`).toBe(status);
        expect(r.out, `mã ${sshExit}`).not.toContain("Cài đặt hoàn tất");
      }
    },
    30_000,
  );

  it.skipIf(!hasBash || isRoot)(
    "chạy thật chuỗi giải nén → run.sh trên 'VPS' giả: tới đúng bước xin sudo, rồi dọn thư mục tạm",
    () => {
      const dir = tmp();
      const bin = join(dir, "bin");
      stub(bin, "sudo", "exit 1"); // sudo -v thất bại
      const countTmp = () =>
        Number(
          spawnSync(BASH!, ["-c", "ls -d /tmp/aicv-install.* 2>/dev/null | wc -l"], { encoding: "utf8" }).stdout.trim(),
        );
      const before = countTmp();
      const r = runRemoteInstall([HOST, "--yes"], { bin, mode: "run" });
      expect(r.out).toContain("Cài đặt cần quyền quản trị");
      expect(r.out).toContain("không dùng được sudo");
      expect(r.status).toBe(1);
      expect(countTmp()).toBe(before);
    },
    SLOW,
  );
});

describe("deploy/preflight.sh", () => {
  /** Chạy preflight với lệnh hệ thống giả (bỏ dòng kiểm tra root - Git Bash/CI không chạy bằng root). */
  function preflight(stubs: Record<string, string>) {
    const dir = tmp();
    const bin = join(dir, "bin");
    const base: Record<string, string> = {
      "apt-get": "exit 0",
      pgrep: "exit 1",
      systemctl: "exit 1",
      ss: "",
      docker: "exit 1",
      curl: `case "$*" in *ipify*) echo 203.0.113.7 ;; esac; exit 0`,
    };
    for (const [name, body] of Object.entries({ ...base, ...stubs })) stub(bin, name, body);
    const script = join(dir, "preflight.sh");
    writeFileSync(script, lf("deploy/preflight.sh").replace(/^\[\[ \$EUID -eq 0 \]\].*\n/m, ""));
    const r = spawnSync(BASH!, ["-c", WITH_STUBS, posix(script)], {
      encoding: "utf8",
      env: { ...process.env, STUB_BIN: posix(bin) },
    });
    return { status: r.status, out: `${r.stdout}${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, "") };
  }

  const NGINX_PORTS = `case "$*" in
  *"sport = :80"*) echo 'LISTEN 0 511 0.0.0.0:80 0.0.0.0:* users:(("nginx",pid=10,fd=6))' ;;
  *"sport = :443"*) echo 'LISTEN 0 511 0.0.0.0:443 0.0.0.0:* users:(("nginx",pid=10,fd=7))' ;;
esac`;
  const DOCKER_N8N = `case "$1" in
  info) exit 0 ;;
  --version) echo "Docker version 27.1.1, build abc" ;;
  compose) echo "2.29.1" ;;
  ps) case "$*" in
    *"--format {{.Image}}"*) echo "n8nio/n8n" ;;
    *) echo "  - n8n (n8nio/n8n) 0.0.0.0:5678->5678/tcp"; echo "  - ai-cv-web-1 (ai-cv-web) 127.0.0.1:3100->3000/tcp" ;;
  esac ;;
esac`;

  it.skipIf(!hasBash || isRoot)("không phải root thì dừng ngay, không đọc gì", () => {
    const r = spawnSync(BASH!, ["deploy/preflight.sh"], { encoding: "utf8" });
    expect(`${r.stdout}${r.stderr}`).toContain("Chạy bằng quyền root");
    expect(r.status).toBe(1);
  });

  it.skipIf(!hasBash)(
    "VPS có Nginx giữ 80/443 + container khác: khuyên Cloudflare Tunnel, liệt kê dự án đang chạy",
    () => {
      const r = preflight({ ss: NGINX_PORTS, docker: DOCKER_N8N });
      expect(r.status).toBe(0);
      expect(r.out).toContain("Cổng 80:  nginx");
      expect(r.out).toContain("Cổng 443: nginx");
      expect(r.out).toContain("203.0.113.7");
      expect(r.out).toContain("n8n (n8nio/n8n)");
      // Container của chính AI-CV không tính là "dự án khác"
      expect(r.out).not.toContain("  - ai-cv-web-1");
      expect(r.out).toContain("Khuyên chọn 1) Cloudflare Tunnel");
      expect(r.out).toContain("thêm riêng 1 site cho domain mới vào nginx");
      expect(r.out).toContain("Không làm: dừng / sửa / xoá chương trình đang chạy");
      expect(r.out).toContain("Kiểm tra xong - có thể cài");
    },
  );

  it.skipIf(!hasBash)("cổng trống, chưa có Docker: nói rõ sẽ cài Docker, gợi ý IP để trỏ domain", () => {
    const r = preflight({});
    expect(r.status).toBe(0);
    expect(r.out).toContain("Cổng 80:  trống");
    expect(r.out).toContain("Chưa có Docker");
    expect(r.out).toContain("cài Docker");
    expect(r.out).toContain("Trỏ domain về IP 203.0.113.7");
  });

  it.skipIf(!hasBash)("chương trình lạ giữ cổng 80/443: không hứa tự cấu hình", () => {
    const r = preflight({
      ss: `case "$*" in *"sport = :80"*) echo 'LISTEN 0 511 0.0.0.0:80 0.0.0.0:* users:(("haproxy",pid=9,fd=5))' ;; esac`,
    });
    expect(r.out).toContain("Cổng 80:  haproxy");
    expect(r.out).toContain("Không chọn 2/3 với chương trình này");
  });

  it.skipIf(!hasBash)("cloudflared đã chạy: nhắc để trống token và thêm Public Hostname", () => {
    const r = preflight({ ss: NGINX_PORTS, pgrep: "exit 0" });
    expect(r.out).toContain("Đã có cloudflared đang chạy");
    expect(r.out).toContain("để trống");
  });

  it.skipIf(!hasBash)("không tới được GitHub hoặc đĩa quá đầy thì chặn (mã 1)", () => {
    const noGithub = preflight({
      curl: `case "$*" in *github*) exit 1 ;; *ipify*) echo 203.0.113.7 ;; esac; exit 0`,
    });
    expect(noGithub.status).toBe(1);
    expect(noGithub.out).toContain("Không kết nối được api.github.com");
    expect(noGithub.out).toContain("Có điều kiện chặn");

    // 2GB trống (cột "Available" tính bằng KB)
    const fullDisk = preflight({
      df: `echo "Filesystem 1024-blocks Used Available Capacity Mounted"; echo "/dev/x 100000000 97903000 2097152 98% /"`,
    });
    expect(fullDisk.status).toBe(1);
    expect(fullDisk.out).toContain("Đĩa trống dưới 6GB");
  });
});

describe("scripts/install-vps.cmd", () => {
  it("chỉ chứa ký tự ASCII (cmd.exe đọc theo codepage máy) và gọi đúng deploy/remote-install.sh qua Git Bash", () => {
    const cmd = readFileSync(join(process.cwd(), "scripts/install-vps.cmd"), "utf8");
    expect(cmd).toMatch(/^[\x00-\x7F]*$/);
    expect(cmd).toContain("Git\\bin\\bash.exe");
    expect(cmd).toContain("deploy/remote-install.sh");
    expect(cmd).toContain("%*");
    // dirname trong script cần đường dẫn dấu gạch xuôi
    expect(cmd).toContain(":\\=/");
  });
});

/**
 * Nối AI-CV vào proxy chạy trong Docker của dự án khác (VD Caddy của ads-mcp).
 * Lỗi đã gặp: web AI-CV mang tên DNS "web" trên mạng của proxy; proxy kia gọi "web:3000" nên DNS xoay vòng
 * giữa hai container, domain của dự án kia thi thoảng hiện AI-CV. Giờ chỉ container ai-cv-link (tên riêng) vào mạng đó.
 */
describe("deploy: nối vào proxy Docker của dự án khác", () => {
  /** Từ `marker` tới dòng "}" đóng đầu tiên sau `fnStart` (hoặc sau chính marker). */
  function slice(src: string, marker: string, fnStart = marker): string {
    const from = src.indexOf(marker);
    expect(from, `không thấy ${marker}`).toBeGreaterThanOrEqual(0);
    const end = src.indexOf("\n}\n", src.indexOf(fnStart, from));
    expect(end).toBeGreaterThan(from);
    return src.slice(from, end + 3);
  }
  const installSrc = lf("deploy/install.sh");
  const doctorSrc = lf("deploy/doctor.sh");
  const generator = slice(installSrc, 'LINK_IMAGE="', "setup_docker_proxy() {");
  const migrate = slice(doctorSrc, "migrate_overlay() {");
  const leaks = slice(doctorSrc, "alias_leaks() {");
  const linkImage = (src: string) => /^LINK_IMAGE="([^"]+)"/m.exec(src)?.[1];

  /** Chạy hàm thật trong `script` (đã gắn docker giả); trả stdout. */
  function run(script: string, dockerBody: string, env: Record<string, string> = {}): string {
    const dir = tmp();
    const bin = join(dir, "bin");
    stub(bin, "docker", dockerBody);
    const file = join(dir, "run.sh");
    writeFileSync(file, script);
    const r = spawnSync(BASH!, ["-c", WITH_STUBS, posix(file)], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, STUB_BIN: posix(bin), ...env },
    });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
    return r.stdout;
  }

  const FAKE_PROXY = `[ "$1" = inspect ] || exit 1
case "$3" in
  *Config.Image*) echo "$FAKE_PROXY_IMAGE" ;;
  *NetworkSettings*) echo "edge-net " ;;
  *) echo "--entrypoints.websecure.address=:443 --certificatesresolvers.le.acme.tlschallenge=true" ;;
esac`;
  const STUBS =
    'say(){ :; }; ok(){ :; }; warn(){ :; }; die(){ echo "DIE: $*" >&2; exit 1; }\n' +
    'DOMAIN=sharejob.example.vn; MODE=3; LE_EMAIL=admin@example.vn; PROXY_NOTE=""; COMPOSE_FILES=""\n';
  /** compose.proxy.yml do setup_docker_proxy sinh ra cho proxy dùng ảnh `image`. */
  function overlayFor(image: string): string {
    return run(
      `set -Eeuo pipefail\n${STUBS}${generator}\nmkdir -p deploy/generated\nsetup_docker_proxy proxy-ctr\ncat deploy/generated/compose.proxy.yml`,
      FAKE_PROXY,
      { FAKE_PROXY_IMAGE: image },
    );
  }
  /** Từ dòng "services:" (bỏ phần chú thích đầu file). */
  const fromServices = (yml: string) => yml.slice(yml.indexOf("\nservices:") + 1);

  // Bản cũ trên VPS (trước khi sửa): web nối thẳng vào mạng của proxy
  const OLD_CADDY = [
    "# Tạo bởi deploy/install.sh - nối web AI-CV vào mạng của proxy ads-mcp-caddy-1",
    "services:",
    "  web:",
    "    networks:",
    "      default: {}",
    "      edge:",
    "        aliases: [ai-cv-web]",
    "networks:",
    "  edge:",
    "    external: true",
    "    name: edge-net",
    "",
  ].join("\n");

  it.skipIf(!hasBash)("Caddy: chỉ ai-cv-link vào mạng proxy, web không được nối và không mang tên 'web' ở đó", () => {
    const yml = overlayFor("caddy:2.11-alpine");
    expect(yml).toMatch(/^ {2}ai-cv-link:$/m);
    expect(yml).not.toMatch(/^ {2}web:$/m);
    expect(yml).toContain("aliases: [ai-cv-web]");
    expect(yml).not.toMatch(/aliases: \[[^\]]*(?<![\w-])web(?![\w-])[^\]]*\]/);
    expect(yml).toContain('"TCP:ai-cv-web-1:3000"');
    expect(yml).toContain("name: edge-net");
    expect(yml).toContain("depends_on: [web]");
    // Chuyển tiếp TCP thuần, không cần quyền gì
    expect(yml).toContain("read_only: true");
    expect(yml).toContain("cap_drop: [ALL]");
  });

  it.skipIf(!hasBash)("Traefik: nhãn nằm ở ai-cv-link (cổng 3000), không còn gắn vào web", () => {
    const yml = overlayFor("traefik:v3.1");
    expect(yml.indexOf("ai-cv-link:")).toBeGreaterThan(-1);
    expect(yml.indexOf("labels:")).toBeGreaterThan(yml.indexOf("ai-cv-link:"));
    expect(yml).not.toMatch(/^ {2}web:$/m);
    expect(yml).toContain('traefik.http.services.ai-cv.loadbalancer.server.port: "3000"');
    expect(yml).toContain('traefik.docker.network: "edge-net"');
  });

  it.skipIf(!hasBash)("nginx-proxy: VIRTUAL_HOST đặt ở ai-cv-link", () => {
    const yml = overlayFor("nginxproxy/nginx-proxy:1.6");
    expect(yml.indexOf("VIRTUAL_HOST")).toBeGreaterThan(yml.indexOf("ai-cv-link:"));
    expect(yml).not.toMatch(/^ {2}web:$/m);
  });

  it.skipIf(!hasBash)("doctor.sh chuyển đúng bản cũ trên VPS thành bản install.sh sinh ra", () => {
    const migrated = run(
      `set -Eeuo pipefail\n${migrate}\nLINK_IMAGE="${linkImage(installSrc)}"\nprintf '%s' "$OLD" > old.yml\nmigrate_overlay old.yml new.yml\ncat new.yml`,
      "exit 1",
      { OLD: OLD_CADDY },
    );
    expect(migrated).not.toMatch(/^ {2}web:$/m);
    expect(fromServices(migrated)).toBe(fromServices(overlayFor("caddy:2.11-alpine")));
  });

  it.skipIf(!hasBash)("doctor.sh giữ nhãn Traefik của bản cũ khi chuyển", () => {
    const old = OLD_CADDY.replace(
      "        aliases: [ai-cv-web]\n",
      '        aliases: [ai-cv-web]\n    labels:\n      traefik.enable: "true"\n      traefik.http.routers.ai-cv.rule: "Host(`a.example.vn`)"\n',
    );
    const migrated = run(
      `set -Eeuo pipefail\n${migrate}\nLINK_IMAGE="${linkImage(installSrc)}"\nprintf '%s' "$OLD" > old.yml\nmigrate_overlay old.yml new.yml\ncat new.yml`,
      "exit 1",
      { OLD: old },
    );
    expect(migrated).not.toMatch(/^ {2}web:$/m);
    expect(migrated.indexOf("labels:")).toBeGreaterThan(migrated.indexOf("ai-cv-link:"));
    expect(migrated).toContain("traefik.http.routers.ai-cv.rule");
  });

  it.skipIf(!hasBash)("alias_leaks chỉ báo mạng ngoài mạng riêng của AI-CV mà web mang tên 'web'", () => {
    const out = run(
      `set -Eeuo pipefail\n${leaks}\nalias_leaks`,
      `printf 'ai-cv_default|ai-cv-web-1 web \\nads-mcp_edge|ai-cv-web-1 web ai-cv-web \\nsafe_edge|ai-cv-link ai-cv-web \\n'`,
    );
    expect(out.trim()).toBe("ads-mcp_edge|ai-cv-web-1 web ai-cv-web");
    // Sau khi chuyển: web chỉ còn ở mạng riêng, không còn gì để báo
    const clean = run(
      `set -Eeuo pipefail\n${leaks}\nalias_leaks || true`,
      `printf 'ai-cv_default|ai-cv-web-1 web \\n'`,
    );
    expect(clean.trim()).toBe("");
  });

  it("install.sh và doctor.sh dùng cùng một ảnh chuyển tiếp, ghim phiên bản (không dùng latest)", () => {
    expect(linkImage(installSrc)).toBeTruthy();
    expect(linkImage(doctorSrc)).toBe(linkImage(installSrc));
    expect(linkImage(installSrc)).toMatch(/:\d+\.\d+/);
  });

  it("caddy-domain.sh khởi động cả ai-cv-link khi nối lại, không chỉ web", () => {
    const src = lf("deploy/caddy-domain.sh");
    expect(src).toMatch(/docker compose up -d\)/);
    expect(src).not.toMatch(/docker compose up -d web\)/);
  });
});
