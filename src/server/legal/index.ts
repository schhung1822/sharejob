import "server-only";
import { cache } from "react";
import { createHash } from "node:crypto";
import type { ConsentType, LegalType } from "@prisma/client";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { subjectRef } from "@/lib/crypto";
import { requestMeta } from "@/server/audit";

export const LEGAL_META: Record<LegalType, { title: string; path: string }> = {
  TERMS: { title: "Điều khoản dịch vụ", path: "/dieu-khoan" },
  PRIVACY: { title: "Chính sách bảo mật", path: "/bao-mat" },
  COOKIE: { title: "Chính sách cookie", path: "/cookie" },
  AI_NOTICE: { title: "Thông báo sử dụng AI", path: "/chinh-sach-ai" },
  MARKETING: { title: "Chính sách gửi tin & huỷ đăng ký", path: "/chinh-sach-nhan-tin" },
};

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

export const getPublishedDoc = cache(async (type: LegalType) => {
  if (!hasDatabase()) return null;
  return db.legalDocument.findFirst({
    where: { type, status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
  });
});

/** Các văn bản bắt buộc đồng ý (TERMS, PRIVACY) mà người dùng chưa đồng ý phiên bản trọng yếu mới nhất. */
export const needsReconsent = cache(async (userId: string) => {
  const out: Array<{ type: "TERMS" | "PRIVACY"; version: string; title: string; summary: string | null }> = [];
  for (const type of ["TERMS", "PRIVACY"] as const) {
    const latestMaterial = await db.legalDocument.findFirst({
      where: { type, status: "PUBLISHED", material: true },
      orderBy: { publishedAt: "desc" },
    });
    if (!latestMaterial) continue;
    const consent = await db.consentRecord.findFirst({
      where: { userId, type, granted: true },
      orderBy: { createdAt: "desc" },
    });
    const consentDoc = consent?.documentVersion
      ? await db.legalDocument.findUnique({ where: { type_version: { type, version: consent.documentVersion } } })
      : null;
    const ok =
      consentDoc?.publishedAt && latestMaterial.publishedAt && consentDoc.publishedAt >= latestMaterial.publishedAt;
    if (!ok)
      out.push({ type, version: latestMaterial.version, title: latestMaterial.title, summary: latestMaterial.summary });
  }
  return out;
});

export async function recordConsent(
  userId: string,
  type: ConsentType,
  granted: boolean,
  doc?: { version: string; contentHash: string } | null,
  tx: Pick<typeof db, "consentRecord"> = db,
) {
  const meta = await requestMeta();
  return tx.consentRecord.create({
    data: {
      userId,
      subjectRef: subjectRef(userId),
      type,
      granted,
      documentVersion: doc?.version ?? null,
      contentHash: doc?.contentHash ?? null,
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
  });
}
