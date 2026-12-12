import "server-only";
import { cache } from "react";
import { createHash } from "node:crypto";
import type { ConsentType, LegalType } from "@prisma/client";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { subjectRef } from "@/lib/crypto";
import { requestMeta } from "@/server/audit";

export const LEGAL_META: Record<LegalType, { title: string; path: string; description: string }> = {
  TERMS: {
    title: "Điều khoản dịch vụ",
    path: "/dieu-khoan",
    description: "Quy tắc khi bạn dùng dịch vụ: tìm việc, tạo CV, đăng tin tuyển dụng và kết nối AI.",
  },
  PRIVACY: {
    title: "Chính sách bảo mật",
    path: "/bao-mat",
    description: "Chúng tôi thu thập gì, dùng để làm gì, lưu bao lâu và bạn kiểm soát dữ liệu của mình ra sao.",
  },
  COOKIE: {
    title: "Chính sách cookie",
    path: "/cookie",
    description: "Các nhóm cookie chúng tôi dùng và cách bạn bật, tắt từng nhóm.",
  },
  AI_NOTICE: {
    title: "Thông báo sử dụng AI",
    path: "/chinh-sach-ai",
    description: "AI được dùng ở đâu, AI thấy gì và không thấy gì, và bạn kiểm soát nội dung ra sao.",
  },
  MARKETING: {
    title: "Chính sách gửi tin & huỷ đăng ký",
    path: "/chinh-sach-nhan-tin",
    description: "Khi nào chúng tôi gửi tin giới thiệu, khung giờ gửi và cách huỷ nhận từng kênh.",
  },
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

/**
 * Ghi một lần đồng ý / rút đồng ý. `doc.contentHash` thường là mã băm của văn bản; với đồng ý gắn với một câu cụ thể
 * (vd chia sẻ CV khi ứng tuyển) thì là mã băm của chính câu đó. `refId` = đối tượng mà sự đồng ý gắn với (id hồ sơ ứng
 * tuyển, id tin tuyển dụng...) để sau này chứng minh được "đồng ý cho việc gì".
 */
export async function recordConsent(
  userId: string,
  type: ConsentType,
  granted: boolean,
  doc?: { version: string; contentHash: string } | null,
  tx: Pick<typeof db, "consentRecord"> = db,
  refId?: string,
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
      refId: refId ?? null,
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
  });
}
