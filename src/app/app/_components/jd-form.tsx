"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Cancel01Icon, SecurityCheckIcon, SparklesIcon, Upload01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import { createCvAction } from "@/server/cv/actions";
import { firePixels } from "@/components/tracking/track";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_FILE = 5 * 1024 * 1024;

/** Ô gửi JD - dán văn bản hoặc tải file (.txt/.pdf/.docx ≤ 5MB). */
export function JdForm({ compact = false, maxChars = 15000 }: { compact?: boolean; maxChars?: number }) {
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [pending, setPending] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const ready = Boolean(file) || text.trim().length >= 80;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    const fd = new FormData();
    fd.set("jd", text);
    if (file) fd.set("file", file);
    const r = await createCvAction(fd);
    if (r.ok) {
      firePixels("jd_submitted", r.data.eventId);
      router.push(`/app/tao-cv/${r.data.id}`);
    } else {
      toast.error(r.error);
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor="jd-text">Mô tả công việc (JD)</Label>
        <span
          className={cn(
            "font-mono text-xs text-muted-foreground tabular",
            text.length > maxChars && "text-destructive",
          )}
        >
          {formatNumber(text.length)}/{formatNumber(maxChars)}
        </span>
      </div>
      <Textarea
        id="jd-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={Boolean(file) || pending}
        placeholder="Dán toàn bộ nội dung tin tuyển dụng: vị trí, mô tả công việc, yêu cầu, quyền lợi..."
        className={cn("resize-y", compact ? "min-h-32" : "min-h-56")}
        maxLength={maxChars + 1000}
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          id="jd-file"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (f && f.size > MAX_FILE) {
              toast.error("File JD tối đa 5MB.");
              e.target.value = "";
              return;
            }
            setFile(f);
          }}
        />
        {file ? (
          <span className="inline-flex max-w-full items-center gap-2 rounded-full border bg-muted px-3 py-1.5 text-sm">
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              aria-label="Bỏ file"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => {
                setFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              <Icon icon={Cancel01Icon} />
            </button>
          </span>
        ) : (
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={pending}>
            <Icon icon={Upload01Icon} /> Tải file JD
          </Button>
        )}
        <span className="text-xs text-muted-foreground">.txt, .pdf, .docx · tối đa 5MB</span>
      </div>
      <Button
        type="submit"
        variant="brand"
        size="lg"
        className={cn("h-11", compact ? "w-full" : "self-start px-6")}
        disabled={!ready || pending}
      >
        <Icon icon={SparklesIcon} />
        {pending ? "Đang gửi JD..." : "Phân tích JD"}
      </Button>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon icon={SecurityCheckIcon} className="text-success-foreground" />
        Thông tin liên hệ trong JD được che trước khi gửi AI. AI không đọc hồ sơ của bạn.
      </p>
    </form>
  );
}
