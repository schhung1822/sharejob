import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";
import { describeChannel } from "@/server/messaging/channels";
import { gmailRedirectUri } from "@/server/messaging/drivers/gmail";
import { zaloRedirectUri } from "@/server/messaging/zns";
import { ChannelsClient, type EmailRow, type ZaloRow } from "./channels-client";

export const metadata = { title: "Kênh gửi" };
export const dynamic = "force-dynamic";

const NOTICE: Record<string, { ok: boolean; text: string }> = {
  "ok:gmail": { ok: true, text: "Đã kết nối tài khoản Google cho kênh Gmail." },
  "ok:zalo": { ok: true, text: "Đã kết nối Zalo OA." },
  "loi:state": { ok: false, text: "Phiên kết nối không hợp lệ hoặc đã hết hạn. Bạn thử lại nhé." },
  "loi:huy": { ok: false, text: "Bạn đã huỷ cấp quyền." },
  "loi:kenh": { ok: false, text: "Không tìm thấy kênh Gmail cần kết nối." },
  "loi:oa": { ok: false, text: "Không tìm thấy Zalo OA cần kết nối." },
  "loi:token": { ok: false, text: "Không đổi được mã uỷ quyền lấy token. Kiểm tra Client ID/Secret và Redirect URI." },
};

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<{ ok?: string; loi?: string }> }) {
  await requireAdmin("messaging.config");
  const sp = await searchParams;
  const notice = sp.ok ? NOTICE[`ok:${sp.ok}`] : sp.loi ? NOTICE[`loi:${sp.loi}`] : undefined;
  const [channels, oas] = await Promise.all([
    db.emailChannel.findMany({ orderBy: [{ priority: "asc" }, { createdAt: "asc" }] }),
    db.zaloOa.findMany({ orderBy: { createdAt: "asc" }, include: { templates: { orderBy: { name: "asc" } } } }),
  ]);
  const emailRows: EmailRow[] = channels.map((c) => {
    const d = describeChannel(c);
    const cfg = (() => {
      try {
        return (decryptJson<Record<string, unknown>>(c.configEnc) ?? {}) as Record<string, unknown>;
      } catch {
        return {};
      }
    })();
    return {
      id: c.id,
      name: c.name,
      driver: c.driver,
      fromName: c.fromName,
      fromEmail: c.fromEmail,
      isDefault: c.isDefault,
      enabled: c.enabled,
      lastTestAt: c.lastTestAt?.toISOString() ?? null,
      lastError: c.lastError,
      summary: d.summary,
      connected: d.connected,
      hasSecret: d.hasSecret,
      // chỉ các trường không bí mật để điền sẵn form sửa
      smtp:
        c.driver === "SMTP"
          ? {
              host: String(cfg.host ?? ""),
              port: Number(cfg.port ?? 587),
              secure: Boolean(cfg.secure),
              user: String(cfg.user ?? ""),
            }
          : null,
      gmail: c.driver === "GMAIL_OAUTH" ? { clientId: String(cfg.clientId ?? "") } : null,
    };
  });
  const zaloRows: ZaloRow[] = oas.map((o) => ({
    id: o.id,
    name: o.name,
    appId: o.appId,
    oaId: o.oaId,
    enabled: o.enabled,
    hasToken: Boolean(o.refreshTokenEnc),
    tokenExpiresAt: o.tokenExpiresAt?.toISOString() ?? null,
    lastError: o.lastError,
    templates: o.templates.map((t) => ({
      id: t.id,
      templateId: t.templateId,
      name: t.name,
      status: t.status,
      tag: t.tag,
      params: Array.isArray(t.params) ? t.params.length : 0,
      syncedAt: t.syncedAt.toISOString(),
    })),
  }));
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return (
    <ChannelsClient
      emails={emailRows}
      zalos={zaloRows}
      notice={notice ?? null}
      urls={{
        gmailRedirect: gmailRedirectUri(),
        zaloRedirect: zaloRedirectUri(),
        zaloWebhook: `${base}/api/zalo/webhook`,
      }}
    />
  );
}
