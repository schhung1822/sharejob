import "server-only";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { decryptOptional, encryptOptional } from "@/lib/crypto";
import {
  EMPLOYER_RESUBMIT_MESSAGE,
  employerCommitmentText,
  normalizeVnPhone,
  statusAfterEdit,
  type EmployerContact,
  type EmployerProfile,
  type EmployerStatus,
} from "@/lib/employer-verify";
import { normalizeTaxCode } from "@/lib/job-posting";
import { hashContent, recordConsent } from "@/server/legal";
import { ensureEmployer } from "@/server/jobposting/repo";

/**
 * Đọc/ghi hồ sơ xác minh doanh nghiệp của chính người đăng. Mọi hàm nhận `userId` chỉ chạm công ty của người đó.
 * Người gọi (server action) chịu trách nhiệm kiểm tra đăng nhập, vai trò và validate dữ liệu.
 * Thông tin người liên hệ và địa chỉ trụ sở lưu mã hoá cấp trường (AES-256-GCM).
 */

/** Số doanh nghiệp tối đa của một tài khoản - chặn tạo hàng loạt. */
export const MAX_EMPLOYERS_PER_OWNER = 10;

export type OwnEmployerCard = {
  id: string;
  name: string;
  taxCode: string | null;
  status: EmployerStatus;
  verifyNote: string | null;
  submittedAt: Date | null;
  verifiedAt: Date | null;
  postings: number;
};

export async function listOwnEmployerCards(userId: string): Promise<OwnEmployerCard[]> {
  const rows = await db.employer.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      taxCode: true,
      verifyStatus: true,
      verifyNote: true,
      submittedAt: true,
      verifiedAt: true,
      _count: { select: { postings: true } },
    },
    take: MAX_EMPLOYERS_PER_OWNER + 40,
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    taxCode: r.taxCode,
    status: r.verifyStatus,
    verifyNote: r.verifyNote,
    submittedAt: r.submittedAt,
    verifiedAt: r.verifiedAt,
    postings: r._count.postings,
  }));
}

export type OwnEmployerForm = {
  id: string;
  status: EmployerStatus;
  verifyNote: string | null;
  verifiedAt: Date | null;
  submittedAt: Date | null;
  postings: number;
  values: {
    companyName: string;
    legalName: string;
    taxCode: string;
    hqAddress: string;
    website: string;
    fieldSlug: string;
    sizeBand: string;
    provinceSlug: string;
    contactName: string;
    contactTitle: string;
    contactEmail: string;
    contactPhone: string;
  };
};

/** Giải mã người liên hệ; dữ liệu hỏng thì coi như chưa có (không làm hỏng cả trang). */
export function readContact(enc: string | null): EmployerContact | null {
  try {
    const plain = decryptOptional(enc);
    if (!plain) return null;
    const v = JSON.parse(plain) as Partial<EmployerContact>;
    return {
      name: typeof v.name === "string" ? v.name : "",
      title: typeof v.title === "string" ? v.title : "",
      email: typeof v.email === "string" ? v.email : "",
      phone: typeof v.phone === "string" ? v.phone : "",
    };
  } catch {
    return null;
  }
}

export async function getOwnEmployerForm(userId: string, id: string): Promise<OwnEmployerForm | null> {
  const e = await db.employer.findFirst({
    where: { id, ownerId: userId },
    include: { _count: { select: { postings: true } } },
  });
  if (!e) return null;
  const contact = readContact(e.contactEnc);
  return {
    id: e.id,
    status: e.verifyStatus,
    verifyNote: e.verifyNote,
    verifiedAt: e.verifiedAt,
    submittedAt: e.submittedAt,
    postings: e._count.postings,
    values: {
      companyName: e.name,
      legalName: e.legalName ?? "",
      taxCode: e.taxCode ?? "",
      hqAddress: decryptOptional(e.hqAddressEnc) ?? "",
      website: e.website ?? "",
      fieldSlug: e.fieldSlug ?? "",
      sizeBand: e.sizeBand ?? "",
      provinceSlug: e.provinceSlug ?? "",
      contactName: contact?.name ?? "",
      contactTitle: contact?.title ?? "",
      contactEmail: contact?.email ?? "",
      contactPhone: contact?.phone ?? "",
    },
  };
}

/**
 * Lưu hồ sơ (tạo mới khi không có `id`). `input.submit` = gửi xác minh: ghi nhận cam kết (`ConsentRecord`
 * `EMPLOYER_COMMITMENT`, kèm mã băm nội dung cam kết và phiên bản Chính sách bảo mật) trong cùng giao dịch với việc đổi
 * trạng thái. Tên công ty không đổi sau khi tạo (tin đăng và hồ sơ ứng tuyển đã gắn với đúng tên đó).
 */
export async function saveOwnEmployer(
  userId: string,
  input: EmployerProfile,
  id: string | undefined,
  privacyVersion: string,
): Promise<{ id: string; status: EmployerStatus }> {
  const taxCode = input.taxCode ? normalizeTaxCode(input.taxCode) : null;
  const legalName = input.legalName || null;
  const hasContact = Boolean(input.contactName || input.contactTitle || input.contactEmail || input.contactPhone);
  const contact: EmployerContact | null = hasContact
    ? {
        name: input.contactName,
        title: input.contactTitle,
        email: input.contactEmail.toLowerCase(),
        phone: input.contactPhone ? normalizeVnPhone(input.contactPhone) : "",
      }
    : null;
  const now = new Date();

  let employer: {
    id: string;
    name: string;
    taxCode: string | null;
    legalName: string | null;
    verifyStatus: EmployerStatus;
  };
  if (id) {
    const found = await db.employer.findFirst({ where: { id, ownerId: userId } });
    if (!found) throw new ActionError("Không tìm thấy doanh nghiệp này.");
    if (found.name !== input.companyName)
      throw new ActionError("Tên công ty không đổi được sau khi tạo. Muốn dùng tên khác, bạn thêm doanh nghiệp mới.", {
        companyName: "Tên công ty không đổi được sau khi tạo.",
      });
    employer = found;
  } else {
    const dup = await db.employer.findUnique({
      where: { ownerId_name: { ownerId: userId, name: input.companyName } },
      select: { id: true },
    });
    if (dup)
      throw new ActionError("Bạn đã có doanh nghiệp tên này. Bạn mở doanh nghiệp đó để sửa.", {
        companyName: "Bạn đã có doanh nghiệp tên này.",
      });
    const count = await db.employer.count({ where: { ownerId: userId } });
    if (count >= MAX_EMPLOYERS_PER_OWNER)
      throw new ActionError(`Mỗi tài khoản có tối đa ${MAX_EMPLOYERS_PER_OWNER} doanh nghiệp.`);
    employer = await ensureEmployer(userId, input.companyName);
  }

  const identityChanged = employer.taxCode !== taxCode || employer.legalName !== legalName;
  const next = statusAfterEdit(employer.verifyStatus, { identityChanged, submit: input.submit });
  if (!next.ok) throw new ActionError(EMPLOYER_RESUBMIT_MESSAGE);

  await db.$transaction(async (tx) => {
    await tx.employer.update({
      where: { id: employer.id },
      data: {
        taxCode,
        legalName,
        website: input.website || null,
        fieldSlug: input.fieldSlug || null,
        sizeBand: input.sizeBand || null,
        provinceSlug: input.provinceSlug || null,
        hqAddressEnc: encryptOptional(input.hqAddress || null),
        contactEnc: contact ? encryptOptional(JSON.stringify(contact)) : null,
        profileSavedAt: now,
        verifyStatus: next.status,
        ...(next.resetVerification
          ? { verifiedAt: null, verifiedById: null, verifyMethod: null, reviewedAt: null }
          : {}),
        ...(next.submitted ? { submittedAt: now, verifyNote: null } : {}),
      },
    });
    // Mỗi lần bấm Gửi xác minh là một lần cam kết mới (kể cả doanh nghiệp đã xác minh chỉ sửa thông tin hiển thị)
    if (input.submit)
      await recordConsent(
        userId,
        "EMPLOYER_COMMITMENT",
        true,
        { version: privacyVersion, contentHash: hashContent(employerCommitmentText()) },
        tx,
        employer.id,
      );
  });
  return { id: employer.id, status: next.status };
}

/**
 * Xoá doanh nghiệp của mình khi chưa có tin nào (còn tin thì đóng hoặc xoá tin trước). Hồ sơ đã từng gửi xác minh thì ghi
 * thêm một bản ghi rút cam kết (`granted = false`, cùng `refId`) để bằng chứng cam kết không dừng ở "đã đồng ý".
 */
export async function deleteOwnEmployer(userId: string, id: string): Promise<void> {
  const before = await db.employer.findFirst({ where: { id, ownerId: userId }, select: { submittedAt: true } });
  const res = await db.employer.deleteMany({ where: { id, ownerId: userId, postings: { none: {} } } });
  if (res.count) {
    if (before?.submittedAt) await recordConsent(userId, "EMPLOYER_COMMITMENT", false, null, db, id);
    return;
  }
  const exists = await db.employer.count({ where: { id, ownerId: userId } });
  throw new ActionError(
    exists
      ? "Doanh nghiệp này còn tin tuyển dụng. Bạn xoá các tin trước rồi xoá doanh nghiệp."
      : "Không tìm thấy doanh nghiệp này.",
  );
}
