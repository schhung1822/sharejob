import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decrypt, decryptJson, decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { getViewer } from "@/server/auth/session";
import { getProfile } from "@/server/profile/repo";
import { audit } from "@/server/audit";
import { createDsr } from "@/server/privacy/dsr";

export const dynamic = "force-dynamic";

/** Tải toàn bộ dữ liệu cá nhân (JSON) - quyền được cung cấp dữ liệu. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });

  const [
    user,
    profile,
    jobs,
    cvs,
    consents,
    requests,
    messages,
    mcpKeys,
    mcpUsage,
    otpCodes,
    feedbacks,
    acquisition,
    analytics,
    jobInterests,
    employers,
  ] = await Promise.all([
    db.user.findUnique({ where: { id: viewer.id }, include: { tags: { include: { tag: true } } } }),
    getProfile(viewer.id),
    db.jobDescription.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" } }),
    db.cvDocument.findMany({
      where: { userId: viewer.id },
      include: { template: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.consentRecord.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "asc" } }),
    db.dataSubjectRequest.findMany({ where: { userId: viewer.id }, orderBy: { receivedAt: "desc" } }),
    db.messageLog.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" }, take: 500 }),
    // Không xuất key (keyEnc/keyHash) - chỉ thông tin mô tả.
    db.mcpKey.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      select: {
        prefix: true,
        name: true,
        status: true,
        statusReason: true,
        statusChangedAt: true,
        createdAt: true,
        expiresAt: true,
        lastUsedAt: true,
        lastClient: true,
        totalCalls: true,
      },
    }),
    // Nhật ký gọi MCP: chỉ metadata (không có nội dung gửi qua MCP); bỏ ipHash (hash một chiều, không đọc được).
    db.mcpUsageLog.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        createdAt: true,
        method: true,
        tool: true,
        client: true,
        status: true,
        errorCode: true,
        key: { select: { prefix: true } },
      },
    }),
    // Mã xác minh: chỉ kênh + địa chỉ đã che + thời điểm (không bao giờ xuất codeHash).
    db.verificationCode.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { channel: true, targetEnc: true, createdAt: true, expiresAt: true, consumedAt: true },
    }),
    db.contentFeedback.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      select: { message: true, status: true, createdAt: true, cvDocumentId: true },
    }),
    db.acquisition.findUnique({ where: { userId: viewer.id } }),
    // Sự kiện phân tích gắn với tài khoản (chỉ có khi bạn đồng ý cookie Phân tích).
    db.analyticsEvent.findMany({
      where: { userId: viewer.id },
      orderBy: { ts: "desc" },
      take: 5000,
      select: {
        ts: true,
        name: true,
        path: true,
        title: true,
        referrerHost: true,
        channel: true,
        utmSource: true,
        utmMedium: true,
        utmCampaign: true,
        device: true,
        browser: true,
        os: true,
        country: true,
      },
    }),
    // Nhu cầu tìm việc ghi nhận từ Kết nối AI (chỉ thực thể danh mục, không có câu chữ bạn gửi)
    db.jobInterest.findMany({
      where: { userId: viewer.id },
      orderBy: [{ kind: "asc" }, { count: "desc" }],
      select: { kind: true, label: true, count: true, firstSeenAt: true, lastSeenAt: true },
    }),
    // Tin tuyển dụng do bạn đăng
    db.employer.findMany({
      where: { ownerId: viewer.id },
      include: { postings: { orderBy: { createdAt: "desc" } } },
    }),
  ]);
  if (!user) return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 404 });

  const payload = {
    exportedAt: new Date().toISOString(),
    note: "Bản sao dữ liệu cá nhân của bạn tại AI-CV (noti.vn).",
    account: {
      id: user.id,
      email: decryptOptional(user.emailEnc),
      name: decryptOptional(user.nameEnc),
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      marketingEmail: user.marketingEmail,
      marketingZns: user.marketingZns,
      tags: user.tags.map((t) => t.tag.name),
    },
    verification: {
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      verifiedPhone: decryptOptional(user.verifiedPhoneEnc),
    },
    jobInterest: {
      note: "Ngành, vị trí, công ty, khu vực, cấp bậc bạn đã tra cứu qua Kết nối AI.",
      lastActivityAt: user.jobSeekingAt,
      trackingStoppedAt: user.jobInterestOptOutAt,
      interestMarketing: user.interestMarketing,
      items: jobInterests.map((i) => ({
        kind: i.kind,
        label: i.label,
        count: i.count,
        firstSeenAt: i.firstSeenAt,
        lastSeenAt: i.lastSeenAt,
      })),
    },
    mcpKeys: mcpKeys.map((k) => ({
      prefix: k.prefix,
      name: k.name,
      status: k.status,
      statusReason: k.statusReason,
      createdAt: k.createdAt,
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      lastClient: k.lastClient,
      totalCalls: k.totalCalls,
      statusChangedAt: k.statusChangedAt,
    })),
    mcpUsage: mcpUsage.map((u) => ({
      at: u.createdAt,
      key: u.key.prefix,
      method: u.method,
      tool: u.tool,
      client: u.client,
      status: u.status,
      errorCode: u.errorCode,
    })),
    verificationCodes: otpCodes.map((c) => {
      const target = decrypt(c.targetEnc);
      return {
        channel: c.channel === "ZNS" ? "Zalo (SĐT)" : "Email",
        target: c.channel === "ZNS" ? maskPhone(target) : maskEmail(target),
        createdAt: c.createdAt,
        expiresAt: c.expiresAt,
        usedOrCancelledAt: c.consumedAt,
      };
    }),
    profile: profile ? { ...profile, avatar: profile.avatar ? "(ảnh đại diện đã lưu)" : null } : null,
    jobDescriptions: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      text: j.rawText,
      source: j.source,
      createdAt: j.createdAt,
    })),
    cvs: cvs.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      template: c.template?.name ?? null,
      createdAt: c.createdAt,
      analysis: c.analysis,
      design: c.design,
      content: decryptJson(c.contentEnc),
      edits: decryptJson(c.overridesEnc),
    })),
    consents: consents.map((c) => ({
      type: c.type,
      granted: c.granted,
      documentVersion: c.documentVersion,
      at: c.createdAt,
      ip: c.ip,
      userAgent: c.userAgent,
    })),
    dataRequests: requests.map((r) => ({
      type: r.type,
      status: r.status,
      receivedAt: r.receivedAt,
      completedAt: r.completedAt,
      note: r.resolutionNote,
    })),
    feedback: feedbacks.map((f) => ({
      message: f.message,
      status: f.status,
      cvId: f.cvDocumentId,
      at: f.createdAt,
    })),
    signupSource: acquisition
      ? {
          channel: acquisition.channel,
          utmSource: acquisition.utmSource,
          utmMedium: acquisition.utmMedium,
          utmCampaign: acquisition.utmCampaign,
          utmTerm: acquisition.utmTerm,
          utmContent: acquisition.utmContent,
          clickIdType: acquisition.clickIdType,
          referrerHost: acquisition.referrerHost,
          landingPath: acquisition.landingPath,
          firstSeenAt: acquisition.firstSeenAt,
        }
      : null,
    analyticsEvents: analytics,
    jobPostings: employers.flatMap((e) =>
      e.postings.map(({ applyEmailEnc, employerId: _e, reviewedById: _r, ...p }) => ({
        company: e.name,
        ...p,
        applyEmail: decryptOptional(applyEmailEnc),
      })),
    ),
    messages: messages.map((m) => ({
      channel: m.channel,
      purpose: m.purpose,
      template: m.templateKey,
      status: m.status,
      at: m.createdAt,
    })),
  };

  await createDsr(viewer.id, "EXPORT", "Tải dữ liệu trong ứng dụng", { completed: true, notify: false });
  await audit({ actorId: viewer.id, action: "privacy.export", targetType: "user", targetId: viewer.id });

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="du-lieu-ai-cv-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
