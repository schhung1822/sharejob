import "server-only";
import { db } from "@/lib/db";
import { ActionError } from "@/lib/action";
import { slugify } from "@/lib/utils";
import { statusAfterPostingIdentityChange, type EmployerStatus } from "@/lib/employer-verify";
import type { BusinessType } from "@/lib/identity-id";
import { normalizeTaxCode, splitSkills, type JobPostingInput } from "@/lib/job-posting";
import type { FieldOption, Job, ProvinceOption } from "@/lib/jobboard";
import type { LogoChange } from "./logo";
import { recordConsent } from "@/server/legal";
import { postingToJob, type OwnPostingRow } from "./map";

/**
 * Đọc/ghi tin tuyển dụng. Mọi hàm nhận `userId` chỉ chạm tin của chính người đó.
 * Người gọi chịu trách nhiệm kiểm tra đăng nhập và validate dữ liệu.
 */

const WITH_EMPLOYER = {
  employer: {
    select: {
      id: true,
      slug: true,
      name: true,
      taxCode: true,
      legalName: true,
      verifiedAt: true,
      verifyStatus: true,
      businessType: true,
      managed: true,
    },
  },
} as const;

/** Tin đang hiển thị trên trang việc làm: đã duyệt, còn hạn, tài khoản đăng tin đang hoạt động. Mới nhất trước. */
export async function loadPublishedJobs(catalog: {
  provinces: ProvinceOption[];
  fields: FieldOption[];
}): Promise<Job[]> {
  const rows = await db.jobPosting.findMany({
    where: { status: "PUBLISHED", deadline: { gt: new Date() }, employer: { owner: { status: "ACTIVE" } } },
    orderBy: { publishedAt: "desc" },
    include: WITH_EMPLOYER,
    take: 2000,
  });
  return rows.flatMap((r) => postingToJob(r, catalog) ?? []);
}

export function listOwnPostings(userId: string): Promise<OwnPostingRow[]> {
  return db.jobPosting.findMany({
    where: { employer: { ownerId: userId } },
    orderBy: { updatedAt: "desc" },
    include: WITH_EMPLOYER,
    take: 200,
  });
}

/** Các doanh nghiệp của tài khoản này (trang tổng quan khu doanh nghiệp). */
export function listOwnEmployers(userId: string) {
  return db.employer.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      taxCode: true,
      verifiedAt: true,
      verifyStatus: true,
      _count: { select: { postings: true } },
    },
    take: 50,
  });
}

export function getOwnPosting(userId: string, id: string): Promise<OwnPostingRow | null> {
  return db.jobPosting.findFirst({ where: { id, employer: { ownerId: userId } }, include: WITH_EMPLOYER });
}

export const COMPANY_LOCKED_MESSAGE =
  "Tin này đã có hồ sơ ứng tuyển nên không đổi được tên công ty. Bạn đóng tin này và đăng tin mới với tên công ty khác.";

export const SERVICED_MESSAGE =
  "Tin đã mở tuyển hộ nên không xoá hay đổi tên công ty được (còn mức phí và lượt giới thiệu gắn với tin). Bạn đóng tin này và đăng tin mới.";

const shortId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

/** Slug nằm trên địa chỉ trang (và số liệu truy cập) nên bỏ email, số điện thoại người đăng gõ vào tên. */
const urlSafe = (text: string) => text.replace(/\S+@\S+/g, " ").replace(/\+?\d(?:[\s.()-]*\d){7,}/g, " ");

export async function ensureEmployer(ownerId: string, name: string) {
  const found = await db.employer.findUnique({ where: { ownerId_name: { ownerId, name } } });
  if (found) return found;
  const base = slugify(urlSafe(name)) || "cong-ty";
  const taken = await db.employer.findUnique({ where: { slug: base }, select: { id: true } });
  return db.employer.create({ data: { ownerId, name, slug: taken ? `${base}-${shortId()}` : base } });
}

/**
 * Lưu mã số thuế và tên pháp lý người đăng khai cho công ty. Khác với bản đã lưu thì doanh nghiệp phải được quản trị viên
 * xác minh lại (verifiedAt về null) - xác minh luôn gắn với đúng mã số thuế và tên pháp lý đã đối chiếu. Không khai gì
 * (tin không nhận hồ sơ qua sharejob.vn) thì giữ nguyên.
 */
async function syncEmployerIdentity(
  userId: string,
  employer: {
    id: string;
    taxCode: string | null;
    legalName: string | null;
    verifyStatus: EmployerStatus;
    businessType: BusinessType;
    idSubmittedAt: Date | null;
    idCheckedAt: Date | null;
    idHash: string | null;
  },
  input: Pick<JobPostingInput, "taxCode" | "legalName" | "businessType">,
) {
  const household = input.businessType === "HOUSEHOLD";
  const taxCode = household ? null : input.taxCode ? normalizeTaxCode(input.taxCode) : null;
  const legalName = input.legalName.trim();
  if (!taxCode && !legalName) return;
  // Hộ kinh doanh không có mã số thuế: số CCCD của chủ hộ chỉ nhập ở trang Xác minh doanh nghiệp, không bao giờ ở form này
  const nextTax = household ? null : (taxCode ?? employer.taxCode);
  const nextLegal = legalName || employer.legalName;
  const nextType = input.businessType;
  if (nextTax === employer.taxCode && nextLegal === employer.legalName && nextType === employer.businessType) return;
  const dropsHousehold = employer.businessType === "HOUSEHOLD" && !household;
  const hadIdData = employer.idSubmittedAt !== null || employer.idCheckedAt !== null || employer.idHash !== null;
  await db.employer.update({
    where: { id: employer.id },
    data: {
      businessType: nextType,
      taxCode: nextTax,
      legalName: nextLegal,
      // Rời khỏi "hộ kinh doanh": xoá mọi dữ liệu CCCD
      ...(dropsHousehold ? { idNumberEnc: null, idHash: null, idSubmittedAt: null, idCheckedAt: null } : {}),
      verifiedAt: null,
      verifiedById: null,
      verifyMethod: null,
      // Đã xác minh mà đổi thông tin thì vào lại hàng chờ; trạng thái khác giữ nguyên
      verifyStatus: statusAfterPostingIdentityChange(employer.verifyStatus),
    },
  });
  if (dropsHousehold && hadIdData) await recordConsent(userId, "HOUSEHOLD_ID", false, null, db, employer.id);
}

/**
 * Công ty không còn tin nào thì xoá luôn - không giữ dữ liệu thừa. Trừ công ty người đăng đã lưu ở trang "Xác minh doanh
 * nghiệp" (`profileSavedAt`) hoặc đã soạn trang giới thiệu (`profile`): hồ sơ đó có chủ đích và không gắn với tin (hết hạn lưu thì dọn theo `emptyEmployerWhere`).
 */
const dropEmptyEmployers = (ownerId: string) =>
  db.employer.deleteMany({ where: { ownerId, postings: { none: {} }, profileSavedAt: null, profile: null } });

/**
 * Tạo tin mới hoặc sửa tin của mình. Mọi lần lưu đều đưa tin về "Chờ duyệt" (kể cả tin đang hiển thị),
 * để không nội dung nào lên trang mà chưa qua người duyệt - đổi hay xoá logo cũng vậy.
 * `logo`: keep = giữ logo hiện có, set = thay bằng ảnh đã chuẩn hoá, remove = xoá logo.
 */
export async function savePosting(
  userId: string,
  input: JobPostingInput,
  id: string | undefined,
  maxPending: number,
  logo: LogoChange = { kind: "keep" },
  /** false = câu hỏi sàng lọc đang đóng: giữ nguyên câu hỏi đã lưu, không nhận câu mới */
  saveQuestions = true,
): Promise<{ id: string }> {
  const now = new Date();
  const existing = id ? await getOwnPosting(userId, id) : null;
  if (id && !existing) throw new ActionError("Không tìm thấy tin này.");
  if (existing?.status !== "PENDING") {
    const pending = await db.jobPosting.count({ where: { status: "PENDING", employer: { ownerId: userId } } });
    if (pending >= maxPending)
      throw new ActionError(`Bạn đang có ${pending} tin chờ duyệt. Đợi duyệt xong rồi gửi thêm nhé.`);
  }
  // Người nhận hồ sơ là "người đăng tin, nhân danh công ty này" (ứng viên đã đồng ý với đúng tên đó): tin đã có hồ sơ
  // còn hiệu lực thì không đổi tên công ty. Hồ sơ đã rút không tính vì không còn dữ liệu nào được chia sẻ.
  if (existing && existing.employer.name !== input.companyName) {
    // Mức phí và mốc trả là thoả thuận với đúng công ty này. Kiểm tra trước để tin tuyển hộ luôn báo cùng một câu: người
    // đăng không suy ra được có hồ sơ đang chờ sharejob.vn duyệt
    const serviced = await db.referralJob.findUnique({
      where: { postingId: existing.id },
      select: { postingId: true },
    });
    if (serviced) throw new ActionError(SERVICED_MESSAGE, { companyName: SERVICED_MESSAGE });
    const live = await db.jobApplication.count({ where: { postingId: existing.id, status: { not: "WITHDRAWN" } } });
    if (live > 0) throw new ActionError(COMPANY_LOCKED_MESSAGE, { companyName: COMPANY_LOCKED_MESSAGE });
  }
  const employer = await ensureEmployer(userId, input.companyName);
  await syncEmployerIdentity(userId, employer, input);
  // Đổi nơi làm việc thì toạ độ admin đã nhập không còn đúng
  const samePlace =
    existing && existing.address === input.address && existing.provinceSlugs.join() === input.provinceSlugs.join();
  const data = {
    employerId: employer.id,
    status: "PENDING" as const,
    title: input.title,
    companyWebsite: input.companyWebsite,
    headcount: input.headcount,
    salaryMin: input.negotiable ? null : input.salaryMin,
    salaryMax: input.negotiable ? null : input.salaryMax,
    fieldSlug: input.fieldSlug,
    provinceSlugs: input.provinceSlugs,
    address: input.address,
    level: input.level,
    type: input.type,
    experienceYears: input.experienceYears,
    requirements: input.requirements,
    description: input.description,
    benefits: input.benefits,
    workingTime: input.workingTime,
    skills: splitSkills(input.skills),
    sourceUrl: input.sourceUrl,
    aiAssisted: input.aiAssisted ?? false,
    ...(saveQuestions ? { screeningQuestions: input.screeningQuestions ?? [] } : {}),
    // Mọi tin nhận hồ sơ qua sharejob.vn. Email và đường dẫn nhận hồ sơ riêng (tin gửi trước 16/12/2026) bị xoá khi người đăng sửa tin
    applyEmailEnc: null,
    applyUrl: null,
    acceptApplications: true,
    lat: samePlace ? existing.lat : null,
    lng: samePlace ? existing.lng : null,
    confirmedAt: now,
    reviewedById: null,
    reviewedAt: null,
    rejectReason: null,
    publishedAt: null,
    deadline: null,
    // Mã phiên bản của logo trên đường dẫn ảnh: đổi logo thì đổi để trình duyệt tải lại
    ...(logo.kind === "set" ? { logoAt: now } : logo.kind === "remove" ? { logoAt: null } : {}),
  };
  const select = { id: true } as const;
  // Prisma nhận Bytes dạng Uint8Array: sao chép để không phụ thuộc kiểu Buffer của sharp
  const bytes = logo.kind === "set" ? new Uint8Array(logo.data) : null;
  let saved: { id: string };
  // Ghi lỗi thì công ty vừa tạo ở trên không còn tin nào: dọn luôn, đừng để lại công ty rỗng
  try {
    if (!existing) {
      saved = await db.jobPosting.create({
        data: {
          ...data,
          slug: `${slugify(urlSafe(`${input.title} ${input.companyName}`), 72) || "viec-lam"}-${shortId()}`,
          ...(bytes ? { logo: { create: { data: bytes } } } : {}),
        },
        select,
      });
    } else if (bytes) {
      saved = await db.jobPosting.update({
        where: { id: existing.id },
        data: { ...data, logo: { upsert: { create: { data: bytes }, update: { data: bytes } } } },
        select,
      });
    } else if (logo.kind === "remove") {
      [saved] = await db.$transaction([
        db.jobPosting.update({ where: { id: existing.id }, data, select }),
        db.jobPostingLogo.deleteMany({ where: { postingId: existing.id } }),
      ]);
    } else {
      saved = await db.jobPosting.update({ where: { id: existing.id }, data, select });
    }
  } catch (e) {
    await dropEmptyEmployers(userId).catch(() => {});
    throw e;
  }
  await dropEmptyEmployers(userId);
  return saved;
}

/**
 * Kéo dài hạn hiển thị của tin đang hiển thị (nội dung không đổi nên không cần duyệt lại). Có điều kiện theo hạn cũ
 * (`expectedDeadline`): hai lần bấm gần nhau, hoặc quản trị viên vừa gỡ tin, thì lần sau không ghi đè. Đặt lại dấu
 * "đã nhắc sắp hết hạn" để hạn mới được nhắc.
 */
export async function extendPosting(
  userId: string,
  id: string,
  expectedDeadline: Date,
  newDeadline: Date,
): Promise<void> {
  const res = await db.jobPosting.updateMany({
    where: { id, status: "PUBLISHED", deadline: expectedDeadline, employer: { ownerId: userId } },
    data: { deadline: newDeadline, expiryNoticeAt: null },
  });
  if (!res.count) throw new ActionError("Tin vừa thay đổi nên chưa gia hạn được. Bạn tải lại trang rồi thử lại.");
}

/** Ảnh logo đã chuẩn hoá của tin thuộc người này (để nhân bản tin mang theo logo); không có → null. */
export async function readOwnLogo(userId: string, postingId: string): Promise<Buffer | null> {
  const row = await db.jobPostingLogo.findFirst({
    where: { postingId, posting: { employer: { ownerId: userId } } },
    select: { data: true },
  });
  return row ? Buffer.from(row.data) : null;
}

export async function closePosting(userId: string, id: string): Promise<void> {
  const res = await db.jobPosting.updateMany({
    where: { id, employer: { ownerId: userId }, status: { in: ["PENDING", "PUBLISHED"] } },
    data: { status: "CLOSED" },
  });
  if (!res.count) throw new ActionError("Tin này không còn mở nên không cần đóng.");
}

export async function deletePosting(userId: string, id: string): Promise<void> {
  // Xoá tin là xoá theo cả thoả thuận phí và lượt giới thiệu nên tin đã mở tuyển hộ chỉ đóng được
  const res = await db.jobPosting.deleteMany({
    where: { id, employer: { ownerId: userId }, referralJob: { is: null } },
  });
  if (!res.count) {
    const kept = await db.jobPosting.count({ where: { id, employer: { ownerId: userId } } });
    throw new ActionError(kept ? SERVICED_MESSAGE : "Không tìm thấy tin này.");
  }
  await dropEmptyEmployers(userId);
}
