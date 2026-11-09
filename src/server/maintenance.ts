import "server-only";
import { purgeOldAnalytics } from "@/server/tracking/retention";
import { sendTransactional } from "@/server/messaging/transactional";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { scheduleErase } from "@/server/privacy/erase";
import { OPEN_DSR } from "@/server/privacy/dsr";
import { addDays, formatDate } from "@/lib/format";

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
 * 6. MCP: xoá nhật ký gọi MCP quá `mcp.logRetentionDays`, xoá mã OTP cũ hơn 7 ngày.
 * 7. Nhập liệu AI: xoá văn bản nguồn thô + bản nháp chưa duyệt/từ chối quá `knowledge.rawRetentionDays`.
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

  // Tài khoản không hoạt động (không áp dụng cho quản trị viên):
  // - còn ≤ 30 ngày tới hạn: gửi email cảnh báo (1 lần mỗi 90 ngày)
  // - quá hạn VÀ đã được cảnh báo ≥ 30 ngày trước: xoá
  const inactiveCut = monthsAgo(r.inactiveMonths);
  const warnCut = addDays(inactiveCut, 30);
  const inactiveBefore = (d: Date) => ({
    status: "ACTIVE" as const,
    admin: null,
    OR: [{ lastLoginAt: { lt: d } }, { lastLoginAt: null, createdAt: { lt: d } }],
  });
  const toWarn = await db.user.findMany({
    where: {
      ...inactiveBefore(warnCut),
      messageLogs: { none: { templateKey: "inactive_warning", createdAt: { gte: addDays(now, -90) } } },
    },
    select: { id: true },
    take: 500,
  });
  const deleteDate = formatDate(addDays(now, 30));
  const base = process.env.APP_URL ?? "";
  for (const u of toWarn) {
    await sendTransactional(u.id, "inactive_warning", { deleteDate, link: `${base}/dang-nhap` });
  }
  const toDelete = await db.user.findMany({
    where: {
      ...inactiveBefore(inactiveCut),
      messageLogs: { some: { templateKey: "inactive_warning", createdAt: { lt: addDays(now, -30) } } },
    },
    select: { id: true },
    take: 500,
  });
  for (const u of toDelete) {
    await scheduleErase(u.id, { reason: "inactive", actorId: null }).catch(() => undefined);
  }
  const soon = toWarn.length;
  const analyticsPurged = await purgeOldAnalytics(now);
  const mcp = await purgeMcpData(now);
  const knowledge = await purgeKnowledgeSources(now);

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
      analyticsPurged,
      mcpLogsDeleted: mcp.logsDeleted,
      verificationCodesDeleted: mcp.codesDeleted,
      knowledgeSourcesScrubbed: knowledge.sourcesScrubbed,
      knowledgeDraftsDeleted: knowledge.draftsDeleted,
      dsrOverdue: overdue,
      dsrDueSoon: dueSoon,
    },
  });
}

/**
 * Dọn dữ liệu MCP. Mỗi bước bọc try/catch riêng để lỗi một bước không chặn phần bảo trì còn lại.
 * Khoá ACTIVE đã quá `expiresAt` được giữ nguyên (resolveKey đã chặn, Admin hiển thị "Hết hạn").
 */
async function purgeMcpData(now: Date): Promise<{ logsDeleted: number; codesDeleted: number }> {
  let logsDeleted = 0;
  let codesDeleted = 0;
  try {
    const cfg = await getSetting("mcp");
    const r = await db.mcpUsageLog.deleteMany({ where: { createdAt: { lt: addDays(now, -cfg.logRetentionDays) } } });
    logsDeleted = r.count;
  } catch (e) {
    console.error("[maintenance] mcp logs", e instanceof Error ? e.message : "unknown");
  }
  try {
    const r = await db.verificationCode.deleteMany({ where: { createdAt: { lt: addDays(now, -7) } } });
    codesDeleted = r.count;
  } catch (e) {
    console.error("[maintenance] verification codes", e instanceof Error ? e.message : "unknown");
  }
  return { logsDeleted, codesDeleted };
}

/**
 * Nhập liệu AI: quá `knowledge.rawRetentionDays` kể từ khi xử lý (hoặc từ lúc tạo nếu chưa xử lý xong)
 * → xoá văn bản nguồn thô, tên file, ghi chú của AI (giữ tiêu đề, URL, loại nguồn để truy vết);
 * xoá bản nháp chưa duyệt / bị từ chối cũ hơn mốc. Bản nháp đã duyệt giữ lại (lịch sử biên tập).
 */
async function purgeKnowledgeSources(now: Date): Promise<{ sourcesScrubbed: number; draftsDeleted: number }> {
  let sourcesScrubbed = 0;
  let draftsDeleted = 0;
  try {
    const cfg = await getSetting("knowledge");
    const cut = addDays(now, -cfg.rawRetentionDays);
    const old = await db.knowledgeSource.findMany({
      where: {
        NOT: { rawText: "" },
        OR: [{ processedAt: { lt: cut } }, { processedAt: null, createdAt: { lt: cut } }],
      },
      select: { id: true, hint: true },
      take: 1000,
    });
    for (const s of old) {
      const hint =
        s.hint && typeof s.hint === "object" && !Array.isArray(s.hint)
          ? { ...(s.hint as Record<string, unknown>) }
          : null;
      if (hint && hint.result && typeof hint.result === "object") {
        hint.result = { ...(hint.result as Record<string, unknown>), notes: "" };
      }
      await db.knowledgeSource.update({
        where: { id: s.id },
        data: { rawText: "", fileName: null, ...(hint ? { hint: hint as Prisma.InputJsonValue } : {}) },
      });
      sourcesScrubbed++;
    }
    const r = await db.knowledgeDraft.deleteMany({
      where: { status: { in: ["PENDING", "REJECTED"] }, createdAt: { lt: cut } },
    });
    draftsDeleted = r.count;
  } catch (e) {
    console.error("[maintenance] knowledge sources", e instanceof Error ? e.message : "unknown");
  }
  return { sourcesScrubbed, draftsDeleted };
}
