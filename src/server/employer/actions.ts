"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import {
  EMPLOYER_COMMIT_STALE_MESSAGE,
  EMPLOYER_DOCS_OUTDATED_MESSAGE,
  employerCommitmentText,
  employerProfileSchema,
  type EmployerProfileInput,
  type EmployerStatus,
} from "@/lib/employer-verify";
import { IDENTITY_CONSENT_STALE_MESSAGE, householdIdConsentText, identityClosedMessage } from "@/lib/identity-id";
import { assertUser } from "@/server/auth/session";
import { loadIdentityGate } from "@/server/identity/gate";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent } from "@/server/legal";
import { loadEmployerDocs } from "./docs";
import { deleteOwnEmployer, saveOwnEmployer, withdrawOwnHouseholdId } from "./repo";

/**
 * Thao tác của người đăng trên hồ sơ xác minh doanh nghiệp của chính họ. Mỗi hàm kiểm tra đăng nhập và vai trò trước;
 * người chưa chọn vai trò Doanh nghiệp (kể cả quản trị viên đang xem thử) không tạo hay sửa được hồ sơ.
 */

const idSchema = z.string().min(1).max(40);

async function assertEmployer() {
  const viewer = await assertUser();
  if (!viewer.roles.includes("EMPLOYER")) throw new ActionError("Bạn chưa có vai trò Doanh nghiệp.");
  return viewer;
}

function refresh(id?: string) {
  revalidatePath("/app/doanh-nghiep");
  revalidatePath("/app/doanh-nghiep/xac-minh");
  if (id) revalidatePath(`/app/doanh-nghiep/xac-minh/${id}`);
}

/**
 * Lưu hồ sơ (tạo mới khi không có `id`). `submit` = true là gửi xác minh: cần đủ thông tin và cả bốn cam kết, kèm mã
 * băm `commitHash` của nội dung cam kết mà người đăng đã đọc (khác bản hiện hành thì từ chối, như luồng khảo sát và ứng
 * tuyển). Chỉ nhận khi Chính sách bảo mật và Điều khoản đã công bố từ `EMPLOYER_MIN_DOC_VERSION`.
 */
export async function saveEmployerAction(
  input: EmployerProfileInput & { id?: string; commitHash?: string; idConsentHash?: string },
) {
  let message = "Đã lưu nháp hồ sơ.";
  const result = await runAction(async () => {
    const viewer = await assertEmployer();
    const { id, commitHash, idConsentHash, ...rest } = input;
    const profile = employerProfileSchema.parse(rest);
    const employerId = id === undefined ? undefined : idSchema.parse(id);
    const docs = await loadEmployerDocs();
    if (!docs.ok) throw new ActionError(EMPLOYER_DOCS_OUTDATED_MESSAGE);
    if (profile.submit && commitHash !== hashContent(employerCommitmentText()))
      throw new ActionError(EMPLOYER_COMMIT_STALE_MESSAGE);
    // Ngành và tỉnh/thành phải có trong danh mục (không nhận giá trị tự đặt)
    const catalog = await getJobCatalog();
    if (profile.fieldSlug && !catalog.fields.some((f) => f.slug === profile.fieldSlug))
      throw new ActionError("Ngành chưa hợp lệ.", { fieldSlug: "Chọn một ngành trong danh sách." });
    if (profile.provinceSlug && !catalog.provinces.some((p) => p.slug === profile.provinceSlug))
      throw new ActionError("Tỉnh/thành chưa hợp lệ.", { provinceSlug: "Chọn một tỉnh/thành trong danh sách." });
    // Hộ kinh doanh: chỉ nhận khi bước nhập số CCCD đang mở; gửi xác minh thì phải kèm mã băm đúng câu đồng ý hiện hành
    let householdHash: string | null = null;
    let householdGate: Awaited<ReturnType<typeof loadIdentityGate>> | null = null;
    if (profile.businessType === "HOUSEHOLD") {
      householdGate = await loadIdentityGate("household");
      if (!householdGate.open) throw new ActionError(identityClosedMessage(householdGate.reason));
      householdHash = hashContent(householdIdConsentText(householdGate.company, householdGate.maxDays));
      if (profile.submit && idConsentHash !== householdHash) throw new ActionError(IDENTITY_CONSENT_STALE_MESSAGE);
    }
    const idMaxDays = householdGate?.open ? householdGate.maxDays : undefined;
    const saved = await saveOwnEmployer(viewer.id, profile, employerId, docs.privacyVersion, householdHash, idMaxDays);
    if (profile.submit && saved.status === "PENDING")
      message = "Đã gửi xác minh. Chúng tôi sẽ báo kết quả qua email và ngay tại trang này.";
    else if (saved.status === "VERIFIED") message = "Đã lưu thay đổi.";
    refresh(saved.id);
    return { id: saved.id, status: saved.status as EmployerStatus };
  });
  if (result.ok) result.message = message;
  return result;
}

/**
 * Rút đồng ý về số CCCD của chủ hộ: xoá số và mã băm, thu hồi xác minh, ghi bản rút. Không phụ thuộc công tắc của quản
 * trị viên - rút đồng ý luôn làm được.
 */
export async function withdrawEmployerIdAction(input: { id: string }) {
  return runAction(async () => {
    const viewer = await assertEmployer();
    const id = idSchema.parse(input.id);
    await withdrawOwnHouseholdId(viewer.id, id);
    refresh(id);
  }, "Đã xoá số CCCD và rút đồng ý. Hồ sơ quay về bản nháp.");
}

/** Xoá doanh nghiệp của mình khi chưa có tin nào. */
export async function deleteEmployerAction(input: { id: string }) {
  return runAction(async () => {
    const viewer = await assertEmployer();
    const id = idSchema.parse(input.id);
    await deleteOwnEmployer(viewer.id, id);
    refresh();
  }, "Đã xoá doanh nghiệp.");
}
