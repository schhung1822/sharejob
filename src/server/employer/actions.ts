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
import { assertUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent } from "@/server/legal";
import { loadEmployerDocs } from "./docs";
import { deleteOwnEmployer, saveOwnEmployer } from "./repo";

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
export async function saveEmployerAction(input: EmployerProfileInput & { id?: string; commitHash?: string }) {
  let message = "Đã lưu nháp hồ sơ.";
  const result = await runAction(async () => {
    const viewer = await assertEmployer();
    const { id, commitHash, ...rest } = input;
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
    const saved = await saveOwnEmployer(viewer.id, profile, employerId, docs.privacyVersion);
    if (profile.submit && saved.status === "PENDING")
      message = "Đã gửi xác minh. Chúng tôi sẽ báo kết quả qua email và ngay tại trang này.";
    else if (saved.status === "VERIFIED") message = "Đã lưu thay đổi.";
    refresh(saved.id);
    return { id: saved.id, status: saved.status as EmployerStatus };
  });
  if (result.ok) result.message = message;
  return result;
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
