import "server-only";
import { db } from "@/lib/db";
import { ActionError } from "@/lib/action";
import { encryptOptional } from "@/lib/crypto";
import { slugify } from "@/lib/utils";
import { splitSkills, type JobPostingInput } from "@/lib/job-posting";
import type { FieldOption, Job, ProvinceOption } from "@/lib/jobboard";
import type { LogoChange } from "./logo";
import { postingToJob, type PostingRow } from "./map";

/**
 * Đọc/ghi tin tuyển dụng. Mọi hàm nhận `userId` chỉ chạm tin của chính người đó.
 * Người gọi chịu trách nhiệm kiểm tra đăng nhập và validate dữ liệu.
 */

const WITH_EMPLOYER = { employer: { select: { slug: true, name: true } } } as const;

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

export function listOwnPostings(userId: string): Promise<PostingRow[]> {
  return db.jobPosting.findMany({
    where: { employer: { ownerId: userId } },
    orderBy: { updatedAt: "desc" },
    include: WITH_EMPLOYER,
    take: 200,
  });
}

export function getOwnPosting(userId: string, id: string): Promise<PostingRow | null> {
  return db.jobPosting.findFirst({ where: { id, employer: { ownerId: userId } }, include: WITH_EMPLOYER });
}

const shortId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

/** Slug nằm trên địa chỉ trang (và số liệu truy cập) nên bỏ email, số điện thoại người đăng gõ vào tên. */
const urlSafe = (text: string) => text.replace(/\S+@\S+/g, " ").replace(/\+?\d(?:[\s.()-]*\d){7,}/g, " ");

async function ensureEmployer(ownerId: string, name: string) {
  const found = await db.employer.findUnique({ where: { ownerId_name: { ownerId, name } } });
  if (found) return found;
  const base = slugify(urlSafe(name)) || "cong-ty";
  const taken = await db.employer.findUnique({ where: { slug: base }, select: { id: true } });
  return db.employer.create({ data: { ownerId, name, slug: taken ? `${base}-${shortId()}` : base } });
}

/** Công ty không còn tin nào thì xoá luôn - không giữ dữ liệu thừa. */
const dropEmptyEmployers = (ownerId: string) => db.employer.deleteMany({ where: { ownerId, postings: { none: {} } } });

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
): Promise<{ id: string }> {
  const now = new Date();
  const existing = id ? await getOwnPosting(userId, id) : null;
  if (id && !existing) throw new ActionError("Không tìm thấy tin này.");
  if (existing?.status !== "PENDING") {
    const pending = await db.jobPosting.count({ where: { status: "PENDING", employer: { ownerId: userId } } });
    if (pending >= maxPending)
      throw new ActionError(`Bạn đang có ${pending} tin chờ duyệt. Đợi duyệt xong rồi gửi thêm nhé.`);
  }
  const employer = await ensureEmployer(userId, input.companyName);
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
    applyEmailEnc: encryptOptional(input.applyEmail || null),
    applyUrl: input.applyUrl || null,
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
  await dropEmptyEmployers(userId);
  return saved;
}

export async function closePosting(userId: string, id: string): Promise<void> {
  const res = await db.jobPosting.updateMany({
    where: { id, employer: { ownerId: userId }, status: { in: ["PENDING", "PUBLISHED"] } },
    data: { status: "CLOSED" },
  });
  if (!res.count) throw new ActionError("Tin này không còn mở nên không cần đóng.");
}

export async function deletePosting(userId: string, id: string): Promise<void> {
  const res = await db.jobPosting.deleteMany({ where: { id, employer: { ownerId: userId } } });
  if (!res.count) throw new ActionError("Không tìm thấy tin này.");
  await dropEmptyEmployers(userId);
}
