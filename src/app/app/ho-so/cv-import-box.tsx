"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Alert02Icon, FileImportIcon, FileSearchIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CANDIDATE_SEGMENT_LABELS, CAREER_LEVEL_LABELS } from "@/lib/cv-classify";
import {
  CV_IMPORT_ACCEPT,
  CV_IMPORT_ACCEPT_NO_IMAGE,
  CV_IMPORT_MAX_IMAGES,
  CV_IMPORT_MAX_IMAGE_BYTES,
  type MergeMode,
  type ProfileDraft,
} from "@/lib/cv-import";
import { formatNumber } from "@/lib/format";
import { CV_UPLOAD_MAX_BYTES } from "@/lib/job-application";
import { importCvFileAction } from "@/server/cv/import-actions";
import type { CvImportResult } from "@/server/cv/import";

const MB = 1024 * 1024;
const isImage = (f: File) => f.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(f.name);

/** Kiểm tra nhanh trên trình duyệt để báo sớm; máy chủ vẫn kiểm tra lại mọi thứ. */
function problemWith(files: File[], allowImages: boolean): string | null {
  if (!files.length) return "Bạn chọn tệp CV trước nhé.";
  const images = files.filter(isImage);
  if (images.length && !allowImages) return "Chưa nhận ảnh chụp CV. Bạn tải tệp PDF hoặc Word (.docx) nhé.";
  if (images.length && images.length !== files.length) return "Chọn một tệp PDF / Word, hoặc chỉ các ảnh chụp CV.";
  if (images.length > CV_IMPORT_MAX_IMAGES) return `Mỗi lần đọc tối đa ${CV_IMPORT_MAX_IMAGES} ảnh.`;
  if (!images.length && files.length > 1) return "Mỗi lần đọc một tệp PDF hoặc Word.";
  // Giới hạn tính trên TỔNG dung lượng ảnh của một lần gửi (máy chủ nhận tối đa 8 MB mỗi yêu cầu)
  if (images.length && images.reduce((n, f) => n + f.size, 0) > CV_IMPORT_MAX_IMAGE_BYTES)
    return `Các ảnh nặng quá ${CV_IMPORT_MAX_IMAGE_BYTES / MB} MB. Bạn chọn ít ảnh hơn hoặc ảnh nhẹ hơn nhé.`;
  if (!images.length && files[0].size > CV_UPLOAD_MAX_BYTES) return "Tệp CV tối đa 5 MB.";
  return null;
}

type Read = { name: string; result: CvImportResult; applied: string[] | null };

export type ApplyOutcome = {
  /** Tên các phần của form đã đổi; rỗng nghĩa là không có gì để điền */
  changed: string[];
  undo: () => void;
};

/**
 * Đọc tệp CV có sẵn để điền sẵn form Hồ sơ (đặc tả F-401). Máy chủ đọc bằng quy tắc, không lưu tệp và không gửi cho nhà
 * cung cấp AI; kết quả chỉ nằm trong form trên trình duyệt cho tới khi ứng viên bấm Lưu hồ sơ. Nằm trong <form> của
 * trang nên không dùng thẻ form riêng.
 */
export function CvImportBox({
  allowImages,
  hasContent,
  dirty,
  showLabel,
  onApply,
}: {
  allowImages: boolean;
  /** Form đã có dữ liệu ứng viên nhập (hồ sơ đã lưu hoặc đang gõ dở) */
  hasContent: boolean;
  /** Form đang có thay đổi chưa lưu */
  dirty: boolean;
  /** Việc phân loại hồ sơ đang mở: mới hiện nhãn ước lượng từ tệp */
  showLabel: boolean;
  onApply: (draft: ProfileDraft, mode: MergeMode) => ApplyOutcome;
}) {
  const [files, setFiles] = React.useState<File[]>([]);
  const [pending, setPending] = React.useState(false);
  const [read, setRead] = React.useState<Read | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  // Số thứ tự lượt đọc: kết quả của lượt cũ (người dùng đã đổi tệp) bị bỏ
  const seq = React.useRef(0);
  const done = React.useRef<HTMLParagraphElement>(null);
  const hintId = React.useId();

  async function run() {
    if (pending) return;
    const problem = problemWith(files, allowImages);
    if (problem) return void setError(problem);
    const id = ++seq.current;
    setPending(true);
    setError(null);
    setNotice(null);
    setConfirming(false);
    const data = new FormData();
    for (const f of files) data.append("files", f);
    try {
      const r = await importCvFileAction(data);
      if (id !== seq.current) return;
      if (r.ok) setRead({ name: files.map((f) => f.name).join(", "), result: r.data, applied: null });
      else setError(r.error);
    } catch {
      if (id === seq.current) setError("Không gửi được tệp lên máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.");
    } finally {
      if (id === seq.current) setPending(false);
    }
  }

  function apply(mode: MergeMode) {
    if (!read) return;
    if (mode === "replace" && !confirming) return void setConfirming(true);
    setConfirming(false);
    const outcome = onApply(read.result.draft, mode);
    if (!outcome.changed.length) {
      setNotice("Không còn ô trống nào để điền. Hồ sơ giữ nguyên.");
      return;
    }
    setNotice(null);
    setRead({ ...read, applied: outcome.changed });
    // Nút vừa bấm biến mất: đưa con trỏ về dòng xác nhận để bàn phím và trình đọc màn hình không rơi về đầu trang
    window.setTimeout(() => done.current?.focus(), 0);
    toast.success(`Đã điền: ${outcome.changed.join(", ")}. Bạn xem lại rồi bấm Lưu hồ sơ.`, {
      duration: 10_000,
      action: {
        label: "Hoàn tác",
        onClick: () => {
          outcome.undo();
          setRead((r) => (r ? { ...r, applied: null } : r));
        },
      },
    });
  }

  const result = read?.result ?? null;
  const found = result?.counts.filter((c) => c.count > 0) ?? [];
  const blocked = !files.length || pending;

  return (
    <section aria-labelledby="cv-import-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="cv-import-title" className="text-base font-semibold">
          Điền nhanh từ tệp CV
        </h2>
        <p id={hintId} className="text-sm text-muted-foreground">
          {allowImages
            ? `Tệp PDF hoặc Word tối đa 5 MB, hoặc tối đa ${CV_IMPORT_MAX_IMAGES} ảnh chụp các trang CV (PNG, JPG, WebP, tổng tối đa ${CV_IMPORT_MAX_IMAGE_BYTES / MB} MB).`
            : "Tệp PDF hoặc Word, tối đa 5 MB."}{" "}
          Máy chủ của sharejob.vn đọc tệp để điền sẵn các ô bên dưới: tệp không được lưu và không gửi cho nhà cung cấp
          AI.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="cv-import-file" className="sr-only">
          Tệp CV để điền hồ sơ
        </label>
        <input
          id="cv-import-file"
          type="file"
          accept={allowImages ? CV_IMPORT_ACCEPT : CV_IMPORT_ACCEPT_NO_IMAGE}
          multiple={allowImages}
          disabled={pending}
          aria-describedby={hintId}
          onChange={(e) => {
            seq.current++;
            setFiles(Array.from(e.target.files ?? []));
            setRead(null);
            setError(null);
            setNotice(null);
            setConfirming(false);
          }}
          className="w-full min-w-0 text-sm file:mr-3 file:h-10 file:rounded-4xl file:border file:border-input file:bg-card file:px-4 file:py-0 file:text-sm file:font-medium disabled:opacity-60"
        />
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-disabled={blocked || undefined}
          aria-busy={pending}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onClick={() => void run()}
        >
          <Icon icon={FileSearchIcon} /> {pending ? "Đang đọc tệp..." : "Đọc tệp"}
        </Button>
      </div>
      {pending ? (
        <p className="text-sm text-muted-foreground">Đang đọc tệp. Ảnh chụp có thể mất vài chục giây.</p>
      ) : null}
      {error ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" /> {error}
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Chỉ tải CV của chính bạn. Trước khi tải, bạn xoá số CCCD, hộ chiếu, thông tin sức khoẻ, tôn giáo, tình trạng hôn
        nhân và thông tin của người khác (người tham chiếu). Ảnh chân dung trong tệp không được lấy ra.{" "}
        <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
          Chính sách bảo mật
        </Link>
      </p>

      {/* Vùng báo cho trình đọc màn hình phải có sẵn trước khi có kết quả */}
      <p role="status" className="sr-only">
        {pending
          ? "Đang đọc tệp."
          : confirming
            ? "Bấm lần nữa để thay. Các phần tệp có dữ liệu sẽ ghi đè nội dung bạn đã nhập."
            : notice
              ? notice
              : result
                ? `Đã đọc xong tệp. ${found.map((c) => `${c.label}: ${c.count}`).join(", ")}.`
                : ""}
      </p>

      {result && read ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-dashed p-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold break-words">Đọc được từ {read.name}</h3>
            <ul className="flex flex-wrap gap-1.5">
              {found.map((c) => (
                <li key={c.label}>
                  <Badge variant="secondary">
                    {c.label} · <span className="font-mono tabular">{formatNumber(c.count)}</span>
                  </Badge>
                </li>
              ))}
            </ul>
            {showLabel ? (
              <p className="text-sm text-muted-foreground">
                Ước lượng từ tệp: {CAREER_LEVEL_LABELS[result.preview.level]} · nhóm{" "}
                {CANDIDATE_SEGMENT_LABELS[result.preview.segment].toLowerCase()}
                {result.preview.years > 0 ? ` · khoảng ${formatNumber(result.preview.years)} năm kinh nghiệm` : ""}.
                Nhãn lưu kèm hồ sơ được tính lại khi bạn lưu, và bạn tự chọn lại được ở mục Phân loại hồ sơ.
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 text-sm">
            <h3 className="flex items-center gap-2 font-semibold">
              <Icon icon={Alert02Icon} className="text-warning-foreground" /> Cần xem lại
            </h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              <li>
                Tệp được đọc tự động nên có thể thiếu hoặc đặt sai ô, nhất là CV nhiều cột. Bạn đọc lại từng mục trước
                khi lưu.
              </li>
              {result.source === "image" ? (
                <li>
                  Chữ được nhận dạng từ ảnh
                  {result.ocrConfidence !== null && result.ocrConfidence < 75 ? " và ảnh khá khó đọc" : ""}: bạn kiểm
                  tra kỹ chính tả, dấu và con số.
                </li>
              ) : null}
              {result.notes.map((n, i) => (
                <li key={i}>
                  <span className="font-medium text-foreground">{n.where}:</span> {n.text}
                </li>
              ))}
              {result.droppedIdNumber ? (
                <li>Tệp có dòng chứa số giấy tờ tuỳ thân. Dòng đó không được đưa vào hồ sơ.</li>
              ) : null}
              {result.skippedReferences ? (
                <li>Mục người tham chiếu không được đưa vào hồ sơ vì đó là thông tin của người khác.</li>
              ) : null}
            </ul>
          </div>

          {read.applied ? (
            <p
              ref={done}
              tabIndex={-1}
              className="flex items-start gap-2 rounded-xl text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Icon icon={Tick02Icon} className="mt-0.5 shrink-0 text-success-foreground" />
              {dirty
                ? `Đã điền vào form: ${read.applied.join(", ")}. Bạn xem lại từng mục bên dưới rồi bấm Lưu hồ sơ - chưa lưu thì chưa có gì được ghi lại.`
                : "Nội dung điền từ tệp đã được lưu cùng hồ sơ."}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button type="button" variant="outline" size="lg" onClick={() => apply("fill")}>
                  <Icon icon={FileImportIcon} /> {hasContent ? "Điền vào ô còn trống" : "Điền vào form"}
                </Button>
                {hasContent ? (
                  <Button
                    type="button"
                    variant={confirming ? "destructive" : "ghost"}
                    size="lg"
                    onClick={() => apply("replace")}
                    onBlur={() => setConfirming(false)}
                  >
                    {confirming ? "Bấm lần nữa để thay" : "Thay bằng nội dung từ tệp"}
                  </Button>
                ) : null}
              </div>
              {notice ? <p className="text-sm font-medium">{notice}</p> : null}
              <p className="text-sm text-muted-foreground">
                {hasContent
                  ? "Điền vào ô còn trống giữ nguyên mọi thứ bạn đã nhập. Thay bằng nội dung từ tệp sẽ ghi đè các phần tệp có dữ liệu (kỹ năng thì gộp thêm, lĩnh vực đã chọn được giữ); phần tệp không có thì giữ nguyên. Điền xong vẫn hoàn tác được."
                  : "Nội dung chỉ được điền vào form trên trình duyệt của bạn. Bạn sửa lại cho đúng rồi mới lưu."}
              </p>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
