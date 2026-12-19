"use client";

import * as React from "react";
import { SparklesIcon } from "@hugeicons/core-free-icons";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DRAFT_NOTES_MAX, type JobDraft, type JobDraftInput } from "@/lib/job-draft";
import { draftJobContentAction } from "@/server/jobposting/draft";

/** Ô "AI viết nháp" trên form đăng tin: người đăng gõ vài ý, nhận bản nháp để đọc lại và sửa trước khi gửi duyệt. */
export function AiDraftBox({
  job,
  hasContent,
  used,
  onDraft,
}: {
  /** Thông tin công việc đang điền trên form */
  job: Omit<JobDraftInput, "notes">;
  /** true = đã có nội dung, hỏi trước khi thay */
  hasContent: boolean;
  used: boolean;
  onDraft: (draft: JobDraft) => void;
}) {
  const { pending, run } = useAction();
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState("");
  const [asking, setAsking] = React.useState(false);

  async function write() {
    const r = await run(() => draftJobContentAction({ ...job, notes }), {
      success: "Đã viết nháp. Bạn đọc lại và sửa trước khi gửi.",
      refresh: false,
    });
    if (r.ok) {
      setError("");
      onDraft(r.data);
    } else setError(r.fieldErrors?.title ?? r.fieldErrors?.notes ?? "");
    return r.ok;
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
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
          AI chỉ nhận tên vị trí, ngành, cấp bậc, hình thức, nơi làm việc, số năm kinh nghiệm và ý chính ở trên - đừng
          ghi tên người, tên công ty, số điện thoại, email hay thông tin ứng viên. Quyền lợi chỉ được viết khi bạn nêu ở đây.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="bg-card"
          disabled={pending || job.title.trim().length < 5}
          onClick={() => (hasContent ? setAsking(true) : void write())}
        >
          <Icon icon={SparklesIcon} /> {pending ? "Đang viết..." : used ? "Viết lại bằng AI" : "AI viết nháp"}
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
