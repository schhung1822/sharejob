import "server-only";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { emailHash, nameTokenQuery, phoneHash } from "@/lib/crypto";
import { VN_PHONE } from "@/server/profile/schema";
import { isDayKey, vnDayEnd, vnDayStart } from "@/lib/format";

/**
 * Bộ lọc ứng viên dùng chung: danh sách admin, phân khúc chiến dịch, xuất CSV.
 * Tìm kiếm theo tên/email/SĐT dùng HMAC (không giải mã hàng loạt).
 */
/** Ngày YYYY-MM-DD (có thể kèm phần giờ ISO - chỉ dùng phần ngày, theo giờ Việt Nam). Sai định dạng → bỏ qua. */
const dayString = z
  .string()
  .trim()
  .transform((v) => (isDayKey(v.slice(0, 10)) ? v.slice(0, 10) : undefined))
  .optional();
const idList = z.array(z.string().max(64)).max(200).optional();

export const candidateFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  fieldIds: idList,
  schoolIds: idList,
  tagIds: idList,
  status: z.array(z.enum(["ACTIVE", "LOCKED"])).optional(),
  marketingEmail: z.boolean().optional(),
  marketingZns: z.boolean().optional(),
  hasProfile: z.boolean().optional(),
  city: z.string().trim().max(60).optional(),
  createdFrom: dayString, // YYYY-MM-DD giờ VN
  createdTo: dayString,
  minCv: z.number().int().min(0).optional(),
  minYears: z.number().int().min(0).optional(),
  isAdmin: z.boolean().optional(),
  // Nguồn đăng ký (Acquisition, first-touch)
  channel: z.string().trim().max(40).optional(),
  utmSource: z.string().trim().max(100).optional(),
  utmCampaign: z.string().trim().max(150).optional(),
});
export type CandidateFilter = z.infer<typeof candidateFilterSchema>;

export async function buildCandidateWhere(input: CandidateFilter): Promise<Prisma.UserWhereInput> {
  const f = candidateFilterSchema.parse(input);
  const and: Prisma.UserWhereInput[] = [{ status: { in: f.status?.length ? f.status : ["ACTIVE", "LOCKED"] } }];

  if (f.q) {
    const q = f.q.trim();
    if (q.includes("@")) {
      const h = emailHash(q);
      and.push({ OR: [{ emailHash: h }, { profile: { workEmailHash: h } }] });
    } else if (VN_PHONE.test(q.replace(/[\s.-]/g, ""))) {
      and.push({ profile: { phoneHash: phoneHash(q) } });
    } else if (/^c[a-z0-9]{20,}$/.test(q)) {
      and.push({ id: q });
    } else {
      const tokens = nameTokenQuery(q);
      if (tokens.length) and.push({ profile: { nameTokens: { hasEvery: tokens } } });
    }
  }
  if (f.fieldIds?.length) and.push({ profile: { fields: { some: { fieldId: { in: f.fieldIds } } } } });
  if (f.schoolIds?.length) and.push({ profile: { schools: { some: { schoolId: { in: f.schoolIds } } } } });
  if (f.tagIds?.length) and.push({ tags: { some: { tagId: { in: f.tagIds } } } });
  if (f.marketingEmail !== undefined) and.push({ marketingEmail: f.marketingEmail });
  if (f.marketingZns !== undefined) and.push({ marketingZns: f.marketingZns });
  if (f.hasProfile === true) and.push({ profile: { isComplete: true } });
  if (f.hasProfile === false) and.push({ OR: [{ profile: null }, { profile: { isComplete: false } }] });
  if (f.city) and.push({ profile: { city: { contains: f.city, mode: "insensitive" } } });
  // Cả hai mốc theo giờ Việt Nam (trước đây "từ ngày" bị hiểu là 00:00 UTC = 07:00 giờ VN → sót người đăng ký sáng sớm).
  const from = f.createdFrom ? vnDayStart(f.createdFrom) : null;
  const to = f.createdTo ? vnDayEnd(f.createdTo) : null;
  if (from) and.push({ createdAt: { gte: from } });
  if (to) and.push({ createdAt: { lte: to } });
  if (f.minYears) and.push({ profile: { yearsExperience: { gte: f.minYears } } });
  if (f.isAdmin === true) and.push({ admin: { isNot: null } });
  if (f.isAdmin === false) and.push({ admin: null });
  if (f.channel) {
    if (f.channel === "Không rõ") and.push({ acquisition: null });
    else and.push({ acquisition: { channel: f.channel } });
  }
  if (f.utmSource) {
    if (f.utmSource === "(direct)") and.push({ acquisition: { utmSource: null, referrerHost: null } });
    else
      and.push({
        acquisition: { OR: [{ utmSource: f.utmSource }, { utmSource: null, referrerHost: f.utmSource }] },
      });
  }
  if (f.utmCampaign) {
    if (f.utmCampaign === "(not set)") and.push({ acquisition: { utmCampaign: null } });
    else and.push({ acquisition: { utmCampaign: f.utmCampaign } });
  }
  if (f.minCv && f.minCv > 0) {
    const rows = await db.cvDocument.groupBy({
      by: ["userId"],
      _count: { _all: true },
      having: { userId: { _count: { gte: f.minCv } } },
    });
    and.push({ id: { in: rows.map((r) => r.userId) } });
  }
  return { AND: and };
}

export async function countCandidates(filter: CandidateFilter) {
  return db.user.count({ where: await buildCandidateWhere(filter) });
}
