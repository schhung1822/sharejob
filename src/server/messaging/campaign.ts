import "server-only";
import type { Channel, MessagePurpose } from "@prisma/client";
import { db } from "@/lib/db";
import {
  buildCandidateWhere,
  candidateFilterSchema,
  hasInterestFilter,
  interestPurposeError,
  type CandidateFilter,
} from "@/server/candidates/filter";
import { enqueue } from "@/server/queue";
import { getSetting } from "@/server/settings";
import { selectRecipients, SKIP_REASON_LABELS, type AudienceResult, type AudienceUser } from "./audience";
import { OPT_IN_TEMPLATE_KEYS } from "./opt-in";
import { nextSendTime, startOfVnDay, startOfVnWeekWindow, throttleDelay } from "./window";

/** Trạng thái MessageLog tính vào giới hạn tần suất (đã/đang/sắp gửi). */
const COUNTED_STATUSES = ["queued", "sending", "sent", "delivered"] as const;

/** Tính tập người nhận (dùng cho xem trước và khi phát chiến dịch). */
export async function computeAudience(
  channel: Channel,
  purpose: MessagePurpose,
  filter: CandidateFilter,
): Promise<AudienceResult> {
  const parsed = candidateFilterSchema.parse(filter);
  const where = await buildCandidateWhere(parsed);
  const rows = await db.user.findMany({
    where: { AND: [where, { status: "ACTIVE" }] },
    select: {
      id: true,
      marketingEmail: true,
      marketingZns: true,
      interestMarketing: true,
      emailHash: true,
      profile: { select: { workEmailHash: true, phoneHash: true } },
    },
  });
  const users: AudienceUser[] = rows.map((r) => ({
    id: r.id,
    marketingEmail: r.marketingEmail,
    marketingZns: r.marketingZns,
    interestMarketing: r.interestMarketing,
    emailHash: r.profile?.workEmailHash ?? r.emailHash,
    phoneHash: r.profile?.phoneHash ?? null,
  }));
  const hashes = users
    .map((u) => (channel === "EMAIL" ? u.emailHash : u.phoneHash))
    .filter((h): h is string => Boolean(h));
  const settings = await getSetting("messaging");
  const now = new Date();
  const marketingSince = (since: Date) =>
    db.messageLog.groupBy({
      by: ["userId"],
      where: {
        purpose: "MARKETING",
        status: { in: [...COUNTED_STATUSES] },
        createdAt: { gte: since },
        // Email tự chọn (báo việc mới) không tính vào hạn mức tin giới thiệu của chiến dịch
        OR: [{ templateKey: null }, { templateKey: { notIn: [...OPT_IN_TEMPLATE_KEYS] } }],
      },
      _count: { _all: true },
    });
  const [supp, day, week] = await Promise.all([
    hashes.length
      ? db.suppression.findMany({ where: { channel, valueHash: { in: hashes } }, select: { valueHash: true } })
      : Promise.resolve([]),
    purpose === "MARKETING" ? marketingSince(startOfVnDay(now)) : Promise.resolve([]),
    purpose === "MARKETING" ? marketingSince(startOfVnWeekWindow(now)) : Promise.resolve([]),
  ]);
  const toMap = (rows: Array<{ userId: string | null; _count: { _all: number } }>) =>
    new Map(rows.filter((r) => r.userId).map((r) => [r.userId as string, r._count._all]));
  return selectRecipients(users, {
    channel,
    purpose,
    suppressed: new Set(supp.map((s) => s.valueHash)),
    dayCounts: toMap(day),
    weekCounts: toMap(week),
    maxPerDay: settings.maxMarketingPerDay,
    maxPerWeek: settings.maxMarketingPerWeek,
    // Lọc theo nhu cầu tìm việc: chỉ người đã tự bật "Gợi ý theo nhu cầu tìm việc" (cả xem trước lẫn lúc gửi)
    requireInterestConsent: hasInterestFilter(parsed),
  });
}

/** Job "campaign.dispatch": chụp danh sách người nhận, tạo MessageLog, xếp hàng theo tốc độ cho phép. */
export async function dispatchCampaignJob(campaignId: string): Promise<void> {
  const c = await db.campaign.findUnique({ where: { id: campaignId }, include: { template: true } });
  if (!c || c.status !== "SCHEDULED") return;
  const now = new Date();
  if (c.scheduledAt && c.scheduledAt.getTime() > now.getTime() + 30_000) {
    await enqueue("campaign.dispatch", { campaignId }, { delay: c.scheduledAt.getTime() - now.getTime() });
    return;
  }
  const settings = await getSetting("messaging");
  if (c.purpose === "MARKETING") {
    const at = nextSendTime(now, settings.windowStart, settings.windowEnd);
    if (at.getTime() > now.getTime()) {
      await db.campaign.update({ where: { id: c.id }, data: { scheduledAt: at } });
      await enqueue("campaign.dispatch", { campaignId }, { delay: at.getTime() - now.getTime() });
      return;
    }
  }
  // Chốt phòng thủ: tin giao dịch không được lọc theo nhu cầu tìm việc (chiến dịch cũ / dữ liệu sửa tay)
  const parsedFilter = candidateFilterSchema.safeParse(c.filter ?? {});
  if (!parsedFilter.success || interestPurposeError(c.purpose, parsedFilter.data)) {
    await db.campaign.update({ where: { id: c.id }, data: { status: "FAILED", finishedAt: new Date() } });
    return;
  }
  if (!c.template.enabled || c.template.channel !== c.channel) {
    await db.campaign.update({ where: { id: c.id }, data: { status: "FAILED", finishedAt: new Date() } });
    return;
  }
  // Khoá: chỉ một tiến trình được chuyển SCHEDULED → SENDING
  const locked = await db.campaign.updateMany({
    where: { id: c.id, status: "SCHEDULED" },
    data: { status: "SENDING", startedAt: new Date() },
  });
  if (locked.count === 0) return;

  try {
    const filter = candidateFilterSchema.parse(c.filter ?? {});
    const audience = await computeAudience(c.channel, c.purpose, filter);
    const total = audience.final.length + audience.skipped.length;
    if (audience.skipped.length) {
      await db.messageLog.createMany({
        data: audience.skipped.map((s) => ({
          campaignId: c.id,
          userId: s.userId,
          channel: c.channel,
          purpose: c.purpose,
          toHash: s.toHash,
          status: "skipped",
          error: SKIP_REASON_LABELS[s.reason],
        })),
      });
    }
    await db.campaign.update({
      where: { id: c.id },
      data: { total, skipped: audience.skipped.length, sent: 0, failed: 0 },
    });
    if (audience.final.length === 0) {
      await db.campaign.update({ where: { id: c.id }, data: { status: "DONE", finishedAt: new Date() } });
      return;
    }
    let index = 0;
    for (const r of audience.final) {
      const log = await db.messageLog.create({
        data: {
          campaignId: c.id,
          userId: r.userId,
          channel: c.channel,
          purpose: c.purpose,
          toHash: r.toHash,
          status: "queued",
        },
      });
      await enqueue("message.send", { logId: log.id }, { delay: throttleDelay(index++, settings.ratePerMinute) });
    }
  } catch (e) {
    console.error("[campaign] lỗi phát chiến dịch:", e instanceof Error ? e.message : e);
    await db.campaign.update({ where: { id: c.id }, data: { status: "FAILED", finishedAt: new Date() } });
  }
}
