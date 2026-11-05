import "server-only";
import type { Audience } from "@prisma/client";
import { db } from "@/lib/db";

export async function activeAnnouncements(audience: Exclude<Audience, "ALL">) {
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
    take: 5,
  });
  return rows.map((r) => ({ id: r.id, message: r.message, level: r.level }));
}
