import "server-only";
import { computeScore, dueDate, nextHeldRank, tierFor } from "@/lib/collaborator";
import { db } from "@/lib/db";
import { getSetting } from "@/server/settings";
import { rankCounts } from "./data";

/**
 * Bảo trì hằng ngày: ghi hạng đang giữ của từng cộng tác viên. Lên hạng ghi ngay; xuống hạng chờ đủ `graceDays` ngày và
 * không còn người mình giới thiệu đang trong bảo hành. Trả số người có thay đổi.
 */
export async function updateHeldRanks(now = new Date()): Promise<number> {
  const cfg = await getSetting("collaborator");
  const members = await db.collaborator.findMany({
    where: { status: "ACTIVE", user: { status: "ACTIVE" } },
    select: { userId: true, heldTier: true, belowSince: true },
  });
  let changed = 0;
  for (const m of members) {
    const [counts, working] = await Promise.all([
      rankCounts(m.userId, cfg.windowDays, now),
      db.placement.findMany({
        where: { collaboratorId: m.userId, leftAt: null },
        orderBy: { startDate: "desc" },
        take: 200,
        select: { startDate: true, milestones: { select: { day: true } } },
      }),
    ]);
    const next = nextHeldRank(tierFor(computeScore(counts, cfg).total, counts, cfg), m, {
      graceDays: cfg.graceDays,
      guaranteeOpen: working.some((p) => dueDate(p.startDate, Math.max(0, ...p.milestones.map((x) => x.day))) > now),
      now,
    });
    if (next.heldTier === m.heldTier && next.belowSince?.getTime() === m.belowSince?.getTime()) continue;
    await db.collaborator.update({ where: { userId: m.userId }, data: next });
    changed++;
  }
  return changed;
}
