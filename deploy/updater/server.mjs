/**
 * Bộ cập nhật AI-CV - máy chủ HTTP nội bộ (chỉ trong mạng Docker, KHÔNG mở cổng ra ngoài).
 * Mọi yêu cầu phải có header "x-updater-token" = UPDATER_TOKEN trong .env.
 *
 *   GET  /health  -> { ok }
 *   GET  /status  -> trạng thái lần cập nhật gần nhất + 300 dòng log cuối
 *   POST /update  -> bắt đầu cập nhật (409 nếu đang chạy)
 *
 * Trạng thái lưu trong $APP_DIR/deploy/state để vẫn còn sau khi container được tạo lại.
 */
import http from "node:http";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, chmodSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { join } from "node:path";

const APP_DIR = process.env.APP_DIR || "/opt/ai-cv";
const TOKEN = process.env.UPDATER_TOKEN || "";
const STATE_DIR = join(APP_DIR, "deploy", "state");
const STATE_FILE = join(STATE_DIR, "update.json");
const LOG_FILE = join(STATE_DIR, "update.log");
const HISTORY_FILE = join(STATE_DIR, "history.jsonl");
mkdirSync(STATE_DIR, { recursive: true });

let child = null;

function readState() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { status: "idle" };
  }
}
function writeState(s) {
  writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
}
function tail(file, lines) {
  try {
    const all = readFileSync(file, "utf8").split("\n");
    return all.slice(-lines).join("\n");
  } catch {
    return "";
  }
}
function authorized(req) {
  const got = Buffer.from(String(req.headers["x-updater-token"] || ""));
  const want = Buffer.from(TOKEN);
  return TOKEN.length >= 24 && got.length === want.length && timingSafeEqual(got, want);
}
function send(res, code, body) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

// Nếu container bị tạo lại giữa chừng (ví dụ bước cuối tự cập nhật updater), sửa trạng thái "running" treo.
{
  const s = readState();
  if (s.status === "running" && !child) {
    const log = tail(LOG_FILE, 50);
    const ok = /CAP_NHAT_THANH_CONG/.test(log);
    writeState({
      ...s,
      status: ok ? "success" : "failed",
      finishedAt: s.finishedAt || new Date().toISOString(),
      note: ok ? s.note : "Bộ cập nhật bị khởi động lại giữa chừng",
    });
  }
}

function startUpdate(requestedBy) {
  // Chạy bản sao của update.sh: git reset trong lúc chạy sẽ thay file gốc
  const script = join(STATE_DIR, "update.run.sh");
  copyFileSync(join(APP_DIR, "deploy", "update.sh"), script);
  chmodSync(script, 0o700);
  writeFileSync(LOG_FILE, "");
  const state = { status: "running", startedAt: new Date().toISOString(), requestedBy: requestedBy || null };
  writeState(state);
  child = spawn("bash", [script], {
    cwd: APP_DIR,
    env: { ...process.env, APP_DIR, UPDATE_LOG: LOG_FILE, UPDATE_STATE: STATE_FILE, RUN_FROM_UPDATER: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const onData = (d) => appendFileSync(LOG_FILE, d);
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.on("close", (code) => {
    const prev = readState();
    const done = {
      ...prev,
      status: code === 0 ? "success" : "failed",
      exitCode: code,
      finishedAt: new Date().toISOString(),
    };
    writeState(done);
    appendFileSync(HISTORY_FILE, JSON.stringify(done) + "\n");
    child = null;
  });
}

const server = http.createServer((req, res) => {
  if (!authorized(req)) return send(res, 401, { error: "unauthorized" });
  const url = new URL(req.url || "/", "http://updater");
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true });
  if (req.method === "GET" && url.pathname === "/status") {
    const history = existsSync(HISTORY_FILE)
      ? readFileSync(HISTORY_FILE, "utf8")
          .trim()
          .split("\n")
          .filter(Boolean)
          .slice(-10)
          .map((l) => JSON.parse(l))
          .reverse()
      : [];
    return send(res, 200, { ...readState(), running: Boolean(child), log: tail(LOG_FILE, 300), history });
  }
  if (req.method === "POST" && url.pathname === "/update") {
    if (child) return send(res, 409, { error: "Đang có một lần cập nhật chạy." });
    let body = "";
    req.on("data", (c) => (body += c.toString().slice(0, 2000)));
    req.on("end", () => {
      let by = null;
      try {
        by = JSON.parse(body || "{}").requestedBy || null;
      } catch {
        /* bỏ qua */
      }
      try {
        startUpdate(by);
        send(res, 202, { started: true });
      } catch (e) {
        send(res, 500, { error: String(e && e.message ? e.message : e) });
      }
    });
    return;
  }
  send(res, 404, { error: "not found" });
});

if (TOKEN.length < 24) console.error("[updater] UPDATER_TOKEN chưa đặt hoặc quá ngắn - mọi yêu cầu sẽ bị từ chối.");
server.listen(9000, "0.0.0.0", () => console.log("[updater] sẵn sàng ở cổng 9000 (nội bộ)"));
