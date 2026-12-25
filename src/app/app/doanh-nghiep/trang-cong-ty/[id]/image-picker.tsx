"use client";

import * as React from "react";
import { toast } from "sonner";
import { COMPANY_IMAGE_MAX_UPLOAD, COMPANY_IMAGE_TOO_BIG, type CompanyImageKind } from "@/lib/company-page";
import { LOGO_ACCEPT } from "@/lib/job-logo";
import { isNextNavigationError } from "@/lib/utils";
import { uploadCompanyImageAction } from "@/server/company/actions";

/**
 * Chọn file và tải lên ngay (từng ảnh một để một ảnh lỗi không làm hỏng cả loạt). Ảnh chỉ vào trang khi người dùng lưu.
 * Trả về `open` để nút bên ngoài mở hộp chọn file, `input` phải được đặt trong trang.
 */
export function useImageUpload({
  employerId,
  kind,
  max = 1,
  onUploaded,
  onError,
}: {
  employerId: string;
  kind: CompanyImageKind;
  /** Số ảnh còn thêm được trong lần chọn này */
  max?: number;
  onUploaded: (id: string) => void;
  onError: (message: string | null) => void;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [progress, setProgress] = React.useState<{ done: number; total: number } | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = [...(e.target.files ?? [])];
    e.target.value = ""; // chọn lại đúng file cũ vẫn kích hoạt sự kiện
    if (!chosen.length) return;
    onError(null);
    const files = chosen.slice(0, max);
    let failed: string | null =
      chosen.length > files.length ? `Chỉ thêm được ${files.length} ảnh nữa, các ảnh còn lại đã bỏ qua.` : null;
    setProgress({ done: 0, total: files.length });
    let uploaded = 0;
    try {
      for (const [i, file] of files.entries()) {
        if (file.size > COMPANY_IMAGE_MAX_UPLOAD) failed = COMPANY_IMAGE_TOO_BIG;
        else {
          const fd = new FormData();
          fd.set("employerId", employerId);
          fd.set("kind", kind);
          fd.set("file", file);
          const r = await uploadCompanyImageAction(fd);
          if (r.ok) {
            onUploaded(r.data.id);
            uploaded++;
          } else failed = r.error;
        }
        setProgress({ done: i + 1, total: files.length });
      }
    } catch (err) {
      if (isNextNavigationError(err)) throw err;
      failed = "Không kết nối được máy chủ. Bạn thử lại nhé.";
    } finally {
      setProgress(null);
    }
    if (failed) onError(failed);
    if (uploaded) toast.success(`Đã tải ${uploaded} ảnh. Bấm Lưu nháp để giữ lại.`);
  }

  return {
    open: () => ref.current?.click(),
    busy: progress !== null,
    label: progress ? (progress.total > 1 ? `Đang tải ${progress.done}/${progress.total}...` : "Đang tải...") : null,
    // Ô chọn file ẩn hẳn (không nhận Tab, không đọc): nút bên ngoài mở nó và mang id, lỗi, mô tả
    input: (
      <input
        ref={ref}
        type="file"
        accept={LOGO_ACCEPT}
        multiple={max > 1}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={pick}
      />
    ),
  };
}
