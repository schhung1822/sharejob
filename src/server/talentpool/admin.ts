"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { scrubContactText } from "@/lib/talent-pool";
import { audit, requestMeta } from "@/server/audit";
import { assertAdmin } from "@/server/auth/session";
import { getProfile } from "@/server/profile/repo";
import { dropTalentPool, lockPoolUser } from "./core";
import { POOL_OPEN_ACTION, POOL_PREVIEW_ACTION, poolViewsToday, poolVisibleWhere } from "./data";
import { loadTalentPoolGate } from "./gate";

/**
 * Kho ứng viên, phía quản trị: xem một hồ sơ theo hai bước.
 *
 * 1. `previewTalentProfileAction`: phần nghề nghiệp của hồ sơ (chức danh, lĩnh vực, nơi ở, học vấn, kinh nghiệm, dự án, kỹ
 *    năng, ngoại ngữ, chứng chỉ) để chuyên viên đọc rồi mới quyết định có liên hệ không. KHÔNG có các ô họ tên, email, số
 *    điện thoại hay liên kết; email, số điện thoại, đường dẫn nằm trong chữ tự gõ bị che (`scrubContactText`). Không tính
 *    vào hạn mức xem liên hệ và không tính vào số lần ứng viên nhìn thấy, nhưng mỗi lần đọc ghi một dòng nhật ký kiểm
 *    toán nội bộ (`POOL_PREVIEW_ACTION`) và hạn mức chống quét (`PREVIEW_PER_CONTACT` lần mỗi lượt xem liên hệ được phép
 *    trong ngày) đếm trên nhật ký đó.
 * 2. `openTalentProfileAction`: họ tên, email, số điện thoại, liên kết. Đây là đường DUY NHẤT đưa danh tính và liên hệ của
 *    người trong kho ra khỏi máy chủ cho mục đích tuyển dụng: kiểm tra quyền `talentpool.view`, cổng tính năng, hạn mức
 *    ngày, rồi ghi nhật ký (`TalentPoolAccess` + nhật ký kiểm toán, cùng một giao dịch) TRƯỚC khi giải mã. Nhật ký kiểm
 *    toán ở đây KHÔNG nuốt lỗi (khác `audit()` thường dùng): ghi không được thì không trả gì. Hạn mức ngày đếm trên nhật ký
 *    kiểm toán (không mất khi ứng viên rời kho) sau khi khoá hàng của người mở, nên hai yêu cầu song song không cùng lọt.
 *
 * Cả hai chỉ trả các mục có trong câu đồng ý (`talentPoolConsentText`): không ảnh, không năm sinh. Không có tải hàng loạt
 * hay xuất CSV.
 */

/** Phần nghề nghiệp, xem trước khi quyết định liên hệ: không có gì định danh trực tiếp. */
export type TalentPreviewView = {
  city: string;
  targetTitle: string;
  fields: string[];
  education: Array<{ school: string; major: string; degree: string; years: string; gpa: string; honors: string }>;
  experience: Array<{
    company: string;
    title: string;
    period: string;
    location: string;
    bullets: string[];
    skills: string[];
  }>;
  projects: Array<{ name: string; role: string; bullets: string[]; skills: string[] }>;
  skills: Array<{ name: string; level: number }>;
  languages: string[];
  certificates: string[];
  updatedAt: string;
};

/** Danh tính và liên hệ: chỉ trả sau khi đã ghi nhật ký. */
export type TalentContactView = {
  fullName: string;
  email: string;
  phone: string;
  links: string[];
};

/** Kết quả một lượt xem liên hệ, kèm số lượt còn lại trong ngày của người xem. */
export type TalentContactResult = { contact: TalentContactView; left: number };

/**
 * Lý do từ chối, để hộp hồ sơ biết có cần đóng không: `gone` / `closed` thì hồ sơ không còn xem được, `quota` thì vẫn đọc
 * được phần nghề nghiệp. Đi kèm lỗi ở `fieldErrors.reason`.
 */
export type TalentViewRefusal = "gone" | "closed" | "quota";
const refuse = (message: string, reason: TalentViewRefusal) => new ActionError(message, { reason });

const schema = z.object({ entryId: z.string().min(1).max(40) });

const GONE = "Ứng viên này đã rời kho ứng viên hoặc lần đồng ý đã hết hạn.";
const CLOSED = "Kho ứng viên đang đóng nên chưa xem được hồ sơ.";

/** Chống quét: số lần xem phần nghề nghiệp mỗi ngày = số này × hạn mức xem liên hệ (Admin › Cài đặt › Kho ứng viên). */
const PREVIEW_PER_CONTACT = 10;

const years = (a: number | null, b: number | null) => [a, b].filter((v) => v !== null).join(" - ");

type StoredProfile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/** Đường đọc hồ sơ duy nhất của kho; hai action bên dưới chỉ chọn phần được trả ra. */
async function readPoolProfile(userId: string, entryId: string): Promise<StoredProfile> {
  const profile = await getProfile(userId);
  // Ứng viên rời kho trong lúc đang xem: không trả hồ sơ nữa
  const still = await db.talentPoolEntry.count({ where: { id: entryId, ...poolVisibleWhere(new Date()) } });
  if (!profile || still === 0) throw refuse(GONE, "gone");
  return profile;
}

export async function previewTalentProfileAction(input: { entryId: string }) {
  return runAction(async (): Promise<TalentPreviewView> => {
    const admin = await assertAdmin("talentpool.view");
    const { entryId } = schema.parse(input);
    const gate = await loadTalentPoolGate();
    if (!gate.open) throw refuse(CLOSED, "closed");
    const now = new Date();
    if ((await poolViewsToday(admin.id, now, db, POOL_PREVIEW_ACTION)) >= gate.viewMaxPerDay * PREVIEW_PER_CONTACT)
      throw new ActionError("Bạn đã xem rất nhiều hồ sơ hôm nay. Bạn quay lại vào ngày mai nhé.");
    const entry = await db.talentPoolEntry.findFirst({
      where: { id: entryId, ...poolVisibleWhere(now) },
      select: { id: true, userId: true },
    });
    if (!entry) throw refuse(GONE, "gone");
    // Nhật ký nội bộ (ai đọc, lúc nào), không hiện cho ứng viên: ghi không được thì không trả hồ sơ
    const { ip } = await requestMeta();
    try {
      await db.auditLog.create({
        data: {
          actorId: admin.id,
          action: POOL_PREVIEW_ACTION,
          targetType: "talentPoolEntry",
          targetId: entry.id,
          ip,
        },
      });
    } catch {
      throw new ActionError("Chưa ghi được nhật ký nên chưa hiển thị hồ sơ. Bạn thử lại sau ít phút nhé.");
    }
    const profile = await readPoolProfile(entry.userId, entry.id);
    // Ô tự gõ có thể chứa email, số điện thoại, đường dẫn: che ở bước này, liên hệ chỉ ra qua bước có tính lượt
    const t = scrubContactText;
    return {
      city: t(profile.city),
      targetTitle: t(profile.targetTitle),
      fields: profile.fields.map((f) => f.name),
      education: profile.education.map((e) => ({
        school: t(e.schoolName),
        major: t(e.major),
        degree: t(e.degree),
        years: years(e.startYear, e.endYear),
        gpa: t(e.gpa),
        honors: t(e.honors),
      })),
      experience: profile.experience.map((e) => ({
        company: t(e.company),
        title: t(e.title),
        period: [e.startDate, e.isCurrent ? "nay" : e.endDate].filter(Boolean).join(" - "),
        location: t(e.location),
        bullets: e.bullets.map(t),
        skills: e.skills.map(t),
      })),
      projects: profile.projects.map((p) => ({
        name: t(p.name),
        role: t(p.role),
        bullets: p.bullets.map(t),
        skills: p.skills.map(t),
      })),
      skills: profile.skills.map((s) => ({ name: t(s.name), level: s.level })),
      languages: profile.languages.map((l) => t([l.name, l.level].filter(Boolean).join(" · "))),
      certificates: profile.certificates.map((c) => t([c.name, c.issuer, c.year].filter(Boolean).join(" · "))),
      updatedAt: profile.updatedAt.toISOString(),
    };
  });
}

export async function openTalentProfileAction(input: { entryId: string }) {
  return runAction(async (): Promise<TalentContactResult> => {
    const admin = await assertAdmin("talentpool.view");
    const { entryId } = schema.parse(input);
    const gate = await loadTalentPoolGate();
    if (!gate.open) throw refuse(CLOSED, "closed");
    const now = new Date();
    const { ip } = await requestMeta();
    let opened: { userId: string; left: number };
    try {
      opened = await db.$transaction(async (tx) => {
        await lockPoolUser(tx, admin.id);
        const entry = await tx.talentPoolEntry.findFirst({
          where: { id: entryId, ...poolVisibleWhere(now) },
          select: { id: true, userId: true },
        });
        if (!entry) throw refuse(GONE, "gone");
        const used = await poolViewsToday(admin.id, now, tx);
        if (used >= gate.viewMaxPerDay)
          throw refuse("Bạn đã xem đủ số liên hệ cho phép trong hôm nay. Bạn quay lại vào ngày mai nhé.", "quota");
        // Ghi nhật ký trước khi giải mã: không ghi được thì cả giao dịch huỷ và không trả liên hệ
        await tx.talentPoolAccess.create({ data: { entryId: entry.id, viewerId: admin.id, createdAt: now } });
        await tx.auditLog.create({
          data: { actorId: admin.id, action: POOL_OPEN_ACTION, targetType: "talentPoolEntry", targetId: entry.id, ip },
        });
        return { userId: entry.userId, left: gate.viewMaxPerDay - used - 1 };
      });
    } catch (e) {
      if (e instanceof ActionError) throw e;
      throw new ActionError("Chưa ghi được nhật ký nên chưa hiện liên hệ. Bạn thử lại sau ít phút nhé.");
    }

    const profile = await readPoolProfile(opened.userId, entryId);
    return {
      contact: {
        fullName: profile.fullName,
        email: profile.workEmail,
        phone: profile.phone,
        links: [profile.links.linkedin, profile.links.portfolio, profile.links.github].filter(Boolean),
      },
      left: opened.left,
    };
  });
}

/**
 * Đưa một người ra khỏi kho theo yêu cầu của chính họ gửi qua kênh hỗ trợ (email, điện thoại): người dùng không đăng nhập
 * được vẫn rút được đồng ý. Làm ở Admin › Người dùng › Thao tác (quyền `candidates.edit`), ghi bản rút đồng ý kênh "admin"
 * và nhật ký kiểm toán chỉ có mã tài khoản. Không có ô chữ tự do. Không phụ thuộc cổng tính năng.
 */
export async function removeFromTalentPoolAction(input: { userId: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const { userId } = z.object({ userId: z.string().min(1).max(40) }).parse(input);
    const had = await db.$transaction(async (tx) => {
      await lockPoolUser(tx, userId);
      return dropTalentPool(tx, userId, "admin");
    });
    if (!had) throw new ActionError("Người dùng này không ở trong kho ứng viên.");
    await audit({ actorId: admin.id, action: "talentpool.remove", targetType: "user", targetId: userId });
    revalidatePath(`/admin/nguoi-dung/${userId}`);
    revalidatePath("/admin/kho-ung-vien");
  }, "Đã đưa người dùng ra khỏi kho ứng viên.");
}
