import "server-only";
import type { Audience } from "@prisma/client";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";

export async function activeAnnouncements(audience: Audience, take = 5) {
  if (!hasDatabase()) return [];
  const now = new Date();
  const rows = await db.announcement.findMany({
    where: {
      isActive: true,
      audience: { in: [audience, "ALL"] },
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    level: r.level,
    date: (r.startsAt ?? r.createdAt).toISOString(),
  }));
}
