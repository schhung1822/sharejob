import "server-only";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { decrypt, encrypt } from "@/lib/crypto";

/**
 * Cấu hình "Đăng nhập bằng Google" - quản lý trong Admin › Đăng nhập Google.
 * Lưu bảng Setting key "auth.google" (client secret mã hoá). Nếu chưa cấu hình trong Admin
 * thì dùng AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET trong .env (tương thích bản cũ).
 */
const KEY = "auth.google";
type Stored = { clientId?: string; clientSecretEnc?: string; enabled?: boolean; updatedAt?: string };

export type GoogleAuthConfig = { clientId: string; clientSecret: string; source: "admin" | "env" };

// Cache dùng chung qua globalThis: Next.js có thể nạp module này nhiều lần (route, action, RSC)
const g = globalThis as unknown as { __aicvGoogleCfg?: { at: number; value: GoogleAuthConfig | null } | null };
const TTL = 30_000;

export function invalidateGoogleConfigCache() {
  g.__aicvGoogleCfg = null;
}

async function readStored(): Promise<Stored | null> {
  if (!hasDatabase()) return null;
  const row = await db.setting.findUnique({ where: { key: KEY } });
  return (row?.value as Stored | null) ?? null;
}

export async function loadGoogleConfig(): Promise<GoogleAuthConfig | null> {
  const cache = g.__aicvGoogleCfg;
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  let value: GoogleAuthConfig | null = null;
  try {
    const s = await readStored();
    if (s?.enabled !== false && s?.clientId && s.clientSecretEnc) {
      value = { clientId: s.clientId, clientSecret: decrypt(s.clientSecretEnc), source: "admin" };
    }
  } catch {
    value = null;
  }
  if (!value && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
    value = { clientId: process.env.AUTH_GOOGLE_ID, clientSecret: process.env.AUTH_GOOGLE_SECRET, source: "env" };
  }
  g.__aicvGoogleCfg = { at: Date.now(), value };
  return value;
}

/** Thông tin hiển thị trong Admin - không bao giờ trả secret. */
export async function googleConfigSummary() {
  const s = await readStored();
  const active = await loadGoogleConfig();
  return {
    clientId: s?.clientId ?? "",
    hasSecret: Boolean(s?.clientSecretEnc),
    enabled: s?.enabled !== false,
    updatedAt: s?.updatedAt ?? null,
    activeSource: active?.source ?? null,
    envConfigured: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  };
}

export async function saveGoogleConfig(
  input: { clientId: string; clientSecret?: string | null; enabled: boolean },
  by?: string,
) {
  const prev = await readStored();
  const value: Stored = {
    clientId: input.clientId,
    clientSecretEnc: input.clientSecret ? encrypt(input.clientSecret) : prev?.clientSecretEnc,
    enabled: input.enabled,
    updatedAt: new Date().toISOString(),
  };
  await db.setting.upsert({
    where: { key: KEY },
    create: { key: KEY, value, updatedBy: by },
    update: { value, updatedBy: by },
  });
  invalidateGoogleConfigCache();
}
