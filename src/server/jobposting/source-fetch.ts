import "server-only";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { isPublicAddress, parseSourceUrl } from "@/lib/job-source";
import { isPersonalProfileUrl } from "@/server/knowledge/ingest-match";

/**
 * Tải một trang web công khai do người đăng tin dán (để AI đọc và viết nháp tin).
 *
 * Địa chỉ do người dùng nhập nên đây là chỗ dễ bị lợi dụng để máy chủ gọi vào mạng nội bộ (SSRF). Cách chặn:
 *  - `parseSourceUrl` chỉ nhận http(s), cổng 80/443, tên miền công khai (không IP, không `localhost`);
 *  - `guardedLookup` tự phân giải tên miền rồi từ chối nếu BẤT KỲ địa chỉ nào không công khai, và chính địa chỉ đã kiểm
 *    tra đó được dùng để kết nối (không phân giải lần hai nên không bị đổi địa chỉ giữa chừng);
 *  - mỗi lần chuyển hướng đều kiểm tra lại từ đầu, tối đa 3 lần;
 *  - giới hạn dung lượng, thời gian, kiểu nội dung; không giải nén (Accept-Encoding: identity).
 */

const PERSONAL_PAGE_MESSAGE =
  "Link này là trang hoặc tài liệu cá nhân (hồ sơ mạng xã hội, file Drive, CV, link có email hoặc số điện thoại) nên không đọc được. Bạn chỉ dán link website hoặc tin tuyển dụng của công ty.";

export class SourceFetchError extends Error {
  readonly userMessage: string;
  constructor(message: string) {
    super(message);
    this.name = "SourceFetchError";
    this.userMessage = message;
  }
}

const BLOCKED_CODE = "SOURCE_BLOCKED";
const FALLBACK = "Bạn sao chép nội dung rồi dán vào ô Ý chính.";
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
const TOTAL_TIMEOUT_MS = 10_000;
/** Số lần tải trang chạy cùng lúc trên một tiến trình: mỗi lần giữ một ổ cắm và tới 1,5 MB bộ nhớ, nên không để mở không giới hạn. */
const MAX_CONCURRENT_FETCHES = 3;
let activeFetches = 0;

function blockedError() {
  return Object.assign(new SourceFetchError("Địa chỉ này không phải trang web công khai nên chưa đọc được."), {
    code: BLOCKED_CODE,
  });
}

/** Phân giải tên miền và chỉ cho kết nối khi mọi địa chỉ trả về đều là địa chỉ công khai. */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) return callback(blockedError(), "", 4);
    if (options.all) return callback(null, addresses, undefined);
    const first = addresses[0]!;
    callback(null, first.address, first.family);
  });
};

export type RawResponse = { status: number; contentType: string; location: string; body: Buffer };
/** Một lần gọi HTTP, không tự chuyển hướng. Tách ra để kiểm thử mà không cần mạng. */
export type Transport = (url: URL, signal: AbortSignal) => Promise<RawResponse>;

const nodeTransport: Transport = (url, signal) =>
  new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    let settled = false;
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        lookup: guardedLookup,
        agent: false,
        signal,
        timeout: 8000,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; JobDraftReader/1.0)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
          "Accept-Language": "vi,en;q=0.8",
          "Accept-Encoding": "identity",
          Connection: "close",
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve({
            status: res.statusCode ?? 0,
            contentType: String(res.headers["content-type"] ?? ""),
            location: String(res.headers.location ?? ""),
            body: Buffer.concat(chunks),
          });
        };
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            chunks.push(chunk.subarray(0, chunk.length - (size - MAX_BYTES)));
            res.destroy(); // đủ phần đầu trang; phần còn lại không cần
            finish();
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", finish);
        res.on("close", finish);
        res.on("error", (e) => {
          if (settled) return;
          settled = true;
          reject(e);
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (e) => {
      if (settled) return;
      settled = true;
      reject(e);
    });
    req.end();
  });

function networkMessage(e: unknown): SourceFetchError {
  if (e instanceof SourceFetchError) return e;
  const code = typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : "";
  if (code === BLOCKED_CODE) return blockedError();
  if (code === "ENOTFOUND" || code === "EAI_AGAIN")
    return new SourceFetchError("Không tìm thấy trang web này. Bạn kiểm tra lại đường dẫn.");
  if (code.startsWith("CERT_") || code.startsWith("ERR_TLS") || code === "DEPTH_ZERO_SELF_SIGNED_CERT")
    return new SourceFetchError(`Chứng chỉ bảo mật của trang web này chưa hợp lệ nên chưa đọc được. ${FALLBACK}`);
  return new SourceFetchError(`Trang web không phản hồi kịp. Bạn thử lại sau hoặc ${FALLBACK.toLowerCase()}`);
}

function statusMessage(status: number): string {
  if (status === 401 || status === 403)
    return `Trang này cần đăng nhập hoặc không cho đọc tự động. ${FALLBACK}`;
  if (status === 404 || status === 410) return "Không tìm thấy trang này (lỗi 404). Bạn kiểm tra lại đường dẫn.";
  if (status === 429) return "Trang này đang giới hạn truy cập. Bạn thử lại sau ít phút.";
  return `Trang web trả lỗi (${status}). ${FALLBACK}`;
}

function decodeBody(res: RawResponse): string {
  const header = /charset\s*=\s*["']?([\w-]+)/i.exec(res.contentType)?.[1];
  const sniff = header ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(res.body.subarray(0, 2048).toString("latin1"))?.[1];
  try {
    return new TextDecoder(sniff ?? "utf-8").decode(res.body);
  } catch {
    return new TextDecoder("utf-8").decode(res.body);
  }
}

/** Tải trang và trả HTML (hoặc chữ trần). Mọi lỗi người dùng gặp được là `SourceFetchError` có lời nhắn tiếng Việt. */
export async function fetchSourcePage(raw: string, transport: Transport = nodeTransport): Promise<string> {
  const first = parseSourceUrl(raw);
  if (!first.ok) throw new SourceFetchError(first.message);
  if (isPersonalProfileUrl(first.url.toString())) throw new SourceFetchError(PERSONAL_PAGE_MESSAGE);
  if (activeFetches >= MAX_CONCURRENT_FETCHES)
    throw new SourceFetchError("Hệ thống đang đọc nhiều trang cùng lúc. Bạn thử lại sau ít phút.");
  activeFetches++;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);
  try {
    let url = first.url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let res: RawResponse;
      try {
        res = await transport(url, abort.signal);
      } catch (e) {
        throw networkMessage(e);
      }
      if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
        let target: string;
        try {
          target = new URL(res.location, url).toString();
        } catch {
          throw new SourceFetchError("Trang chuyển hướng tới một địa chỉ không hợp lệ.");
        }
        const next = parseSourceUrl(target);
        if (!next.ok) throw new SourceFetchError(next.message);
        if (isPersonalProfileUrl(next.url.toString())) throw new SourceFetchError(PERSONAL_PAGE_MESSAGE);
        // Trang https không được đẩy sang http: nội dung đọc về sẽ đi vào lời nhắc cho AI mà ai trên đường truyền cũng sửa được
        if (url.protocol === "https:" && next.url.protocol === "http:")
          throw new SourceFetchError("Trang chuyển từ kết nối an toàn (https) sang http nên chưa đọc được.");
        url = next.url;
        continue;
      }
      if (res.status < 200 || res.status > 299) throw new SourceFetchError(statusMessage(res.status));
      if (!/^(?:text\/html|application\/xhtml\+xml|text\/plain)/i.test(res.contentType))
        throw new SourceFetchError(
          `Đường dẫn này không phải trang web (có thể là tệp PDF, Word hoặc ảnh). ${FALLBACK}`,
        );
      return decodeBody(res);
    }
    throw new SourceFetchError("Đường dẫn chuyển hướng quá nhiều lần.");
  } finally {
    clearTimeout(timer);
    activeFetches--;
  }
}
