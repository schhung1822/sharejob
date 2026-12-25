"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import {
  COMPANY_CONSENT_STALE,
  COMPANY_IMAGE_KINDS,
  COMPANY_IMAGE_MAX_UPLOAD,
  COMPANY_IMAGE_TOO_BIG,
  companyContentSchema,
  companyPageConsentText,
  submitProblems,
} from "@/lib/company-page";
import { RECONSENT_MESSAGE } from "@/lib/job-application";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent, needsReconsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { loadCompanyPageGate } from "./gate";
import { normalizeCompanyImage } from "./image";
import { addCompanyImage, deleteCompanyPage, saveCompanyPage, startCompany, unpublishCompanyPage } from "./repo";

/** Thao tác của doanh nghiệp trên trang giới thiệu của chính công ty mình. */

const idSchema = z.string().regex(/^[a-z0-9]{10,40}$/);
const nameSchema = z
  .string()
  .trim()
  .min(2, "Nhập tên công ty.")
  .max(120, "Tối đa 120 ký tự.")
  .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE);
/** Chống tải ảnh dồn dập: mỗi ảnh phải giải mã và mã hoá lại. */
const UPLOADS_PER_DAY = 120;

async function assertOpen() {
  const viewer = await assertUser();
  const gate = await loadCompanyPageGate();
  if (!gate.enabled) throw new ActionError("Trang giới thiệu công ty đang tạm đóng. Bạn quay lại sau nhé.");
  return { viewer, gate };
}

function refresh(employerId: string, slug?: string) {
  revalidatePath("/app/doanh-nghiep");
  revalidatePath("/app/doanh-nghiep/trang-cong-ty");
  revalidatePath(`/app/doanh-nghiep/trang-cong-ty/${employerId}`);
  revalidatePath("/admin/trang-cong-ty");
  if (slug) revalidatePath(`/cong-ty/${slug}`);
}

export async function startCompanyPageAction(name: string) {
  return runAction(async () => {
    const { viewer } = await assertOpen();
    if (!viewer.roles.includes("EMPLOYER"))
      throw new ActionError("Chỉ tài khoản doanh nghiệp tạo được trang giới thiệu công ty.");
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Nhập tên công ty.";
      throw new ActionError(message, { companyName: message });
    }
    const id = await startCompany(viewer.id, parsed.data);
    refresh(id);
    return { id };
  }, "Đã tạo trang. Bạn điền tiếp nội dung nhé.");
}

/** `file` = ảnh, `kind` = LOGO | COVER | PHOTO, `employerId`. Trả mã ảnh; ảnh chỉ vào trang khi người dùng lưu. */
export async function uploadCompanyImageAction(fd: FormData) {
  return runAction(async () => {
    const { viewer, gate } = await assertOpen();
    // Ảnh có thể có người: chỉ nhận khi Chính sách bảo mật đã công bố có nêu loại dữ liệu này
    if (!gate.canSubmit) throw new ActionError("Chưa mở tải ảnh. Bạn soạn phần chữ trước, khi mở thì thêm ảnh nhé.");
    const employerId = idSchema.parse(fd.get("employerId"));
    const kind = z.enum(COMPANY_IMAGE_KINDS).parse(fd.get("kind"));
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new ActionError("Bạn chưa chọn ảnh.");
    if (file.size > COMPANY_IMAGE_MAX_UPLOAD) throw new ActionError(COMPANY_IMAGE_TOO_BIG);
    const rate = await hitRateLimit(`company-image:${viewer.id}`, "day", UPLOADS_PER_DAY, { refundOnReject: true });
    if (!rate.ok) throw new ActionError("Bạn đã tải nhiều ảnh trong hôm nay. Mai bạn tải tiếp nhé.");
    const image = await normalizeCompanyImage(new Uint8Array(await file.arrayBuffer()), kind);
    return { id: await addCompanyImage(viewer.id, employerId, kind, image) };
  }, "Đã tải ảnh.");
}

const saveSchema = z.object({
  employerId: idSchema,
  submit: z.boolean(),
  confirmed: z.boolean().default(false),
  publicConsent: z.boolean().default(false),
  /** Mã băm của câu cam kết mà người dùng đã đọc trên form */
  consentHash: z.string().max(100).default(""),
  content: z.unknown(),
});

export async function saveCompanyPageAction(input: z.input<typeof saveSchema>) {
  let submitted = false;
  const result = await runAction(async () => {
    const { viewer, gate } = await assertOpen();
    const v = saveSchema.parse(input);
    const content = companyContentSchema.parse(v.content);
    if (content.photos.length > gate.maxPhotos)
      throw new ActionError(`Trang có tối đa ${gate.maxPhotos} ảnh.`, { photos: `Tối đa ${gate.maxPhotos} ảnh.` });
    const catalog = await getJobCatalog();
    if (content.fieldSlug && !catalog.fields.some((f) => f.slug === content.fieldSlug))
      throw new ActionError("Lĩnh vực này không còn trong danh mục.", { fieldSlug: "Chọn lại lĩnh vực." });
    if (!content.provinceSlugs.every((s) => catalog.provinces.some((p) => p.slug === s)))
      throw new ActionError("Có nơi làm việc không còn trong danh mục.", { provinceSlugs: "Chọn lại nơi làm việc." });
    if (v.submit) {
      if (!gate.canSubmit || !gate.privacyVersion)
        throw new ActionError("Chưa mở gửi duyệt trang công ty. Bạn lưu nháp, khi mở thì gửi nhé.");
      const problems: Record<string, string> = submitProblems(content, gate.aboutMin);
      if (!v.confirmed) problems.confirmed = "Bạn cần xác nhận trước khi gửi.";
      if (!v.publicConsent) problems.publicConsent = "Bạn cần đồng ý hiển thị công khai thì trang mới đăng được.";
      const first = Object.values(problems)[0];
      if (first) throw new ActionError(first, problems);
      if (v.consentHash !== hashContent(companyPageConsentText())) throw new ActionError(COMPANY_CONSENT_STALE);
      if ((await needsReconsent(viewer.id)).length) throw new ActionError(RECONSENT_MESSAGE);
    }
    const employer = await saveCompanyPage(
      viewer.id,
      v.employerId,
      content,
      v.submit && gate.privacyVersion ? { privacyVersion: gate.privacyVersion } : null,
    );
    submitted = v.submit;
    if (v.submit)
      await audit({
        actorId: viewer.id,
        action: "companypage.submit",
        targetType: "employer",
        targetId: v.employerId,
        meta: { photos: content.photos.length, termsVersion: gate.termsVersion },
      });
    refresh(v.employerId, employer.slug);
  });
  return result.ok
    ? { ...result, message: submitted ? "Đã gửi duyệt. Trang hiển thị sau khi được duyệt." : "Đã lưu nháp." }
    : result;
}

/** Ngừng hiển thị và xoá luôn làm được, kể cả khi tính năng đang đóng: rút đồng ý không phụ thuộc công tắc. */
export async function unpublishCompanyPageAction(employerId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const id = idSchema.parse(employerId);
    const employer = await unpublishCompanyPage(viewer.id, id);
    await audit({ actorId: viewer.id, action: "companypage.unpublish", targetType: "employer", targetId: id });
    refresh(id, employer.slug);
  }, "Đã ngừng hiển thị trang.");
}

export async function deleteCompanyPageAction(employerId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const id = idSchema.parse(employerId);
    const employer = await deleteCompanyPage(viewer.id, id);
    await audit({ actorId: viewer.id, action: "companypage.delete", targetType: "employer", targetId: id });
    refresh(id, employer.slug);
  }, "Đã xoá trang giới thiệu.");
}
