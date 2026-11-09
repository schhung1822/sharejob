import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ZaloOa } from "@prisma/client";
import { db } from "@/lib/db";
import { decrypt, decryptOptional, encrypt, normalizePhone } from "@/lib/crypto";
import { redactText } from "@/lib/redact";
import { appBaseUrl } from "@/server/mcp/url";

/**
 * Zalo OA - ZNS.
 * Tài liệu: developers.zalo.me (OA API v4, ZNS). Refresh token Zalo chỉ dùng được 1 lần → luôn lưu token mới.
 */
const OAUTH = "https://oauth.zaloapp.com/v4/oa";
const API = "https://business.openapi.zalo.me";

export type ZnsParam = { name: string; type?: string; require?: boolean; maxLength?: number; minLength?: number };

/** 0912345678 / +84912345678 → 84912345678 */
export function toZaloPhone(phone: string): string {
  const local = normalizePhone(phone);
  return local.startsWith("0") ? `84${local.slice(1)}` : local;
}

export async function zaloRedirectUri(): Promise<string> {
  return `${(await appBaseUrl()) || "http://localhost:3000"}/api/zalo/callback`;
}

export function pkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export async function zaloPermissionUrl(appId: string, challenge: string, state: string): Promise<string> {
  const p = new URLSearchParams({
    app_id: appId,
    redirect_uri: await zaloRedirectUri(),
    code_challenge: challenge,
    state,
  });
  return `${OAUTH}/permission?${p.toString()}`;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: string | number;
  error?: number;
  message?: string;
  error_name?: string;
  error_description?: string;
};

async function tokenCall(oa: Pick<ZaloOa, "appId" | "secretKeyEnc">, body: Record<string, string>) {
  const res = await fetch(`${OAUTH}/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", secret_key: decrypt(oa.secretKeyEnc) },
    body: new URLSearchParams({ app_id: oa.appId, ...body }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!json.access_token || !json.refresh_token) {
    throw new Error(
      `Zalo OAuth lỗi: ${json.error_description ?? json.message ?? json.error_name ?? json.error ?? res.status}`,
    );
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(Date.now() + Number(json.expires_in ?? 3600) * 1000),
  };
}

async function storeTokens(oaId: string, t: { accessToken: string; refreshToken: string; expiresAt: Date }) {
  await db.zaloOa.update({
    where: { id: oaId },
    data: {
      accessTokenEnc: encrypt(t.accessToken),
      refreshTokenEnc: encrypt(t.refreshToken),
      tokenExpiresAt: t.expiresAt,
      lastError: null,
    },
  });
}

export async function exchangeZaloCode(oa: ZaloOa, code: string, verifier: string) {
  const t = await tokenCall(oa, { code, grant_type: "authorization_code", code_verifier: verifier });
  await storeTokens(oa.id, t);
}

function validAccessToken(oa: Pick<ZaloOa, "accessTokenEnc" | "tokenExpiresAt">): string | null {
  const token = decryptOptional(oa.accessTokenEnc);
  return token && oa.tokenExpiresAt && oa.tokenExpiresAt.getTime() > Date.now() + 120_000 ? token : null;
}

/** Đang làm mới token theo OA - gộp các lời gọi đồng thời trong tiến trình (refresh token Zalo chỉ dùng 1 lần). */
const refreshing = new Map<string, Promise<string>>();

async function doRefresh(oa: ZaloOa): Promise<string> {
  const refresh = decryptOptional(oa.refreshTokenEnc);
  if (!refresh) throw new Error("OA chưa có refresh token. Bấm Kết nối OA hoặc nhập refresh token.");
  try {
    const t = await tokenCall(oa, { refresh_token: refresh, grant_type: "refresh_token" });
    await storeTokens(oa.id, t);
    return t.accessToken;
  } catch (e) {
    // Tiến trình khác (worker khác) có thể vừa làm mới xong bằng chính refresh token này → dùng token mới của nó.
    const latest = await db.zaloOa.findUnique({ where: { id: oa.id } });
    const fresh = latest && latest.refreshTokenEnc !== oa.refreshTokenEnc ? validAccessToken(latest) : null;
    if (fresh) return fresh;
    const msg = redactText(e instanceof Error ? e.message : String(e)).slice(0, 300);
    await db.zaloOa.update({ where: { id: oa.id }, data: { lastError: msg } });
    throw e;
  }
}

export async function refreshZaloToken(oa: ZaloOa): Promise<string> {
  const inflight = refreshing.get(oa.id);
  if (inflight) return inflight;
  const p = (async () => {
    // Đọc lại từ DB: `oa` có thể là bản cũ (refresh token đã bị dùng ở lần làm mới trước).
    const latest = (await db.zaloOa.findUnique({ where: { id: oa.id } })) ?? oa;
    return doRefresh(latest);
  })().finally(() => refreshing.delete(oa.id));
  refreshing.set(oa.id, p);
  return p;
}

export async function getAccessToken(oa: ZaloOa): Promise<string> {
  const token = validAccessToken(oa);
  if (token) return token;
  // Bản `oa` truyền vào có thể cũ: xem DB đã có token còn hạn chưa trước khi làm mới.
  const latest = await db.zaloOa.findUnique({ where: { id: oa.id } });
  const fresh = latest ? validAccessToken(latest) : null;
  if (fresh) return fresh;
  return refreshZaloToken(latest ?? oa);
}

async function apiGet<T>(oa: ZaloOa, path: string): Promise<T> {
  const token = await getAccessToken(oa);
  const res = await fetch(`${API}${path}`, { headers: { access_token: token }, signal: AbortSignal.timeout(20_000) });
  const json = (await res.json().catch(() => ({}))) as { error?: number; message?: string; data?: T };
  if (json.error !== 0 && json.error !== undefined)
    throw new Error(`Zalo API lỗi ${json.error}: ${json.message ?? ""}`);
  if (!res.ok) throw new Error(`Zalo API lỗi HTTP ${res.status}`);
  return json.data as T;
}

/** Gửi ZNS. Trả về msg_id của Zalo. */
export async function sendZns(
  oa: ZaloOa,
  input: { phone: string; templateId: string; data: Record<string, string>; trackingId: string },
): Promise<string> {
  const token = await getAccessToken(oa);
  const res = await fetch(`${API}/message/template`, {
    method: "POST",
    headers: { "content-type": "application/json", access_token: token },
    body: JSON.stringify({
      phone: toZaloPhone(input.phone),
      template_id: input.templateId,
      template_data: input.data,
      tracking_id: input.trackingId,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: number; message?: string; data?: { msg_id?: string } };
  if (json.error !== 0) throw new Error(`ZNS lỗi ${json.error ?? res.status}: ${json.message ?? "không rõ"}`);
  return json.data?.msg_id ?? "";
}

type ZaloTemplateListItem = { templateId: number | string; templateName: string; status: string };
type ZaloTemplateInfo = {
  templateId: number | string;
  templateName: string;
  status: string;
  listParams?: ZnsParam[];
  previewUrl?: string;
  price?: string | number;
  templateTag?: string;
};

/** Đồng bộ danh sách template ZNS của OA vào DB. */
export async function syncZnsTemplates(oaId: string): Promise<{ synced: number }> {
  const oa = await db.zaloOa.findUniqueOrThrow({ where: { id: oaId } });
  const all: ZaloTemplateListItem[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = (await apiGet<ZaloTemplateListItem[]>(oa, `/template/all?offset=${offset}&limit=100`)) ?? [];
    all.push(...page);
    if (page.length < 100) break;
  }
  for (const item of all) {
    const id = String(item.templateId);
    let info: ZaloTemplateInfo | null = null;
    try {
      info = await apiGet<ZaloTemplateInfo>(oa, `/template/info/v2?template_id=${encodeURIComponent(id)}`);
    } catch {
      info = null;
    }
    const data = {
      name: info?.templateName ?? item.templateName,
      status: info?.status ?? item.status,
      tag: info?.templateTag ?? null,
      params: (info?.listParams ?? []) as object,
      previewUrl: info?.previewUrl ?? null,
      price: info?.price !== undefined ? Math.round(Number(info.price)) || null : null,
      syncedAt: new Date(),
    };
    await db.znsTemplate.upsert({
      where: { oaRefId_templateId: { oaRefId: oa.id, templateId: id } },
      create: { oaRefId: oa.id, templateId: id, ...data },
      update: data,
    });
  }
  return { synced: all.length };
}

/**
 * Xác thực chữ ký webhook Zalo: X-ZEvent-Signature = "mac=" + sha256(appId + rawBody + timestamp + oaSecretKey).
 */
export function verifyZaloSignature(input: {
  header: string | null;
  appId: string;
  rawBody: string;
  timestamp: string;
  secret: string;
}): boolean {
  if (!input.header) return false;
  const expected = createHash("sha256")
    .update(`${input.appId}${input.rawBody}${input.timestamp}${input.secret}`)
    .digest("hex");
  const got = Buffer.from(input.header.replace(/^mac=/, "").trim().toLowerCase());
  const want = Buffer.from(expected);
  return got.length === want.length && timingSafeEqual(got, want);
}
