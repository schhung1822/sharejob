import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decryptJson, decryptOptional } from "@/lib/crypto";
import { getViewer } from "@/server/auth/session";
import { getProfile } from "@/server/profile/repo";
import { audit } from "@/server/audit";
import { createDsr } from "@/server/privacy/dsr";

export const dynamic = "force-dynamic";

/** Tải toàn bộ dữ liệu cá nhân (JSON) - quyền được cung cấp dữ liệu. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });

  const [user, profile, jobs, cvs, consents, requests, messages, mcpKeys] = await Promise.all([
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
        createdAt: true,
        expiresAt: true,
        lastUsedAt: true,
        lastClient: true,
        totalCalls: true,
      },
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
    },
    verification: {
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      verifiedPhone: decryptOptional(user.verifiedPhoneEnc),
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
    })),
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
