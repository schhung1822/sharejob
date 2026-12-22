"use client";

import * as React from "react";
import { SparklesIcon } from "@hugeicons/core-free-icons";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DRAFT_NOTES_MAX, type JobDraft, type JobDraftInput } from "@/lib/job-draft";
import { SOURCE_URL_MAX } from "@/lib/job-source";
import { draftJobContentAction } from "@/server/jobposting/draft";

/**
 * Ô "AI viết nháp" trên form đăng tin: người đăng gõ vài ý và/hoặc dán link website, tin cũ của công ty, nhận bản nháp
 * để đọc lại và sửa trước khi gửi duyệt.
 */
export function AiDraftBox({
  job,
  hasContent,
  used,
  linkEnabled = false,
  companyWebsite = "",
  onDraft,
}: {
  /** Thông tin công việc đang điền trên form */
  job: Omit<JobDraftInput, "notes" | "sourceUrl" | "sourceConfirmed">;
  /** true = đã có nội dung, hỏi trước khi thay */
  hasContent: boolean;
  used: boolean;
  /** Cho dán link website hoặc tin cũ (công tắc bật và Chính sách bảo mật đã nói về việc này) */
  linkEnabled?: boolean;
  /** Website công ty đã điền ở form: gợi ý dùng làm link để AI đọc */
  companyWebsite?: string;
  onDraft: (draft: JobDraft) => void;
}) {
  const { pending, run } = useAction();
  const [notes, setNotes] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [error, setError] = React.useState("");
  const [urlError, setUrlError] = React.useState("");
  const [confirmed, setConfirmed] = React.useState(false);
  const [asking, setAsking] = React.useState(false);

  async function write() {
    const sourceUrl = linkEnabled ? url.trim() : "";
    const r = await run(() => draftJobContentAction({ ...job, notes, sourceUrl, sourceConfirmed: confirmed }), {
      success: sourceUrl
        ? "Đã đọc trang và viết nháp. Bạn đọc lại và sửa trước khi gửi."
        : "Đã viết nháp. Bạn đọc lại và sửa trước khi gửi.",
      refresh: false,
    });
    if (r.ok) {
      setError("");
      setUrlError("");
      onDraft(r.data);
    } else {
      setError(r.fieldErrors?.title ?? r.fieldErrors?.notes ?? "");
      setUrlError(r.fieldErrors?.sourceUrl ?? "");
    }
    return r.ok;
  }

  const site = companyWebsite.trim();

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      {linkEnabled ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ai-source-url">Link website hoặc tin tuyển dụng cũ (không bắt buộc)</Label>
          <div className="flex flex-wrap items-start gap-2">
            <Input
              id="ai-source-url"
              type="url"
              inputMode="url"
              value={url}
              maxLength={SOURCE_URL_MAX}
              placeholder="https://congty.vn/tuyen-dung/nhan-vien-kinh-doanh"
              aria-invalid={urlError ? true : undefined}
              aria-describedby={urlError ? "ai-source-url-hint ai-source-url-error" : "ai-source-url-hint"}
              onChange={(e) => {
                setUrl(e.target.value);
                setUrlError("");
              }}
              className="h-10 min-w-0 flex-1 bg-card"
            />
            {site && url.trim() !== site ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="bg-card"
                onClick={() => {
                  setUrl(site);
                  setUrlError("");
                }}
              >
                Dùng website công ty
              </Button>
            ) : null}
          </div>
          {urlError ? (
            <p id="ai-source-url-error" role="alert" className="text-xs text-destructive">
              {urlError}
            </p>
          ) : null}
          <p id="ai-source-url-hint" className="text-xs text-muted-foreground">
            Chỉ dán link của chính công ty bạn, không dán CV hay trang cá nhân. Chúng tôi đọc phần chữ công khai của trang,
            bỏ các dòng có email, số điện thoại, số giấy tờ, rồi gửi phần còn lại cho nhà cung cấp AI (có thể đặt ở nước
            ngoài) để viết nháp. Tên riêng không có kính ngữ hay chức danh có thể còn sót lại; chúng tôi không lưu chữ của
            trang. Xem{" "}
            <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
              Chính sách bảo mật
            </Link>
            . Trang cần đăng nhập như Facebook, Zalo, LinkedIn chưa đọc được - bạn sao chép nội dung dán vào ô bên dưới.
          </p>
          {url.trim() ? (
            <div className="flex items-start gap-2.5 pt-1">
              <Checkbox
                id="ai-source-confirm"
                checked={confirmed}
                onCheckedChange={(v) => {
                  setConfirmed(v === true);
                  setUrlError("");
                }}
                className="mt-0.5"
              />
              <Label htmlFor="ai-source-confirm" className="block text-xs leading-relaxed font-normal">
                Tôi là chủ của trang này hoặc được phép dùng nội dung của trang, và trang không có thông tin cá nhân của
                người khác mà tôi không có quyền chia sẻ.
              </Label>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ai-notes">Ý chính cho AI (không bắt buộc)</Label>
        <Textarea
          id="ai-notes"
          value={notes}
          maxLength={DRAFT_NOTES_MAX}
          rows={3}
          placeholder="Ví dụ: bán phần mềm cho doanh nghiệp nhỏ, gọi và gặp khách; cần 1 năm kinh nghiệm; lương cứng và hoa hồng, đóng bảo hiểm đầy đủ"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "ai-notes-hint ai-notes-error" : "ai-notes-hint"}
          onChange={(e) => {
            setNotes(e.target.value);
            setError("");
          }}
          className="bg-card"
        />
        {error ? (
          <p id="ai-notes-error" role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <p id="ai-notes-hint" className="text-xs text-muted-foreground">
          AI chỉ nhận tên vị trí, ngành, cấp bậc, hình thức, nơi làm việc, số năm kinh nghiệm
          {linkEnabled ? ", chữ đọc từ link (nếu bạn dán)" : ""} và ý chính ở trên - đừng ghi tên người, tên công ty, số
          điện thoại, email hay thông tin ứng viên. Con số và quyền lợi chỉ được viết khi bạn nêu ở đây
          {linkEnabled ? " (chữ đọc từ link chỉ giúp AI hiểu công việc, không tự thêm quyền lợi hay con số)" : ""}.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="bg-card"
          disabled={pending || job.title.trim().length < 5 || (linkEnabled && url.trim() !== "" && !confirmed)}
          onClick={() => (hasContent ? setAsking(true) : void write())}
        >
          <Icon icon={SparklesIcon} />{" "}
          {pending ? (url.trim() && linkEnabled ? "Đang đọc trang và viết..." : "Đang viết...") : used ? "Viết lại bằng AI" : "AI viết nháp"}
        </Button>
        {job.title.trim().length < 5 ? (
          <span className="text-xs text-muted-foreground">Nhập tên vị trí trước.</span>
        ) : used ? (
          <span role="status" className="text-xs text-muted-foreground">
            Nội dung được hỗ trợ bởi AI - bạn đọc lại và chịu trách nhiệm trước khi gửi.
          </span>
        ) : null}
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive={false}
        title="Thay nội dung đang có?"
        description="Bản nháp mới thay phần mô tả và yêu cầu bạn đang có; quyền lợi chỉ thay khi bản nháp có viết."
        confirmLabel="Viết nháp"
        onConfirm={write}
      />
    </div>
  );
}
