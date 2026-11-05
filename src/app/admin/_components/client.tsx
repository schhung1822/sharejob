"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Chạy server action, toast kết quả, refresh trang. */
export function useAction() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const run = React.useCallback(
    async <T,>(fn: () => Promise<ActionResult<T>>, opts: { success?: string; refresh?: boolean } = {}) => {
      setPending(true);
      try {
        const r = await fn();
        if (r.ok) {
          toast.success(r.message ?? opts.success ?? "Đã lưu.");
          if (opts.refresh !== false) router.refresh();
        } else {
          toast.error(r.error);
        }
        return r;
      } catch {
        toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
        return { ok: false, error: "network" } as ActionResult<T>;
      } finally {
        setPending(false);
      }
    },
    [router],
  );
  return { pending, run };
}

export function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({
  id,
  label,
  hint,
  error,
  className,
  ...props
}: { id: string; label: string; hint?: React.ReactNode; error?: string; className?: string } & React.ComponentProps<
  typeof Input
>) {
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <Input id={id} aria-invalid={error ? true : undefined} {...props} />
    </Field>
  );
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  className,
  ...props
}: { id: string; label: string; hint?: React.ReactNode; error?: string; className?: string } & React.ComponentProps<
  typeof Textarea
>) {
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <Textarea id={id} aria-invalid={error ? true : undefined} {...props} />
    </Field>
  );
}

/** Tải chuỗi văn bản về máy dưới dạng file. */
export function downloadText(content: string, filename: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
