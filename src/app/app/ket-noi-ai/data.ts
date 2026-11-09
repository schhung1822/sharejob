import "server-only";
import { db } from "@/lib/db";
import { formatDate, formatDateTime, formatRelative } from "@/lib/format";
import { getSetting } from "@/server/settings";
import { keyEligibility } from "@/server/mcp/keys";
import { mcpEndpointUrl } from "@/server/mcp/url";
import { startOfVnDay } from "@/server/messaging/window";
import { getProfile } from "@/server/profile/repo";
import { autoVerifySignInEmail, getVerificationStatus } from "@/server/verification/status";
import { keyState, type KeyView } from "./key-view";

/** Trạng thái tính lượt trong hạn mức ngày - khớp với Admin › MCP (QUOTA_STATUSES). */
const QUOTA_STATUSES = ["ok", "error"];

export async function loadConnectPage(userId: string) {
  // User cũ đăng nhập Google: coi email là đã xác minh trước khi đọc trạng thái.
  await autoVerifySignInEmail(userId);
  const now = new Date();
  const [mcp, verification, status, eligibility, keys, profile, endpoint] = await Promise.all([
    getSetting("mcp"),
    getSetting("verification"),
    getVerificationStatus(userId),
    keyEligibility(userId),
    db.mcpKey.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        name: true,
        prefix: true,
        status: true,
        statusReason: true,
        statusChangedAt: true,
        createdAt: true,
        expiresAt: true,
        lastUsedAt: true,
        lastClient: true,
        totalCalls: true,
        dailyLimit: true,
      },
    }),
    getProfile(userId),
    mcpEndpointUrl(),
  ]);

  // Hiện khoá còn hiệu lực/tạm khoá; nếu không có thì hiện khoá thu hồi gần nhất (để thấy lý do).
  const live = keys.filter((k) => k.status !== "REVOKED");
  const visible = live.length ? live : keys.slice(0, 1);

  const usage = visible.length
    ? await db.mcpUsageLog.groupBy({
        by: ["keyId"],
        where: {
          keyId: { in: visible.map((k) => k.id) },
          method: "tools/call",
          status: { in: QUOTA_STATUSES },
          createdAt: { gte: startOfVnDay(now) },
        },
        _count: { _all: true },
      })
    : [];
  const usedByKey = new Map(usage.map((u) => [u.keyId, u._count._all]));

  const keyViews: KeyView[] = visible.map((k) => ({
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    state: keyState(k, now),
    statusReason: k.statusReason,
    statusChangedLabel: k.statusChangedAt ? formatDateTime(k.statusChangedAt) : null,
    createdLabel: formatDate(k.createdAt),
    expiresLabel: k.expiresAt ? formatDate(k.expiresAt) : null,
    lastUsedLabel: k.lastUsedAt ? formatRelative(k.lastUsedAt, now) : null,
    lastClient: k.lastClient,
    totalCalls: k.totalCalls,
    usedToday: usedByKey.get(k.id) ?? 0,
    dailyLimit: k.dailyLimit ?? mcp.dailyLimit,
  }));

  return {
    enabled: mcp.enabled,
    endpoint,
    maxKeys: mcp.maxKeysPerUser,
    otpLength: verification.otpLength,
    requireEmail: eligibility.requireEmail,
    requirePhone: eligibility.requirePhone,
    eligible: eligibility.eligible,
    status,
    suggestedPhone: profile?.phone || null,
    keys: keyViews,
  };
}

export type ConnectPageData = Awaited<ReturnType<typeof loadConnectPage>>;
