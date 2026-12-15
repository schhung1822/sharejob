import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/**
 * deploy/caddy-domain.sh sửa Caddyfile của MỘT DỰ ÁN KHÁC trên VPS, nên các đường lỗi phải trả file về y nguyên.
 * `docker`, `curl`, `sleep` là bản giả đặt đầu PATH; Caddyfile là file thật trong thư mục tạm.
 */

const GIT_BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
const BASH = process.platform === "win32" ? (existsSync(GIT_BASH) ? GIT_BASH : null) : "bash";
const hasBash = Boolean(BASH) && spawnSync(BASH!, ["--version"], { encoding: "utf8" }).status === 0;
const lf = (file: string) => readFileSync(join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
const posix = (p: string) => p.replace(/\\/g, "/");
const WITH_STUBS =
  'if command -v cygpath >/dev/null 2>&1; then STUB_BIN="$(cygpath -u "$STUB_BIN")"; fi; export PATH="$STUB_BIN:$PATH"; exec bash "$0" "$@"';
const SLOW = 40_000;
const DOMAIN = "sharejob.activate.vn";

const OTHER_PROJECT = `{
	email ops@example.com
}

ads.example.com {
	reverse_proxy web:3000
}
`;

const FAKE_DOCKER = `case "$1" in
  inspect)
    case "$3" in
      *Config.Image*) echo "\${FAKE_IMAGE:-caddy:2.11-alpine}" ;;
      *Config.Cmd*) echo "caddy run --config /etc/caddy/Caddyfile --adapter caddyfile" ;;
      *Mounts*) echo "/etc/caddy/Caddyfile|$FAKE_CADDYFILE"; echo "/data|/var/lib/x" ;;
    esac ;;
  exec)
    shift 2
    case "$1 $2" in
      "caddy validate")
        if [ -n "\${FAKE_BAD_NEW:-}" ] && grep -q '>>> ai-cv' "$FAKE_CADDYFILE"; then echo "parse error"; exit 1; fi ;;
      "caddy reload")
        echo reload >> "$FAKE_LOG"
        if [ -n "\${FAKE_RELOAD_FAILS:-}" ] && grep -q '>>> ai-cv' "$FAKE_CADDYFILE"; then echo "reload error"; exit 1; fi ;;
      "wget -q") exit "\${FAKE_UNREACHABLE:-0}" ;;
      "grep -qF") grep -qF "$3" "$FAKE_CADDYFILE" ;;
    esac ;;
esac
exit 0`;

const tmpDirs: string[] = [];
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

function setup(caddyfile = OTHER_PROJECT) {
  const dir = mkdtempSync(join(tmpdir(), "aicv-caddytest-"));
  tmpDirs.push(dir);
  const bin = join(dir, "bin");
  const app = join(dir, "app");
  mkdirSync(bin);
  mkdirSync(app);
  const stubs = {
    docker: FAKE_DOCKER,
    curl: `[ -n "\${FAKE_NO_CERT:-}" ] && exit 35; echo '{"ok":true,"version":"1.2.0","sha":"x"}'`,
    sleep: "exit 0",
  };
  for (const [name, body] of Object.entries(stubs)) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(join(app, ".env"), `DOMAIN=${DOMAIN}\nPROXY_KIND=docker:ads-mcp-caddy-1\n`);
  const cf = join(dir, "Caddyfile");
  writeFileSync(cf, caddyfile);
  // Bỏ dòng kiểm tra root (Git Bash/CI không chạy bằng root)
  const script = join(dir, "caddy-domain.sh");
  writeFileSync(script, lf("deploy/caddy-domain.sh").replace(/^\[\[ \$EUID -eq 0 \]\].*\n/m, ""));

  const run = (args: string[] = [], env: Record<string, string> = {}) => {
    const r = spawnSync(BASH!, ["-c", WITH_STUBS, posix(script), ...args], {
      encoding: "utf8",
      env: {
        ...process.env,
        STUB_BIN: posix(bin),
        APP_DIR: posix(app),
        FAKE_CADDYFILE: posix(cf),
        FAKE_LOG: posix(join(dir, "docker.log")),
        ...env,
      },
    });
    return { status: r.status, out: `${r.stdout}${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, "") };
  };
  return {
    run,
    read: () => readFileSync(cf, "utf8"),
    backups: () => (existsSync(join(app, "backups")) ? readdirSync(join(app, "backups")) : []),
    backup: (name: string) => readFileSync(join(app, "backups", name), "utf8"),
  };
}

const blocks = (s: string) => s.split(`# >>> ai-cv ${DOMAIN} `).length - 1;

describe("deploy/caddy-domain.sh", () => {
  it.skipIf(!hasBash)("cú pháp bash hợp lệ", () => {
    const r = spawnSync(BASH!, ["-n"], { input: lf("deploy/caddy-domain.sh"), encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });

  it.skipIf(!hasBash)(
    "thêm đúng một khối vào cuối, giữ nguyên cấu hình dự án kia, có sao lưu; chạy lại không trùng",
    () => {
      const t = setup();
      const first = t.run();
      expect(first.out).toContain(`https://${DOMAIN} đã vào AI-CV`);
      expect(first.status).toBe(0);
      const after = t.read();
      expect(after.startsWith(OTHER_PROJECT)).toBe(true);
      expect(blocks(after)).toBe(1);
      expect(after).toContain(`${DOMAIN} {\n\tencode zstd gzip\n\treverse_proxy ai-cv-web:3000 {`);
      expect(after).toContain("header_up CF-Connecting-IP {remote_host}");
      expect(after.trimEnd().endsWith(`# <<< ai-cv ${DOMAIN}`)).toBe(true);
      expect(t.backups()).toHaveLength(1);
      expect(t.backup(t.backups()[0])).toBe(OTHER_PROJECT);

      expect(t.run().status).toBe(0);
      expect(t.read()).toBe(after);
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "cấu hình mới không qua validate hoặc reload lỗi: trả Caddyfile về y nguyên",
    () => {
      for (const env of [{ FAKE_BAD_NEW: "1" }, { FAKE_RELOAD_FAILS: "1" }] as Record<string, string>[]) {
        const t = setup();
        const r = t.run([], env);
        expect(r.status, JSON.stringify(env)).toBe(1);
        expect(r.out, JSON.stringify(env)).toContain("Đã trả Caddyfile của ads-mcp-caddy-1 về y nguyên");
        expect(t.read(), JSON.stringify(env)).toBe(OTHER_PROJECT);
      }
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "không sửa gì khi: domain đã được cấu hình chỗ khác, không phải Caddy, Caddy không gọi được web",
    () => {
      const taken = `${OTHER_PROJECT}\n${DOMAIN} {\n\trespond "x"\n}\n`;
      const cases: { file?: string; env?: Record<string, string>; text: string }[] = [
        { file: taken, text: "đã có cấu hình khác" },
        { env: { FAKE_IMAGE: "nginx:alpine" }, text: "không phải Caddy" },
        { env: { FAKE_UNREACHABLE: "1" }, text: "không gọi được http://ai-cv-web:3000" },
      ];
      for (const c of cases) {
        const t = setup(c.file);
        const r = t.run([], c.env);
        expect(r.out, c.text).toContain(c.text);
        expect(r.status, c.text).toBe(1);
        expect(t.read(), c.text).toBe(c.file ?? OTHER_PROJECT);
        expect(t.backups(), c.text).toHaveLength(0);
      }
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "chưa xin được chứng chỉ: giữ cấu hình đã thêm (Caddy tự thử lại) nhưng báo lỗi rõ",
    () => {
      const t = setup();
      const r = t.run([], { FAKE_NO_CERT: "1" });
      expect(r.status).toBe(1);
      expect(r.out).toContain("chưa có chứng chỉ");
      expect(r.out).not.toContain("Đã trả Caddyfile");
      expect(blocks(t.read())).toBe(1);
    },
    SLOW,
  );

  it.skipIf(!hasBash)(
    "--remove gỡ đúng khối của AI-CV; chưa có khối thì không đụng file",
    () => {
      const t = setup();
      const none = t.run(["--remove"]);
      expect(none.status).toBe(0);
      expect(none.out).toContain("không có gì để gỡ");
      expect(t.backups()).toHaveLength(0);

      t.run();
      const r = t.run(["--remove"]);
      expect(r.status).toBe(0);
      expect(t.read()).toBe(OTHER_PROJECT);
      expect(t.run(["--xoa"]).out).toContain("Tham số không hiểu");
    },
    SLOW,
  );
});
