import "server-only";
import { Prisma } from "@prisma/client";
import { ActionError } from "@/lib/action";
import {
  EMPTY_COMPANY_CONTENT,
  companyPageConsentText,
  imageIdsOf,
  readCompanyContent,
  type CompanyContent,
  type CompanyImageKind,
  type CompanyPageStatus,
} from "@/lib/company-page";
import { db } from "@/lib/db";
import { MAX_EMPLOYERS_PER_OWNER } from "@/lib/employer-verify";
import { hashContent, recordConsent } from "@/server/legal";
import { ensureEmployer } from "@/server/jobposting/repo";

/**
 * Đọc/ghi trang giới thiệu công ty của người đăng. Mọi hàm nhận `userId` chỉ chạm công ty của chính người đó. Người gọi
 * chịu trách nhiệm kiểm tra đăng nhập, cổng (`loadCompanyPageGate`) và validate nội dung.
 */

const NOT_FOUND = "Không tìm thấy công ty này.";
/** Số ảnh lưu tối đa của một công ty, gồm cả ảnh vừa tải mà chưa lưu vào trang. */
export const MAX_STORED_IMAGES = 60;

export type OwnCompanyCard = {
  employerId: string;
  name: string;
  slug: string;
  verified: boolean;
  /** null = chưa soạn trang */
  status: CompanyPageStatus | null;
  live: boolean;
  reviewNote: string | null;
  savedAt: Date | null;
};

export async function listOwnCompanyCards(userId: string): Promise<OwnCompanyCard[]> {
  const rows = await db.employer.findMany({
    where: { ownerId: userId, managed: false },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      verifiedAt: true,
      profile: { select: { status: true, liveAt: true, reviewNote: true, savedAt: true } },
    },
    take: 50,
  });
  return rows.map((r) => ({
    employerId: r.id,
    name: r.name,
    slug: r.slug,
    verified: r.verifiedAt !== null,
    status: r.profile?.status ?? null,
    live: Boolean(r.profile?.liveAt) && r.verifiedAt !== null,
    reviewNote: r.profile?.reviewNote ?? null,
    savedAt: r.profile?.savedAt ?? null,
  }));
}

export async function getOwnCompanyPage(userId: string, employerId: string) {
  const e = await db.employer.findFirst({
    where: { id: employerId, ownerId: userId, managed: false },
    select: { id: true, name: true, slug: true, verifiedAt: true, profile: true },
  });
  if (!e) return null;
  return {
    employerId: e.id,
    name: e.name,
    slug: e.slug,
    verified: e.verifiedAt !== null,
    status: (e.profile?.status ?? null) as CompanyPageStatus | null,
    live: e.profile?.liveAt != null,
    reviewNote: e.profile?.reviewNote ?? null,
    content: readCompanyContent(e.profile?.draft) ?? EMPTY_COMPANY_CONTENT,
  };
}

/** Bắt đầu soạn cho một công ty chưa có trong tài khoản (chưa đăng tin, chưa xác minh). Trả về mã công ty. */
export async function startCompany(userId: string, name: string): Promise<string> {
  const found = await db.employer.findUnique({
    where: { ownerId_name: { ownerId: userId, name } },
    select: { id: true, managed: true },
  });
  if (!found && (await db.employer.count({ where: { ownerId: userId } })) >= MAX_EMPLOYERS_PER_OWNER)
    throw new ActionError(`Mỗi tài khoản có tối đa ${MAX_EMPLOYERS_PER_OWNER} doanh nghiệp.`);
  const employer = await ensureEmployer(userId, name);
  await ensureProfile(employer.id);
  return employer.id;
}

const ensureProfile = (employerId: string) =>
  db.companyProfile.upsert({ where: { employerId }, create: { employerId, draft: EMPTY_COMPANY_CONTENT }, update: {} });

async function assertOwn(userId: string, employerId: string) {
  const e = await db.employer.findFirst({
    where: { id: employerId, ownerId: userId, managed: false },
    select: { id: true, name: true, slug: true },
  });
  if (!e) throw new ActionError(NOT_FOUND);
  return e;
}

export async function addCompanyImage(
  userId: string,
  employerId: string,
  kind: CompanyImageKind,
  image: { data: Buffer; width: number; height: number },
): Promise<string> {
  await assertOwn(userId, employerId);
  await ensureProfile(employerId);
  if ((await db.companyImage.count({ where: { employerId } })) >= MAX_STORED_IMAGES)
    throw new ActionError("Bạn đã tải nhiều ảnh chưa dùng. Bấm Lưu nháp để dọn ảnh thừa rồi tải tiếp nhé.");
  const row = await db.companyImage.create({
    data: { employerId, kind, width: image.width, height: image.height, data: new Uint8Array(image.data) },
    select: { id: true },
  });
  return row.id;
}

/** Mã ảnh gửi lên phải là ảnh đã tải của đúng công ty này và đúng loại (không mượn ảnh của công ty khác). */
async function assertImages(employerId: string, content: CompanyContent) {
  const ids = imageIdsOf(content);
  if (!ids.length) return;
  const rows = await db.companyImage.findMany({
    where: { employerId, id: { in: ids } },
    select: { id: true, kind: true },
  });
  const kind = new Map(rows.map((r) => [r.id, r.kind]));
  const ok =
    (!content.logoId || kind.get(content.logoId) === "LOGO") &&
    (!content.coverId || kind.get(content.coverId) === "COVER") &&
    content.photos.every((p) => kind.get(p.id) === "PHOTO");
  if (!ok) throw new ActionError("Có ảnh không còn trên hệ thống. Bạn tải lại trang rồi thêm lại ảnh nhé.");
}

/**
 * Lưu bản đang soạn. `submit` = gửi duyệt (ghi đồng ý công khai trong cùng giao dịch). Bản đang hiển thị (`live`) giữ
 * nguyên cho tới khi bản mới được duyệt, trừ ảnh trong mục Hình ảnh mà người đăng đã bỏ: ảnh đó rời bản hiển thị ngay (chỉ
 * bớt nội dung nên không cần duyệt lại, để gỡ được ảnh khi người trong ảnh đổi ý). Lưu nháp khi đang chờ duyệt thì rút khỏi hàng chờ. Ảnh không còn bản nào dùng bị xoá.
 */
export async function saveCompanyPage(
  userId: string,
  employerId: string,
  content: CompanyContent,
  submit: { privacyVersion: string } | null,
) {
  const employer = await assertOwn(userId, employerId);
  await assertImages(employerId, content);
  const now = new Date();
  await db.$transaction(async (tx) => {
    const status = submit ? ("PENDING" as const) : ("DRAFT" as const);
    const profile = await tx.companyProfile.upsert({
      where: { employerId },
      create: { employerId, draft: content, status, savedAt: now, submittedAt: submit ? now : null },
      // Lời nhắn của người duyệt giữ lại trong lúc sửa nháp, chỉ mất khi gửi lại
      update: { draft: content, status, savedAt: now, ...(submit ? { submittedAt: now, reviewNote: null } : {}) },
      select: { live: true },
    });
    if (submit)
      await recordConsent(
        userId,
        "COMPANY_PAGE_PUBLIC",
        true,
        { version: submit.privacyVersion, contentHash: hashContent(companyPageConsentText()) },
        tx,
        employerId,
      );
    let live = readCompanyContent(profile.live);
    const kept = live?.photos.filter((p) => content.photos.some((x) => x.id === p.id)) ?? [];
    if (live && kept.length < live.photos.length) {
      live = { ...live, photos: kept };
      await tx.companyProfile.update({ where: { employerId }, data: { live } });
    }
    const used = [...imageIdsOf(content), ...imageIdsOf(live)];
    await tx.companyImage.deleteMany({ where: { employerId, id: { notIn: used } } });
  });
  return employer;
}

/** Ngừng hiển thị: khách không còn thấy phần giới thiệu, nội dung giữ lại để sửa. Ghi bản rút đồng ý. */
export async function unpublishCompanyPage(userId: string, employerId: string) {
  const employer = await assertOwn(userId, employerId);
  await db.$transaction(async (tx) => {
    const res = await tx.companyProfile.updateMany({
      where: { employerId, OR: [{ liveAt: { not: null } }, { status: "PENDING" }] },
      data: { live: Prisma.DbNull, liveAt: null, status: "DRAFT", savedAt: new Date() },
    });
    if (!res.count) throw new ActionError("Trang này không hiển thị nên không cần ngừng.");
    await recordConsent(userId, "COMPANY_PAGE_PUBLIC", false, null, tx, employerId);
  });
  return employer;
}

/** Xoá hẳn trang giới thiệu (chữ và ảnh). Công ty, tin tuyển dụng và hồ sơ xác minh không bị ảnh hưởng. */
export async function deleteCompanyPage(userId: string, employerId: string) {
  const employer = await assertOwn(userId, employerId);
  await db.$transaction(async (tx) => {
    const before = await tx.companyProfile.findUnique({ where: { employerId }, select: { submittedAt: true } });
    if (!before) throw new ActionError("Trang này đã được xoá.");
    await tx.companyProfile.delete({ where: { employerId } });
    if (before.submittedAt) await recordConsent(userId, "COMPANY_PAGE_PUBLIC", false, null, tx, employerId);
  });
  return employer;
}
