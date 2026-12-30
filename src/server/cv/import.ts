import "server-only";
import { ActionError } from "@/lib/action";
import { classifyCandidate, suggestFields, type Classification, type ClassifyRules } from "@/lib/cv-classify";
import {
  CV_IMPORT_MAX_IMAGES,
  draftCounts,
  draftIsEmpty,
  toProfileDraft,
  type DraftNote,
  type ProfileDraft,
} from "@/lib/cv-import";
import { parseCvText } from "@/lib/cv-parse";
import { db } from "@/lib/db";
import { yearsOfExperience } from "@/server/profile/schema";
import { ocrImages } from "./jd-ocr";
import { readCvForReview } from "./upload";

/**
 * Đọc tệp CV ứng viên tải lên thành BẢN NHÁP hồ sơ để chính ứng viên kiểm tra rồi lưu (đặc tả F-401).
 * Chạy hoàn toàn trên máy chủ bằng quy tắc: KHÔNG gọi AI, không gửi tệp hay chữ của tệp đi đâu, không lưu tệp, chữ hay
 * bản nháp, không ghi log nội dung. Module này không được import từ src/server/ai.
 */

export type CvImportResult = {
  draft: ProfileDraft;
  counts: Array<{ label: string; count: number }>;
  notes: DraftNote[];
  source: "pdf" | "docx" | "image";
  /** Độ tin cậy nhận dạng chữ (0-100) khi đọc từ ảnh */
  ocrConfidence: number | null;
  /** Nhãn ước lượng từ bản nháp, chỉ để ứng viên xem trước; nhãn thật tính lại khi lưu hồ sơ */
  preview: Pick<Classification, "level" | "segment" | "years">;
  droppedIdNumber: boolean;
  skippedReferences: boolean;
};

const CV_OCR_MESSAGES = {
  none: "Bạn chọn tệp CV trước nhé.",
  max: CV_IMPORT_MAX_IMAGES,
  unreadable: "Không đọc được ảnh. Bạn thử ảnh PNG hoặc JPG khác nhé.",
  empty: "Không nhận ra chữ trong ảnh. Bạn chụp rõ nét, đủ sáng hơn, hoặc tải tệp PDF / Word nhé.",
  busy: "Hệ thống đang đọc nhiều ảnh. Bạn thử lại sau ít phút, hoặc tải tệp PDF / Word nhé.",
};

/** Chỉ nhận PNG, JPG, WebP như giao diện ghi (bộ đọc ảnh JD còn nhận vài loại khác, ở đây không mở rộng). */
const CV_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const isCvImage = (f: File) =>
  CV_IMAGE_TYPES.includes(f.type) || (!f.type && /\.(png|jpe?g|webp)$/i.test(f.name));
const isImage = isCvImage;

/** Chữ của tệp: một tệp PDF / Word, hoặc tối đa `CV_IMPORT_MAX_IMAGES` ảnh chụp các trang (khi được phép). */
async function readText(
  files: File[],
  allowImages: boolean,
): Promise<{ text: string; source: CvImportResult["source"]; confidence: number | null }> {
  if (!files.length) throw new ActionError("Bạn chọn tệp CV trước nhé.");
  if (files.every(isImage)) {
    if (!allowImages) throw new ActionError("Chưa nhận ảnh chụp CV. Bạn tải tệp PDF hoặc Word (.docx) nhé.");
    const r = await ocrImages(files, CV_OCR_MESSAGES);
    // Cùng giới hạn độ dài với chữ đọc từ tệp (xem tidy ở ./upload.ts)
    return { text: r.text.slice(0, 60_000), source: "image", confidence: r.confidence };
  }
  if (files.length > 1) throw new ActionError("Mỗi lần đọc một tệp PDF hoặc Word. Ảnh chụp thì chọn được nhiều trang.");
  const file = files[0];
  const { text } = await readCvForReview(file);
  return { text, source: file.name.toLowerCase().endsWith(".docx") ? "docx" : "pdf", confidence: null };
}

export async function importCvFiles(
  userId: string,
  files: File[],
  opts: { allowImages: boolean; rules: ClassifyRules },
): Promise<CvImportResult> {
  const { text, source, confidence } = await readText(files, opts.allowImages);
  const [provinces, schools, fields] = await Promise.all([
    db.province.findMany({ where: { isActive: true, isRemote: false }, select: { name: true, aliases: true } }),
    db.school.findMany({
      where: { OR: [{ status: "ACTIVE" }, { status: "PENDING", suggestedBy: userId }] },
      select: { id: true, name: true, shortName: true },
    }),
    db.fieldCategory.findMany({ where: { status: "ACTIVE" }, select: { id: true, name: true, keywords: true } }),
  ]);
  const cv = parseCvText(text, { provinces });
  const titles = [cv.targetTitle, ...cv.experience.map((e) => e.title)].filter(Boolean);
  const fieldIds = suggestFields({ titles, skills: cv.skills }, fields);
  const { draft, notes } = toProfileDraft(cv, { schools, fieldIds });
  if (draftIsEmpty(draft))
    throw new ActionError(
      "Chưa đọc được thông tin nào từ tệp này. Tệp nhiều cột hoặc chữ nằm trong ảnh thường khó đọc: bạn thử tệp khác, hoặc nhập tay nhé.",
    );
  // Chỉ để xem trước: mốc chỉ có năm (bản nháp để trống tháng, không bịa) được tính tròn năm, từ tháng 1 tới tháng 1.
  // Nhãn thật tính lại từ mốc ứng viên tự điền khi lưu hồ sơ.
  const years = yearsOfExperience(
    cv.experience
      .map((e) => ({
        startDate: e.startDate || (e.startYear ? `01/${e.startYear}` : ""),
        endDate: e.endDate || (e.endYear ? `01/${e.endYear}` : ""),
        isCurrent: e.isCurrent,
      }))
      // Vị trí đã kết thúc mà không rõ mốc kết thúc thì không tính (nếu không sẽ bị cộng tới hôm nay)
      .filter((e) => e.startDate && (e.isCurrent || e.endDate)),
  );
  const current = cv.experience.find((e) => e.isCurrent) ?? cv.experience[0];
  const preview = classifyCandidate(
    { targetTitle: cv.targetTitle, titles: current ? [current.title] : [], years },
    opts.rules,
  );
  return {
    draft,
    counts: draftCounts(draft),
    notes,
    source,
    ocrConfidence: confidence,
    preview: { level: preview.level, segment: preview.segment, years: preview.years },
    droppedIdNumber: cv.droppedIdNumber,
    skippedReferences: cv.skippedReferences,
  };
}
