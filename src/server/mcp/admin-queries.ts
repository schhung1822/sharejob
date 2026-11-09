import "server-only";
import { Prisma, type McpKeyStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { decryptOptional, emailHash, maskEmail, maskPhone, nameTokenQuery } from "@/lib/crypto";
import { formatNumber } from "@/lib/format";
import { startOfVnDay } from "@/server/messaging/window";
import { getSetting } from "@/server/settings";

/**
 * Truy vấn cho Admin › Khoá MCP / Nhật ký MCP / chi tiết ứng viên.
 * - Không N+1: số liệu theo key lấy bằng groupBy / 1 câu SQL cho cả trang.
 * - Email/SĐT giải mã chỉ để hiển thị, che theo quyền `candidates.viewPii`.
 * - Admin chỉ thấy `prefix` của key, không bao giờ thấy key đầy đủ.
 */

const DAY_MS = 86_400_000;
export const KEY_PAGE_SIZE = 25;
export const LOG_PAGE_SIZE = 50;

/** Trạng thái log được tính vào hạn mức ngày (request bị từ chối / quá hạn mức không tính). */
export const QUOTA_STATUSES = ["ok", "error"] as const;
export const LOG_STATUSES = ["ok", "error", "denied", "rate_limited"] as const;
export type LogStatus = (typeof LOG_STATUSES)[number];
export const LOG_STATUS_LABELS: Record<LogStatus, string> = {
  ok: "Thành công",
  error: "Lỗi",
  denied: "Bị từ chối",
  rate_limited: "Quá hạn mức",
};

/* ================= logic thuần (có unit test) ================= */

export const KEY_SORTS = ["moi-tao", "dung-gan-nhat", "nhieu-luot"] as const;
export type KeySort = (typeof KEY_SORTS)[number];
export function parseKeySort(v: string | undefined): KeySort {
  return (KEY_SORTS as readonly string[]).includes(v ?? "") ? (v as KeySort) : "moi-tao";
}

export const KEY_FILTER_STATUSES = ["ACTIVE", "SUSPENDED", "REVOKED", "EXPIRED"] as const;
export type KeyFilterStatus = (typeof KEY_FILTER_STATUSES)[number];
export function parseKeyStatus(v: string | undefined): KeyFilterStatus | undefined {
  return (KEY_FILTER_STATUSES as readonly string[]).includes(v ?? "") ? (v as KeyFilterStatus) : undefined;
}

/** Nghi lạm dụng: số IP khác nhau trong 24 giờ vượt ngưỡng `mcp.maxIpsPerDay`. */
export function isSuspicious(distinctIps: number, maxIpsPerDay: number): boolean {
  return distinctIps > maxIpsPerDay;
}

/** Hạn mức thực tế: hạn mức riêng của key, không có thì theo Cài đặt MCP. */
export function effectiveLimit(own: number | null | undefined, fallback: number): number {
  return own ?? fallback;
}

/** Key ACTIVE nhưng đã quá `expiresAt` (resolveKey đã chặn, chỉ hiển thị "Hết hạn"). */
export function isExpired(expiresAt: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() < now.getTime();
}

/** Ngày dạng YYYY-MM-DD theo giờ Việt Nam. */
export function vnDayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const emptyToNull = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);
const toNumberOrNull = (v: unknown) => {
  const x = emptyToNull(typeof v === "string" ? v.trim() : v);
  if (x === null) return null;
  return typeof x === "string" ? Number(x) : x;
};

export const keyLimitsSchema = z.object({
  id: z.string().min(1).max(40),
  dailyLimit: z.preprocess(
    toNumberOrNull,
    z
      .number({ error: "Cần nhập số nguyên." })
      .int("Cần nhập số nguyên.")
      .min(1, "Tối thiểu 1 lượt/ngày.")
      .max(1_000_000, "Tối đa 1.000.000 lượt/ngày.")
      .nullable(),
  ),
  perMinuteLimit: z.preprocess(
    toNumberOrNull,
    z
      .number({ error: "Cần nhập số nguyên." })
      .int("Cần nhập số nguyên.")
      .min(1, "Tối thiểu 1 lượt/phút.")
      .max(10_000, "Tối đa 10.000 lượt/phút.")
      .nullable(),
  ),
  expiresAt: z.preprocess(
    (v) => emptyToNull(typeof v === "string" ? v.trim() : v),
    z.string().regex(DATE_RE, "Ngày hết hạn chưa đúng định dạng.").nullable(),
  ),
});

/**
 * Chuẩn hoá input hạn mức riêng: "" → null (theo cài đặt), chuỗi số → số,
 * ngày hết hạn → 23:59:59 giờ VN của ngày đó; không cho chọn ngày đã qua.
 */
export function normalizeKeyLimits(input: unknown, now: Date = new Date()) {
  const r = keyLimitsSchema.safeParse(input);
  if (!r.success) return { ok: false as const, fieldErrors: zodIssuesToVi(r.error.issues) };
  const v = r.data;
  let expiresAt: Date | null = null;
  if (v.expiresAt) {
    if (v.expiresAt < vnDayKey(now))
      return { ok: false as const, fieldErrors: { expiresAt: "Ngày hết hạn phải từ hôm nay trở đi." } };
    expiresAt = new Date(`${v.expiresAt}T23:59:59.999+07:00`);
    if (Number.isNaN(expiresAt.getTime()))
      return { ok: false as const, fieldErrors: { expiresAt: "Ngày hết hạn chưa đúng định dạng." } };
  }
  return {
    ok: true as const,
    data: { id: v.id, dailyLimit: v.dailyLimit, perMinuteLimit: v.perMinuteLimit, expiresAt },
  };
}

type IssueLike = {
  code: string;
  path: PropertyKey[];
  message?: string;
  origin?: string;
  expected?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
  format?: string;
};

/** Thông báo lỗi tiếng Việt cho từng trường (dùng cho schema Cài đặt vốn có thông điệp tiếng Anh mặc định). */
export function zodIssueToVi(issue: IssueLike): string {
  const last = String(issue.path[issue.path.length - 1] ?? "");
  const num = (n: number | bigint | undefined) => formatNumber(Number(n ?? 0));
  switch (issue.code) {
    case "too_small":
      if (issue.origin === "string")
        return Number(issue.minimum) <= 1 ? "Không được để trống." : `Cần ít nhất ${num(issue.minimum)} ký tự.`;
      if (issue.origin === "array") return `Cần ít nhất ${num(issue.minimum)} mục.`;
      return `Tối thiểu ${num(issue.minimum)}.`;
    case "too_big":
      if (issue.origin === "string") return `Tối đa ${num(issue.maximum)} ký tự.`;
      if (issue.origin === "array") return `Tối đa ${num(issue.maximum)} mục.`;
      return `Tối đa ${num(issue.maximum)}.`;
    case "invalid_type":
      if (issue.expected === "number" || issue.expected === "int") return "Cần nhập số nguyên.";
      if (issue.expected === "boolean") return "Giá trị bật/tắt không hợp lệ.";
      if (issue.expected === "string") return "Cần nhập nội dung.";
      return "Giá trị chưa hợp lệ.";
    case "invalid_format":
      if (last === "name") return "Tên chỉ gồm chữ thường a-z, số, - và _ (2-40 ký tự).";
      if (last === "expiresAt") return "Ngày hết hạn chưa đúng định dạng.";
      return "Định dạng chưa đúng.";
    default:
      // Thông điệp tự đặt trong schema (đã là tiếng Việt) giữ nguyên
      return issue.message && /[à-ỹ]/i.test(issue.message) ? issue.message : "Giá trị chưa hợp lệ.";
  }
}

export function zodIssuesToVi(issues: readonly IssueLike[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".");
    if (!out[key]) {
      // Thông điệp tự đặt (tiếng Việt) được ưu tiên
      out[key] = issue.message && /[à-ỹ]/i.test(issue.message) ? issue.message : zodIssueToVi(issue);
    }
  }
  return out;
}

/** Hash IP chỉ hiển thị 6 ký tự đầu. */
export function shortHash(h: string | null | undefined): string {
  return h ? h.slice(0, 6) : "-";
}

/* ================= dùng chung ================= */

function displayName(u: { nameEnc: string | null; profile: { fullNameEnc: string | null } | null }) {
  return decryptOptional(u.profile?.fullNameEnc) ?? decryptOptional(u.nameEnc) ?? "(chưa có tên)";
}
function displayEmail(emailEnc: string, showPii: boolean) {
  const email = decryptOptional(emailEnc) ?? "";
  return email ? (showPii ? email : maskEmail(email)) : "";
}

async function distinctIpsByKey(keyIds: string[], since: Date): Promise<Map<string, number>> {
  if (!keyIds.length) return new Map();
  const rows = await db.$queryRaw<Array<{ keyId: string; n: number }>>`
    SELECT "keyId", COUNT(DISTINCT "ipHash")::int AS n
    FROM "McpUsageLog"
    WHERE "keyId" IN (${Prisma.join(keyIds)}) AND "createdAt" >= ${since} AND "ipHash" IS NOT NULL
    GROUP BY "keyId"`;
  return new Map(rows.map((r) => [r.keyId, Number(r.n)]));
}

async function suspiciousKeyIds(since: Date, maxIps: number): Promise<string[]> {
  const rows = await db.$queryRaw<Array<{ keyId: string }>>`
    SELECT "keyId" FROM "McpUsageLog"
    WHERE "createdAt" >= ${since} AND "ipHash" IS NOT NULL
    GROUP BY "keyId"
    HAVING COUNT(DISTINCT "ipHash") > ${maxIps}::int`;
  return rows.map((r) => r.keyId);
}

/** Tìm theo email (HMAC, không giải mã hàng loạt) / prefix key / mã / tên. */
async function keyWhereFromQuery(q: string): Promise<Prisma.McpKeyWhereInput> {
  const s = q.trim();
  if (s.includes("@")) return { user: { emailHash: emailHash(s) } };
  if (s.toLowerCase().startsWith("mcp_")) return { prefix: { startsWith: s.slice(0, 12) } };
  if (/^c[a-z0-9]{20,}$/.test(s)) return { OR: [{ id: s }, { userId: s }] };
  const tokens = nameTokenQuery(s);
  return tokens.length ? { user: { profile: { nameTokens: { hasEvery: tokens } } } } : {};
}

/* ================= danh sách key ================= */

export type KeyListParams = {
  q?: string;
  status?: KeyFilterStatus;
  abuse?: boolean;
  sort: KeySort;
  userId?: string;
  page: number;
};

export type KeyRow = {
  id: string;
  name: string;
  prefix: string;
  status: McpKeyStatus;
  expired: boolean;
  statusReason: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  lastClient: string | null;
  totalCalls: number;
  today: number;
  dailyLimit: number;
  ownLimit: boolean;
  ips24: number;
  suspicious: boolean;
  user: { id: string; name: string; email: string; locked: boolean };
};

export async function listKeys(p: KeyListParams, opts: { showPii: boolean }) {
  const cfg = await getSetting("mcp");
  const now = new Date();
  const since24 = new Date(now.getTime() - DAY_MS);
  const and: Prisma.McpKeyWhereInput[] = [];
  if (p.status === "EXPIRED") and.push({ status: "ACTIVE", expiresAt: { lt: now } });
  else if (p.status === "ACTIVE")
    and.push({ status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] });
  else if (p.status) and.push({ status: p.status });
  if (p.userId) and.push({ userId: p.userId });
  if (p.q) and.push(await keyWhereFromQuery(p.q));
  if (p.abuse) and.push({ id: { in: await suspiciousKeyIds(since24, cfg.maxIpsPerDay) } });
  const where: Prisma.McpKeyWhereInput = and.length ? { AND: and } : {};
  const orderBy: Prisma.McpKeyOrderByWithRelationInput[] =
    p.sort === "dung-gan-nhat"
      ? [{ lastUsedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }]
      : p.sort === "nhieu-luot"
        ? [{ totalCalls: "desc" }, { createdAt: "desc" }]
        : [{ createdAt: "desc" }];

  const [total, keys] = await Promise.all([
    db.mcpKey.count({ where }),
    db.mcpKey.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * KEY_PAGE_SIZE,
      take: KEY_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        prefix: true,
        status: true,
        expiresAt: true,
        statusReason: true,
        createdAt: true,
        lastUsedAt: true,
        lastClient: true,
        totalCalls: true,
        dailyLimit: true,
        user: {
          select: {
            id: true,
            emailEnc: true,
            nameEnc: true,
            status: true,
            profile: { select: { fullNameEnc: true } },
          },
        },
      },
    }),
  ]);
  const ids = keys.map((k) => k.id);
  const [todayCounts, ips] = await Promise.all([
    ids.length
      ? db.mcpUsageLog.groupBy({
          by: ["keyId"],
          where: {
            keyId: { in: ids },
            method: "tools/call",
            status: { in: [...QUOTA_STATUSES] },
            createdAt: { gte: startOfVnDay(now) },
          },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    distinctIpsByKey(ids, since24),
  ]);
  const todayMap = new Map(todayCounts.map((r) => [r.keyId, r._count._all]));

  const rows: KeyRow[] = keys.map((k) => {
    const ips24 = ips.get(k.id) ?? 0;
    return {
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      status: k.status,
      expired: k.status === "ACTIVE" && isExpired(k.expiresAt, now),
      statusReason: k.statusReason,
      createdAt: k.createdAt.toISOString(),
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      lastClient: k.lastClient,
      totalCalls: k.totalCalls,
      today: todayMap.get(k.id) ?? 0,
      dailyLimit: effectiveLimit(k.dailyLimit, cfg.dailyLimit),
      ownLimit: k.dailyLimit !== null,
      ips24,
      suspicious: isSuspicious(ips24, cfg.maxIpsPerDay),
      user: {
        id: k.user.id,
        name: displayName(k.user),
        email: displayEmail(k.user.emailEnc, opts.showPii),
        locked: k.user.status !== "ACTIVE",
      },
    };
  });
  return { total, rows, maxIpsPerDay: cfg.maxIpsPerDay };
}

/* ================= KPI ================= */

export async function mcpKpis() {
  const cfg = await getSetting("mcp");
  const now = new Date();
  const today = startOfVnDay(now);
  const d7 = new Date(today.getTime() - 6 * DAY_MS);
  const since24 = new Date(now.getTime() - DAY_MS);
  const [active, suspended, verifiedUsers, usersWithKey, callsToday, byStatus7, topTools, topClients, suspicious] =
    await Promise.all([
      db.mcpKey.count({ where: { status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] } }),
      db.mcpKey.count({ where: { status: "SUSPENDED" } }),
      db.user.count({ where: { status: "ACTIVE", emailVerifiedAt: { not: null }, phoneVerifiedAt: { not: null } } }),
      db.user.count({ where: { status: "ACTIVE", mcpKeys: { some: { status: "ACTIVE" } } } }),
      db.mcpUsageLog.count({ where: { method: "tools/call", createdAt: { gte: today } } }),
      db.mcpUsageLog.groupBy({
        by: ["status"],
        where: {
          createdAt: { gte: d7 },
          OR: [{ method: "tools/call" }, { status: { in: ["denied", "rate_limited"] } }],
        },
        _count: { _all: true },
      }),
      db.mcpUsageLog.groupBy({
        by: ["tool"],
        where: { method: "tools/call", createdAt: { gte: d7 }, tool: { not: null } },
        _count: { tool: true },
        orderBy: { _count: { tool: "desc" } },
        take: 5,
      }),
      db.mcpUsageLog.groupBy({
        by: ["client"],
        where: { createdAt: { gte: d7 }, client: { not: null } },
        _count: { client: true },
        orderBy: { _count: { client: "desc" } },
        take: 5,
      }),
      suspiciousKeyIds(since24, cfg.maxIpsPerDay),
    ]);
  const st = Object.fromEntries(byStatus7.map((r) => [r.status, r._count._all])) as Record<string, number>;
  const ok7 = st.ok ?? 0;
  const err7 = st.error ?? 0;
  return {
    enabled: cfg.enabled,
    active,
    suspended,
    verifiedUsers,
    usersWithKey,
    callsToday,
    calls7: ok7 + err7,
    errorRate7: ok7 + err7 ? err7 / (ok7 + err7) : null,
    denied7: st.denied ?? 0,
    rateLimited7: st.rate_limited ?? 0,
    suspicious: suspicious.length,
    topTools: topTools.map((t) => ({ name: t.tool ?? "-", count: t._count.tool })),
    topClients: topClients.map((c) => ({ name: c.client ?? "-", count: c._count.client })),
  };
}

/** Mẫu tin dùng cho OTP: email_otp (email) và phone_otp (ZNS) - để cảnh báo khi chưa cấu hình. */
export async function otpTemplateStatus() {
  const rows = await db.messageTemplate.findMany({
    where: { key: { in: ["email_otp", "phone_otp"] } },
    select: { id: true, key: true, enabled: true, channel: true, znsTemplateRefId: true },
  });
  const email = rows.find((r) => r.key === "email_otp") ?? null;
  const phone = rows.find((r) => r.key === "phone_otp") ?? null;
  return {
    email: { id: email?.id ?? null, exists: Boolean(email), ready: Boolean(email?.enabled) },
    phone: {
      id: phone?.id ?? null,
      exists: Boolean(phone),
      hasZaloTemplate: Boolean(phone?.znsTemplateRefId),
      ready: Boolean(phone?.enabled && phone.znsTemplateRefId),
    },
  };
}

/* ================= nhật ký ================= */

export type LogParams = {
  q?: string;
  key?: string;
  user?: string;
  tool?: string;
  status?: string;
  client?: string;
  method?: string;
  from?: string;
  to?: string;
  page: number;
};

type LogScope = {
  keyIds?: string[];
  userId?: string;
  tool?: string;
  status?: LogStatus;
  client?: string;
  method?: string;
  from?: Date;
  to?: Date;
  empty?: boolean;
};

async function resolveLogScope(p: LogParams): Promise<LogScope> {
  const s: LogScope = {};
  if (p.key) s.keyIds = [p.key];
  if (p.user) s.userId = p.user;
  if (p.tool) s.tool = p.tool;
  if ((LOG_STATUSES as readonly string[]).includes(p.status ?? "")) s.status = p.status as LogStatus;
  if (p.client) s.client = p.client;
  if (p.method) s.method = p.method;
  if (p.from && DATE_RE.test(p.from)) s.from = new Date(`${p.from}T00:00:00+07:00`);
  if (p.to && DATE_RE.test(p.to)) s.to = new Date(`${p.to}T23:59:59.999+07:00`);
  const q = p.q?.trim();
  if (q) {
    if (q.includes("@")) {
      const u = await db.user.findUnique({ where: { emailHash: emailHash(q) }, select: { id: true } });
      if (!u || (s.userId && s.userId !== u.id)) s.empty = true;
      else s.userId = u.id;
    } else if (q.toLowerCase().startsWith("mcp_")) {
      const keys = await db.mcpKey.findMany({
        where: { prefix: { startsWith: q.slice(0, 12) } },
        select: { id: true },
        take: 50,
      });
      const ids = keys.map((k) => k.id).filter((id) => !s.keyIds || s.keyIds.includes(id));
      if (!ids.length) s.empty = true;
      else s.keyIds = ids;
    } else if (/^c[a-z0-9]{20,}$/.test(q)) {
      const key = await db.mcpKey.findUnique({ where: { id: q }, select: { id: true } });
      if (key) s.keyIds = [key.id];
      else s.userId = q;
    } else {
      s.empty = true;
    }
  }
  return s;
}

function scopeWhere(s: LogScope, opts: { ignoreDates?: boolean } = {}): Prisma.McpUsageLogWhereInput {
  if (s.empty) return { id: "__none__" };
  const createdAt: Prisma.DateTimeFilter = {};
  if (!opts.ignoreDates && s.from) createdAt.gte = s.from;
  if (!opts.ignoreDates && s.to) createdAt.lte = s.to;
  return {
    ...(s.keyIds ? { keyId: { in: s.keyIds } } : {}),
    ...(s.userId ? { userId: s.userId } : {}),
    ...(s.tool ? { tool: s.tool } : {}),
    ...(s.status ? { status: s.status } : {}),
    ...(s.client ? { client: s.client } : {}),
    ...(s.method ? { method: s.method } : {}),
    ...(Object.keys(createdAt).length ? { createdAt } : {}),
  };
}

function scopeSql(s: LogScope): Prisma.Sql {
  if (s.empty) return Prisma.sql`FALSE`;
  const c: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (s.keyIds) c.push(Prisma.sql`"keyId" IN (${Prisma.join(s.keyIds)})`);
  if (s.userId) c.push(Prisma.sql`"userId" = ${s.userId}`);
  if (s.tool) c.push(Prisma.sql`"tool" = ${s.tool}`);
  if (s.status) c.push(Prisma.sql`"status" = ${s.status}`);
  if (s.client) c.push(Prisma.sql`"client" = ${s.client}`);
  if (s.method) c.push(Prisma.sql`"method" = ${s.method}`);
  return Prisma.join(c, " AND ");
}

export type DailyPoint = { date: string; values: number[] };

/** Lượt gọi + lượt lỗi/bị chặn theo ngày (giờ VN), đủ `days` ngày gần nhất. */
async function dailySeries(cond: Prisma.Sql, days: number): Promise<DailyPoint[]> {
  const now = new Date();
  const since = new Date(startOfVnDay(now).getTime() - (days - 1) * DAY_MS);
  const rows = await db.$queryRaw<Array<{ d: string; total: number; bad: number }>>`
    SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS d,
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE "status" <> 'ok')::int AS bad
    FROM "McpUsageLog"
    WHERE "createdAt" >= ${since} AND ${cond}
    GROUP BY d`;
  const map = new Map(rows.map((r) => [r.d, r]));
  return Array.from({ length: days }, (_, i) => {
    const day = vnDayKey(new Date(since.getTime() + i * DAY_MS + 12 * 3_600_000));
    const r = map.get(day);
    return { date: `${day}T00:00:00+07:00`, values: [Number(r?.total ?? 0), Number(r?.bad ?? 0)] };
  });
}

export type LogRow = {
  id: string;
  createdAt: string;
  method: string;
  tool: string | null;
  client: string | null;
  ip: string;
  status: string;
  errorCode: string | null;
  latencyMs: number;
  key: { id: string; prefix: string };
  user: { id: string; email: string };
};

function toLogRow(
  l: {
    id: string;
    createdAt: Date;
    method: string;
    tool: string | null;
    client: string | null;
    ipHash: string | null;
    status: string;
    errorCode: string | null;
    latencyMs: number;
    keyId: string;
    userId: string;
    key: { prefix: string; user: { emailEnc: string } };
  },
  showPii: boolean,
): LogRow {
  return {
    id: l.id,
    createdAt: l.createdAt.toISOString(),
    method: l.method,
    tool: l.tool,
    client: l.client,
    ip: shortHash(l.ipHash),
    status: l.status,
    errorCode: l.errorCode,
    latencyMs: l.latencyMs,
    key: { id: l.keyId, prefix: l.key.prefix },
    user: { id: l.userId, email: displayEmail(l.key.user.emailEnc, showPii) },
  };
}

const LOG_SELECT = {
  id: true,
  createdAt: true,
  method: true,
  tool: true,
  client: true,
  ipHash: true,
  status: true,
  errorCode: true,
  latencyMs: true,
  keyId: true,
  userId: true,
  key: { select: { prefix: true, user: { select: { emailEnc: true } } } },
} satisfies Prisma.McpUsageLogSelect;

export async function listLogs(p: LogParams, opts: { showPii: boolean }) {
  const scope = await resolveLogScope(p);
  const where = scopeWhere(scope);
  const since30 = new Date(Date.now() - 30 * DAY_MS);
  const [total, logs, series, clients, methods] = await Promise.all([
    db.mcpUsageLog.count({ where }),
    db.mcpUsageLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (p.page - 1) * LOG_PAGE_SIZE,
      take: LOG_PAGE_SIZE,
      select: LOG_SELECT,
    }),
    dailySeries(scopeSql(scope), 30),
    db.mcpUsageLog.groupBy({
      by: ["client"],
      where: { createdAt: { gte: since30 }, client: { not: null } },
      _count: { client: true },
      orderBy: { _count: { client: "desc" } },
      take: 30,
    }),
    db.mcpUsageLog.groupBy({
      by: ["method"],
      where: { createdAt: { gte: since30 } },
      _count: { method: true },
      orderBy: { _count: { method: "desc" } },
      take: 20,
    }),
  ]);
  return {
    total,
    rows: logs.map((l) => toLogRow(l, opts.showPii)),
    series,
    clients: clients.map((c) => c.client).filter((c): c is string => Boolean(c)),
    methods: methods.map((m) => m.method),
  };
}

/* ================= chi tiết key ================= */

export const KEY_AUDIT_LABELS: Record<string, string> = {
  "mcp.key.create": "Tạo khoá",
  "mcp.key.regenerate": "Tạo lại khoá",
  "mcp.key.suspend": "Tạm khoá",
  "mcp.key.unsuspend": "Mở khoá",
  "mcp.key.revoke": "Thu hồi",
  "mcp.key.limits": "Đổi hạn mức",
  "mcp.key.auto_suspend": "Tự tạm khoá (nghi lạm dụng)",
};

export async function keyDetail(id: string, opts: { showPii: boolean }) {
  const key = await db.mcpKey.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      prefix: true,
      status: true,
      dailyLimit: true,
      perMinuteLimit: true,
      expiresAt: true,
      lastUsedAt: true,
      lastClient: true,
      totalCalls: true,
      statusReason: true,
      statusChangedBy: true,
      statusChangedAt: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          emailEnc: true,
          nameEnc: true,
          status: true,
          emailVerifiedAt: true,
          phoneVerifiedAt: true,
          profile: { select: { fullNameEnc: true } },
        },
      },
    },
  });
  if (!key) return null;
  const cfg = await getSetting("mcp");
  const now = new Date();
  const today = startOfVnDay(now);
  const since24 = new Date(now.getTime() - DAY_MS);
  const since7 = new Date(now.getTime() - 7 * DAY_MS);
  const since30 = new Date(today.getTime() - 29 * DAY_MS);

  const [history, series, tools, ips24, ips7, topIps, recent, todayCount] = await Promise.all([
    db.auditLog.findMany({
      where: { targetType: "mcp_key", targetId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, action: true, actorId: true, actorLabel: true, meta: true, createdAt: true },
    }),
    dailySeries(Prisma.sql`"keyId" = ${id}`, 30),
    db.mcpUsageLog.groupBy({
      by: ["tool"],
      where: { keyId: id, method: "tools/call", createdAt: { gte: since30 }, tool: { not: null } },
      _count: { tool: true },
      orderBy: { _count: { tool: "desc" } },
    }),
    distinctIpsByKey([id], since24).then((m) => m.get(id) ?? 0),
    distinctIpsByKey([id], since7).then((m) => m.get(id) ?? 0),
    db.mcpUsageLog.groupBy({
      by: ["ipHash"],
      where: { keyId: id, createdAt: { gte: since7 }, ipHash: { not: null } },
      _count: { ipHash: true },
      _max: { createdAt: true },
      orderBy: { _count: { ipHash: "desc" } },
      take: 10,
    }),
    db.mcpUsageLog.findMany({ where: { keyId: id }, orderBy: { createdAt: "desc" }, take: 20, select: LOG_SELECT }),
    db.mcpUsageLog.count({
      where: { keyId: id, method: "tools/call", status: { in: [...QUOTA_STATUSES] }, createdAt: { gte: today } },
    }),
  ]);

  // Tên quản trị viên trong lịch sử (không phải PII ứng viên)
  const actorIds = Array.from(
    new Set(
      [...history.map((h) => h.actorId), key.statusChangedBy].filter(
        (x): x is string => Boolean(x) && x !== "self" && x !== "system",
      ),
    ),
  );
  const actors = actorIds.length
    ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, nameEnc: true } })
    : [];
  const actorName = (actorId: string | null | undefined, label?: string | null) => {
    if (!actorId) return label === "system" || !label ? "Hệ thống" : label;
    if (actorId === "self" || actorId === key.user.id) return "Chủ tài khoản";
    if (actorId === "system") return "Hệ thống";
    const a = actors.find((x) => x.id === actorId);
    return a ? (decryptOptional(a.nameEnc) ?? "Quản trị viên") : "Quản trị viên";
  };

  return {
    key: {
      id: key.id,
      name: key.name,
      prefix: key.prefix,
      status: key.status,
      expired: key.status === "ACTIVE" && isExpired(key.expiresAt, now),
      expiresAt: key.expiresAt?.toISOString() ?? null,
      lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
      lastClient: key.lastClient,
      totalCalls: key.totalCalls,
      createdAt: key.createdAt.toISOString(),
      statusReason: key.statusReason,
      statusChangedAt: key.statusChangedAt?.toISOString() ?? null,
      statusChangedBy: key.statusChangedBy ? actorName(key.statusChangedBy) : null,
      dailyLimit: key.dailyLimit,
      perMinuteLimit: key.perMinuteLimit,
      today: todayCount,
    },
    defaults: { dailyLimit: cfg.dailyLimit, perMinuteLimit: cfg.perMinuteLimit, maxIpsPerDay: cfg.maxIpsPerDay },
    owner: {
      id: key.user.id,
      name: displayName(key.user),
      email: displayEmail(key.user.emailEnc, opts.showPii),
      locked: key.user.status !== "ACTIVE",
      emailVerified: Boolean(key.user.emailVerifiedAt),
      phoneVerified: Boolean(key.user.phoneVerifiedAt),
    },
    history: history.map((h) => {
      const meta = (h.meta ?? {}) as Record<string, unknown>;
      return {
        id: h.id,
        action: h.action,
        label: KEY_AUDIT_LABELS[h.action] ?? h.action,
        actor: actorName(h.actorId, h.actorLabel),
        reason: typeof meta.reason === "string" ? meta.reason : null,
        createdAt: h.createdAt.toISOString(),
      };
    }),
    series,
    tools: tools.map((t) => ({ name: t.tool ?? "-", count: t._count.tool })),
    ips: {
      last24: ips24,
      last7: ips7,
      suspicious: isSuspicious(ips24, cfg.maxIpsPerDay),
      top: topIps.map((r) => ({
        hash: shortHash(r.ipHash),
        count: r._count.ipHash,
        lastSeen: r._max.createdAt?.toISOString() ?? null,
      })),
    },
    recent: recent.map((l) => toLogRow(l, opts.showPii)),
  };
}

/* ================= chi tiết ứng viên ================= */

export async function userMcpSummary(userId: string, opts: { showPii: boolean }) {
  const [user, keys] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { emailVerifiedAt: true, phoneVerifiedAt: true, verifiedPhoneEnc: true },
    }),
    db.mcpKey.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, name: true, prefix: true, status: true, expiresAt: true, lastUsedAt: true, lastClient: true },
    }),
  ]);
  const phone = decryptOptional(user?.verifiedPhoneEnc);
  const now = new Date();
  return {
    emailVerifiedAt: user?.emailVerifiedAt?.toISOString() ?? null,
    phoneVerifiedAt: user?.phoneVerifiedAt?.toISOString() ?? null,
    verifiedPhone: phone ? (opts.showPii ? phone : maskPhone(phone)) : null,
    keys: keys.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      status: k.status,
      expired: k.status === "ACTIVE" && isExpired(k.expiresAt, now),
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      lastClient: k.lastClient,
    })),
  };
}
