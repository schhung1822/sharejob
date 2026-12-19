"use client";

import * as React from "react";
import Link from "next/link";
import { FileSearchIcon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { CV_UPLOAD_MAX_BYTES } from "@/lib/job-application";
import { reviewCvFileAction } from "@/server/cv/review-actions";
import type { JobSuggestion } from "@/server/jobapply/suggest";
import { JobSuggestions, ReviewResult, type ReviewView } from "./review-result";

type Result = { fileName: string; review: ReviewView; hasIdNumber: boolean; jobs: JobSuggestion[] };

/** Chấm một tệp CV có sẵn: kết quả hiện ngay tại đây và mất khi rời trang vì hệ thống không lưu gì. */
export function FileReview() {
  const [file, setFile] = React.useState<File | null>(null);
  const [pending, setPending] = React.useState(false);
  const [result, setResult] = React.useState<Result | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || pending) return;
    if (file.size > CV_UPLOAD_MAX_BYTES) {
      toast.error("Tệp CV tối đa 5 MB.");
      return;
    }
    setPending(true);
    const data = new FormData();
    data.set("file", file);
    try {
      const r = await reviewCvFileAction(data);
      if (r.ok) setResult({ fileName: file.name, ...r.data });
      else toast.error(r.error);
    } catch {
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Panel
        title="Chấm tệp CV có sẵn"
        description="PDF hoặc Word, tối đa 5 MB. Tệp chỉ được đọc để chấm rồi bỏ: không lưu, không gửi cho AI."
      >
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor="review-file" className="sr-only">
            Tệp CV cần chấm
          </label>
          <input
            id="review-file"
            type="file"
            accept=".pdf,.docx,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full min-w-0 text-sm file:mr-3 file:rounded-4xl file:border file:border-input file:bg-card file:px-4 file:py-2 file:text-sm file:font-medium"
          />
          <Button type="submit" variant="outline" size="lg" disabled={!file || pending}>
            <Icon icon={FileSearchIcon} /> {pending ? "Đang chấm..." : "Chấm tệp"}
          </Button>
        </form>
        <p className="mt-3 text-sm text-muted-foreground">
          Chỉ tải CV của chính bạn, và xoá số CCCD, hộ chiếu, thông tin sức khoẻ trước khi tải. Chữ trong tệp được dùng
          ngay lúc đó để gợi ý việc đang tuyển.{" "}
          <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
            Chính sách bảo mật
          </Link>
        </p>
      </Panel>

      {/* Vùng báo cho trình đọc màn hình phải có sẵn trước khi có kết quả */}
      <p role="status" className="sr-only">
        {result ? `Đã chấm xong tệp: ${result.review.total} trên 100 điểm.` : ""}
      </p>
      {result ? (
        <section aria-label="Kết quả chấm tệp" className="flex flex-col gap-5">
          <div className="flex flex-col gap-1 px-1">
            <h2 className="text-lg font-semibold break-words">Kết quả chấm tệp {result.fileName}</h2>
            <p className="text-sm text-muted-foreground">
              Chấm theo chữ đọc được trong tệp nên sơ lược hơn chấm hồ sơ trên sharejob.vn.
            </p>
          </div>
          {result.hasIdNumber ? (
            <p role="alert" className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
              Tệp có số CCCD hoặc hộ chiếu. Bạn nên xoá trước khi gửi CV cho bất kỳ ai.
            </p>
          ) : null}
          <ReviewResult
            review={result.review}
            emptyLines={
              result.review.lineCount
                ? "Các dòng mô tả đọc được đều đã ổn."
                : "Không nhận ra dòng mô tả công việc nào trong tệp."
            }
          />
          <JobSuggestions jobs={result.jobs} />
        </section>
      ) : null}
    </>
  );
}
