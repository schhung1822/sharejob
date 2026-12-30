"use server";

import { ActionError, runAction } from "@/lib/action";
import { assertUser } from "@/server/auth/session";
import { CV_IMPORT_MAX_IMAGES } from "@/lib/cv-import";
import { importCvFiles, isCvImage, type CvImportResult } from "./import";
import { loadCvImportGate } from "./import-gate";
import { assertFileReadQuota, assertImageReadQuota } from "./upload-quota";

/**
 * Đọc tệp CV (FormData `files`) thành bản nháp hồ sơ cho chính người tải lên. Không lưu tệp, chữ hay bản nháp, không ghi
 * log nội dung, không gửi gì cho nhà cung cấp AI: ứng viên xem lại trên form rồi tự bấm Lưu hồ sơ.
 */
export async function importCvFileAction(formData: FormData) {
  return runAction<CvImportResult>(async () => {
    const viewer = await assertUser();
    const gate = await loadCvImportGate();
    if (!gate.open) throw new ActionError("Chức năng điền hồ sơ từ tệp CV chưa mở.");
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new ActionError("Bạn chọn tệp CV trước nhé.");
    if (files.length > CV_IMPORT_MAX_IMAGES)
      throw new ActionError(`Mỗi lần đọc tối đa ${CV_IMPORT_MAX_IMAGES} ảnh, hoặc một tệp PDF / Word.`);
    await assertFileReadQuota(viewer.id);
    // Nhận dạng chữ trong ảnh tốn CPU hơn nhiều so với đọc PDF / Word: có thêm hạn mức tính theo SỐ ẢNH
    const images = files.filter(isCvImage).length;
    if (images) await assertImageReadQuota(viewer.id, images);
    return importCvFiles(viewer.id, files, { allowImages: gate.images, rules: gate.rules });
  });
}
