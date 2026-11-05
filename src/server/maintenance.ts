import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { scheduleErase } from "@/server/privacy/erase";
import { OPEN_DSR } from "@/server/privacy/dsr";
import { addDays } from "@/lib/format";

const SLA_PREFIX = "[SLA] ";
const INACTIVE_PREFIX = "[Lưu trữ] ";

function monthsAgo(n: number) {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - n);
  return d;
}

/**
 * Bảo trì hằng ngày (02:15 giờ VN):
 * 1. Xoá IP/user agent khỏi nhật ký quá hạn lưu trữ.
 * 2. Xoá nhật ký gửi tin quá hạn.
 * 3. Xoá bằng chứng đồng ý của tài khoản đã xoá sau thời hạn lưu (consentYears).
 * 4. Tài khoản không hoạt động quá retention.inactiveMonths: báo admin trước 30 ngày, quá hạn thì xoá.
 * 5. Nhắc yêu cầu dữ liệu sắp đến hạn / quá hạn trên ticker admin.
 */
export async function dailyMaintenance(): Promise<void> {
  const r = await getSetting("retention");
  const now = new Date();

  const securityCut = monthsAgo(r.securityLogMonths);
  const auditScrub = await db.auditLog.updateMany({
    where: { createdAt: { lt: securityCut }, ip: { not: null } },
    data: { ip: null },
  });

  const msgCut = monthsAgo(r.messageLogMonths);
  const msgDel = await db.messageLog.deleteMany({ where: { createdAt: { lt: msgCut } } });

  const consentCut = monthsAgo(r.consentYears * 12);
  const consentDel = await db.consentRecord.deleteMany({ where: { userId: null, createdAt: { lt: consentCut } } });
  const consentScrub = await db.consentRecord.updateMany({
    where: { createdAt: { lt: consentCut }, OR: [{ ip: { not: null } }, { userAgent: { not: null } }] },
    data: { ip: null, userAgent: null },
  });

  // Tài khoản không hoạt động (không áp dụng cho quản trị viên)
  const inactiveCut = monthsAgo(r.inactiveMonths);
  const warnCut = addDays(inactiveCut, 30);
  const toDelete = await db.user.findMany({
    where: {
      status: "ACTIVE",
      admin: null,
      OR: [{ lastLoginAt: { lt: inactiveCut } }, { lastLoginAt: null, createdAt: { lt: inactiveCut } }],
    },
    select: { id: true },
    take: 500,
  });
  for (const u of toDelete) {
    await scheduleErase(u.id, { reason: "inactive", actorId: null }).catch(() => undefined);
  }
  const soon = await db.user.count({
    where: {
      status: "ACTIVE",
      admin: null,
      OR: [
        { lastLoginAt: { gte: inactiveCut, lt: warnCut } },
        { lastLoginAt: null, createdAt: { gte: inactiveCut, lt: warnCut } },
      ],
    },
  });

  // Ticker cảnh báo cho admin - thay thế cảnh báo tự động cũ
  await db.announcement.deleteMany({
    where: {
      audience: "ADMIN",
      OR: [{ message: { startsWith: SLA_PREFIX } }, { message: { startsWith: INACTIVE_PREFIX } }],
    },
  });
  const open = await db.dataSubjectRequest.findMany({
    where: { status: { in: OPEN_DSR } },
    select: { dueAt: true, extendedDueAt: true, acknowledgedAt: true, acknowledgeDue: true },
  });
  const in3 = addDays(now, 3);
  const overdue = open.filter((d) => (d.extendedDueAt ?? d.dueAt) < now).length;
  const dueSoon = open.filter((d) => {
    const due = d.extendedDueAt ?? d.dueAt;
    return due >= now && due <= in3;
  }).length;
  const ackLate = open.filter((d) => !d.acknowledgedAt && d.acknowledgeDue < now).length;
  if (overdue || dueSoon || ackLate) {
    const parts = [
      overdue ? `${overdue} yêu cầu dữ liệu quá hạn` : null,
      ackLate ? `${ackLate} yêu cầu chưa phản hồi đúng hạn 2 ngày làm việc` : null,
      dueSoon ? `${dueSoon} yêu cầu đến hạn trong 3 ngày` : null,
    ].filter(Boolean);
    await db.announcement.create({
      data: { message: `${SLA_PREFIX}${parts.join(" · ")}`, level: "warning", audience: "ADMIN" },
    });
  }
  if (soon > 0) {
    await db.announcement.create({
      data: {
        message: `${INACTIVE_PREFIX}${soon} tài khoản sẽ bị xoá trong 30 ngày tới do không hoạt động`,
        level: "info",
        audience: "ADMIN",
      },
    });
  }

  await audit({
    actorLabel: "system",
    action: "maintenance.daily",
    meta: {
      auditIpScrubbed: auditScrub.count,
      messageLogsDeleted: msgDel.count,
      consentsDeleted: consentDel.count,
      consentsScrubbed: consentScrub.count,
      inactiveErased: toDelete.length,
      inactiveSoon: soon,
      dsrOverdue: overdue,
      dsrDueSoon: dueSoon,
    },
  });
}
