/**
 * Bộ cập nhật AI-CV - máy chủ HTTP nội bộ (chỉ trong mạng Docker, KHÔNG mở cổng ra ngoài).
 * Mọi yêu cầu phải có header "x-updater-token" = UPDATER_TOKEN trong .env.
 *
 *   GET  /health  -> { ok }
 *   GET  /status  -> trạng thái lần cập nhật gần nhất + 300 dòng log cuối + lịch sử + features
 *   POST /update  -> { requestedBy?, ref? } bắt đầu cập nhật (409 nếu đang chạy, 400 nếu tag sai)
 *                    ref = tag semver (v1.4.0); bỏ trống = update.sh tự chọn tag mới nhất.
 *                    Tag chỉ đi vào script qua biến môi trường UPDATE_REF, không qua dòng lệnh shell.
 *
 * Trạng thái lưu trong $APP_DIR/deploy/state để vẫn còn sau khi container được tạo lại.
 */
import http from "node:http";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, chmodSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { parseUpdateBody } from "./ref.mjs";

const APP_DIR = process.env.APP_DIR || "/opt/ai-cv";
const TOKEN = process.env.UPDATER_TOKEN || "";
const STATE_DIR = join(APP_DIR, "deploy", "state");
const STATE_FILE = join(STATE_DIR, "update.json");
const LOG_FILE = join(STATE_DIR, "update.log");
const HISTORY_FILE = join(STATE_DIR, "history.jsonl");
mkdirSync(STATE_DIR, { recursive: true });

let child = null;
let starting = false; // đã nhận POST /update, đang đọc body - chặn yêu cầu thứ hai chạy song song
const MAX_BODY = 2000;
// Khả năng của bộ cập nhật này - web dựa vào đây để biết có chọn được tag không (bản cũ bỏ qua `ref`)
const FEATURES = ["ref"];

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
function readHistory() {
  if (!existsSync(HISTORY_FILE)) return [];
  const out = [];
  for (const l of readFileSync(HISTORY_FILE, "utf8").trim().split("\n").filter(Boolean).slice(-20)) {
    try {
      out.push(JSON.parse(l));
    } catch {
      /* dòng hỏng (ghi dở) - bỏ qua thay vì làm sập bộ cập nhật */
    }
  }
  return out.reverse();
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

function startUpdate(requestedBy, ref) {
  // Chạy bản sao của update.sh: git reset trong lúc chạy sẽ thay file gốc
  const script = join(STATE_DIR, "update.run.sh");
  copyFileSync(join(APP_DIR, "deploy", "update.sh"), script);
  chmodSync(script, 0o700);
  writeFileSync(LOG_FILE, "");
  const state = {
    status: "running",
    startedAt: new Date().toISOString(),
    requestedBy: requestedBy || null,
    ref: ref || null,
  };
  writeState(state);
  child = spawn("bash", [script], {
    cwd: APP_DIR,
    // ref đã qua parseUpdateBody (regex chặt) và chỉ truyền bằng biến môi trường; "" = tag mới nhất
    env: {
      ...process.env,
      APP_DIR,
      UPDATE_LOG: LOG_FILE,
      UPDATE_STATE: STATE_FILE,
      RUN_FROM_UPDATER: "1",
      UPDATE_REF: ref || "",
    },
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
    return send(res, 200, {
      ...readState(),
      running: Boolean(child),
      log: tail(LOG_FILE, 300),
      history: readHistory(),
      features: FEATURES,
    });
  }
  if (req.method === "POST" && url.pathname === "/update") {
    // `starting`: hai yêu cầu gửi gần nhau không cùng qua được kiểm tra (startUpdate chạy khi đọc xong body)
    if (child || starting) return send(res, 409, { error: "Đang có một lần cập nhật chạy." });
    starting = true;
    let body = "";
    req.on("data", (c) => {
      if (body.length < MAX_BODY) body += c.toString().slice(0, MAX_BODY - body.length);
    });
    req.on("error", () => {
      starting = false;
    });
    req.on("end", () => {
      const parsed = parseUpdateBody(body);
      if (!parsed.ok) {
        starting = false;
        return send(res, 400, { error: parsed.error });
      }
      try {
        startUpdate(parsed.requestedBy, parsed.ref);
        send(res, 202, { started: true });
      } catch (e) {
        send(res, 500, { error: String(e && e.message ? e.message : e) });
      } finally {
        starting = false;
      }
    });
    return;
  }
  send(res, 404, { error: "not found" });
});

if (TOKEN.length < 24) console.error("[updater] UPDATER_TOKEN chưa đặt hoặc quá ngắn - mọi yêu cầu sẽ bị từ chối.");
server.listen(9000, "0.0.0.0", () => console.log("[updater] sẵn sàng ở cổng 9000 (nội bộ)"));
