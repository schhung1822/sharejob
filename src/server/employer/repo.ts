import "server-only";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { decryptOptional, encryptOptional } from "@/lib/crypto";
import {
  EMPLOYER_RESUBMIT_MESSAGE,
  MAX_EMPLOYERS_PER_OWNER,
  employerCommitmentText,
  normalizeVnPhone,
  statusAfterEdit,
  type EmployerContact,
  type EmployerProfile,
  type EmployerStatus,
} from "@/lib/employer-verify";
import { normalizeIdNumber, type BusinessType } from "@/lib/identity-id";
import { normalizeTaxCode } from "@/lib/job-posting";
import { idNumberHash } from "@/server/identity/hash";
import { hashContent, recordConsent } from "@/server/legal";
import { ensureEmployer } from "@/server/jobposting/repo";

/**
 * Đọc/ghi hồ sơ xác minh doanh nghiệp của chính người đăng. Mọi hàm nhận `userId` chỉ chạm công ty của người đó.
 * Người gọi (server action) chịu trách nhiệm kiểm tra đăng nhập, vai trò và validate dữ liệu.
 * Thông tin người liên hệ và địa chỉ trụ sở lưu mã hoá cấp trường (AES-256-GCM).
 */

/** Số doanh nghiệp tối đa của một tài khoản - chặn tạo hàng loạt. */
export { MAX_EMPLOYERS_PER_OWNER };

export type OwnEmployerCard = {
  id: string;
  name: string;
  businessType: BusinessType;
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
      businessType: true,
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
    businessType: r.businessType,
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
  /** Số CCCD của chủ hộ đang được lưu chờ xử lý (chỉ cờ, KHÔNG BAO GIỜ trả số về trình duyệt) */
  idStored: boolean;
  /** Số CCCD đã được đối chiếu và xoá (còn dấu vết "đã đối chiếu") */
  idChecked: boolean;
  /** Hồ sơ còn giữ dữ liệu CCCD nào (số hoặc mã băm): còn thì người đăng rút đồng ý và xoá được */
  idHeld: boolean;
  values: {
    businessType: BusinessType;
    /** Luôn rỗng: số CCCD không bao giờ được gửi lại cho người nhập */
    idNumber: string;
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
      // Chỉ có ở doanh nghiệp được đăng tin hộ (quản trị viên ghi bằng chứng đồng ý)
      ...(typeof v.consent?.ref === "string" ? { consent: v.consent } : {}),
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
    idStored: e.idNumberEnc !== null,
    idChecked: e.idCheckedAt !== null,
    idHeld: e.idNumberEnc !== null || e.idHash !== null || e.idSubmittedAt !== null,
    values: {
      businessType: e.businessType,
      idNumber: "",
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
  /** Mã băm câu đồng ý lưu số CCCD (chỉ có khi bước hộ kinh doanh đang mở); nơi gọi đã đối chiếu với bản hiện hành */
  householdConsentHash: string | null = null,
  /** Số ngày tối đa lưu số CCCD người dùng đã đọc trong câu đồng ý: ghi thành hạn xoá của số (idExpiresAt) */
  idMaxDays = 30,
): Promise<{ id: string; status: EmployerStatus }> {
  const household = input.businessType === "HOUSEHOLD";
  if (household && !householdConsentHash)
    throw new ActionError("Xác minh hộ kinh doanh chưa mở. Bạn quay lại sau nhé.");
  // Hộ kinh doanh không có mã số thuế doanh nghiệp: số CCCD không bao giờ vào cột taxCode
  const taxCode = household ? null : input.taxCode ? normalizeTaxCode(input.taxCode) : null;
  // Chỉ lấy số khi gửi xác minh (đã tích đồng ý): bản nháp bỏ qua ô số, không chuẩn hoá, không băm
  const enteredId = household && input.submit && input.idNumber ? normalizeIdNumber(input.idNumber) : null;
  const enteredHash = enteredId ? idNumberHash(enteredId) : null;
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
    businessType: BusinessType;
    idNumberEnc: string | null;
    idHash: string | null;
    idSubmittedAt: Date | null;
    idCheckedAt: Date | null;
    idExpiresAt: Date | null;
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

  // Xác minh gắn với đúng thông tin đã đối chiếu: doanh nghiệp = mã số thuế + tên pháp lý; hộ kinh doanh = tên hộ + số
  // CCCD của chủ hộ (so bằng mã băm - số đã xoá sau khi xử lý). Đổi loại hình cũng là đổi danh tính.
  const typeChanged = employer.businessType !== input.businessType;
  const idChanged = enteredHash !== null && enteredHash !== employer.idHash;
  const identityChanged =
    typeChanged || employer.legalName !== legalName || (household ? idChanged : employer.taxCode !== taxCode);
  const next = statusAfterEdit(employer.verifyStatus, { identityChanged, submit: input.submit });
  if (!next.ok) throw new ActionError(EMPLOYER_RESUBMIT_MESSAGE);
  // Gửi xác minh hộ kinh doanh cần có số CCCD để đối chiếu: vừa nhập, hoặc còn đang lưu từ lần gửi trước (chưa xử lý, chưa
  // hết hạn). Số chỉ được lưu khi gửi, không lưu ở bản nháp.
  const keepsNumber = household && !typeChanged && employer.idNumberEnc !== null;
  if (household && next.submitted && !enteredId && !keepsNumber)
    throw new ActionError(
      employer.idCheckedAt || employer.idSubmittedAt
        ? "Số CCCD không còn được lưu (đã xoá sau khi xử lý hoặc quá hạn lưu). Bạn nhập lại số khi gửi xác minh."
        : "Nhập số CCCD của chủ hộ để quản trị viên đối chiếu.",
      { idNumber: "Nhập số CCCD của chủ hộ." },
    );
  const storeNumber = household && next.submitted && enteredId !== null;
  // Rời khỏi "hộ kinh doanh": xoá mọi dữ liệu CCCD (số, mã băm, dấu vết) và ghi rút đồng ý
  const dropsHousehold = employer.businessType === "HOUSEHOLD" && !household;
  const hadIdData = employer.idSubmittedAt !== null || employer.idCheckedAt !== null || employer.idHash !== null;

  await db.$transaction(async (tx) => {
    await tx.employer.update({
      where: { id: employer.id },
      data: {
        businessType: input.businessType,
        taxCode,
        legalName,
        ...(storeNumber
          ? {
              idNumberEnc: encryptOptional(enteredId),
              idHash: enteredHash,
              idSubmittedAt: now,
              idCheckedAt: null,
              idExpiresAt: new Date(now.getTime() + idMaxDays * 86_400_000),
            }
          : dropsHousehold
            ? { idNumberEnc: null, idHash: null, idSubmittedAt: null, idCheckedAt: null, idExpiresAt: null }
            : {}),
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
    // Đồng ý riêng cho việc lưu số CCCD của chủ hộ: mỗi lần gửi xác minh là một lần đồng ý mới
    if (input.submit && household && next.submitted && householdConsentHash)
      await recordConsent(
        userId,
        "HOUSEHOLD_ID",
        true,
        { version: privacyVersion, contentHash: householdConsentHash },
        tx,
        employer.id,
      );
    if (dropsHousehold && hadIdData) await recordConsent(userId, "HOUSEHOLD_ID", false, null, tx, employer.id);
  });
  return { id: employer.id, status: next.status };
}

/**
 * Xoá doanh nghiệp của mình khi chưa có tin nào (còn tin thì đóng hoặc xoá tin trước). Hồ sơ đã từng gửi xác minh thì ghi
 * thêm một bản ghi rút cam kết (`granted = false`, cùng `refId`) để bằng chứng cam kết không dừng ở "đã đồng ý".
 */
export async function deleteOwnEmployer(userId: string, id: string): Promise<void> {
  // Xoá và ghi bản rút trong cùng một giao dịch: không có trường hợp dữ liệu đã xoá mà bằng chứng rút đồng ý chưa ghi
  const deleted = await db.$transaction(async (tx) => {
    const before = await tx.employer.findFirst({
      where: { id, ownerId: userId },
      select: {
        submittedAt: true,
        idSubmittedAt: true,
        idCheckedAt: true,
        idHash: true,
        profile: { select: { submittedAt: true } },
      },
    });
    const res = await tx.employer.deleteMany({ where: { id, ownerId: userId, postings: { none: {} } } });
    if (!res.count) return false;
    if (before?.submittedAt) await recordConsent(userId, "EMPLOYER_COMMITMENT", false, null, tx, id);
    // Trang giới thiệu công khai (chữ và ảnh) xoá theo công ty
    if (before?.profile?.submittedAt) await recordConsent(userId, "COMPANY_PAGE_PUBLIC", false, null, tx, id);
    // Số CCCD của chủ hộ (nếu có) đã xoá cùng hồ sơ: ghi rút đồng ý để bằng chứng không dừng ở "đã đồng ý"
    if (before?.idSubmittedAt || before?.idCheckedAt || before?.idHash)
      await recordConsent(userId, "HOUSEHOLD_ID", false, null, tx, id);
    return true;
  });
  if (deleted) return;
  const exists = await db.employer.count({ where: { id, ownerId: userId } });
  throw new ActionError(
    exists
      ? "Doanh nghiệp này còn tin tuyển dụng. Bạn xoá các tin trước rồi xoá doanh nghiệp."
      : "Không tìm thấy doanh nghiệp này.",
  );
}

/**
 * Người đăng rút đồng ý xử lý số CCCD của chủ hộ: xoá số, mã băm và mọi mốc thời gian liên quan, ghi bản rút đồng ý,
 * và đưa hồ sơ về bản nháp (xác minh dựa trên số đã xoá nên không còn giá trị). Luôn làm được, kể cả khi bước nhập
 * số CCCD đã đóng, vì rút đồng ý không được phụ thuộc công tắc của quản trị viên.
 */
export async function withdrawOwnHouseholdId(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const e = await tx.employer.findFirst({
      where: { id, ownerId: userId },
      select: { businessType: true, idNumberEnc: true, idHash: true, idSubmittedAt: true, idCheckedAt: true },
    });
    if (!e) throw new ActionError("Không tìm thấy doanh nghiệp này.");
    const held = e.idNumberEnc !== null || e.idHash !== null || e.idSubmittedAt !== null || e.idCheckedAt !== null;
    if (!held) throw new ActionError("Hồ sơ này không còn lưu số CCCD nào.");
    await tx.employer.update({
      where: { id },
      data: {
        idNumberEnc: null,
        idHash: null,
        idSubmittedAt: null,
        idCheckedAt: null,
        idExpiresAt: null,
        // Xác minh hộ kinh doanh dựa vào số vừa xoá: thu hồi và quay về nháp để nhập lại nếu muốn xác minh tiếp
        verifiedAt: null,
        verifiedById: null,
        verifyMethod: null,
        reviewedAt: null,
        verifyStatus: "DRAFT",
      },
    });
    await recordConsent(userId, "HOUSEHOLD_ID", false, null, tx, id);
  });
}
