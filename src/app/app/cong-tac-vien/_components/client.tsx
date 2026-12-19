"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Add01Icon, Delete02Icon, Link01Icon, SentIcon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { TextField, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DISPLAY_NAME_MAX, LINK_LABEL_MAX, collaboratorTermsText } from "@/lib/collaborator";
import type { ReferralPost } from "@/lib/referral-post";
import { ShareKit } from "./share-kit";
import { createLinkAction, deleteLinkAction, joinProgramAction } from "@/server/collaborator/actions";

export function JoinForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [name, setName] = React.useState(defaultName.slice(0, DISPLAY_NAME_MAX));
  const [accept, setAccept] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const terms = collaboratorTermsText(name.trim() || "(tên của bạn)");
  return (
    <form
      noValidate
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => joinProgramAction({ displayName: name, accept, termsText: terms }), {
          refresh: false,
        });
        if (r.ok) router.refresh();
        else setErrors(r.fieldErrors ?? {});
      }}
    >
      <TextField
        id="displayName"
        label="Tên hiển thị với người bạn giới thiệu"
        hint="Người mở link của bạn thấy tên này. Dùng tên họ nhận ra bạn."
        value={name}
        maxLength={DISPLAY_NAME_MAX}
        error={errors.displayName}
        onChange={(e) => {
          setName(e.target.value);
          setAccept(false);
          setErrors({});
        }}
      />
      <div className="flex items-start gap-2.5">
        <Checkbox id="accept" checked={accept} onCheckedChange={(v) => setAccept(v === true)} className="mt-0.5" />
        <Label htmlFor="accept" className="block min-w-0 text-sm leading-relaxed font-normal wrap-anywhere">
          {terms}
        </Label>
      </div>
      {errors.accept ? (
        <p role="alert" className="text-xs text-destructive">
          {errors.accept}
        </p>
      ) : null}
      <div>
        <Button type="submit" variant="brand" size="lg" disabled={pending || !accept || name.trim().length < 2}>
          <Icon icon={SentIcon} /> {pending ? "Đang gửi..." : "Đăng ký tham gia"}
        </Button>
      </div>
    </form>
  );
}

export function CreateLinkForm({ postingId, jobTitle }: { postingId: string; jobTitle: string }) {
  const { pending, run } = useAction();
  const [label, setLabel] = React.useState("");
  const [error, setError] = React.useState("");
  const id = `label-${postingId}`;
  return (
    <form
      noValidate
      className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => createLinkAction({ postingId, label }));
        if (r.ok) setLabel("");
        setError(r.ok ? "" : (r.fieldErrors?.label ?? ""));
      }}
    >
      <Label htmlFor={id}>Tạo link cho một kênh</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={id}
          value={label}
          maxLength={LINK_LABEL_MAX}
          placeholder="Ví dụ: Zalo lớp cũ"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => setLabel(e.target.value)}
          className="sm:max-w-xs"
        />
        <Button type="submit" variant="outline" size="lg" disabled={pending || !label.trim()}>
          <Icon icon={Add01Icon} /> Tạo link
          <span className="sr-only"> cho {jobTitle}</span>
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function LinkActions({
  id,
  url,
  label,
  canCopy = true,
  posts,
}: {
  id: string;
  url: string;
  label: string;
  /** false khi link không còn ghi nhận được: chỉ còn nút xoá */
  canCopy?: boolean;
  /** Bài đăng mẫu; có thì hiện nút "QR và bài đăng" */
  posts?: ReferralPost[];
}) {
  const [open, setOpen] = React.useState(false);
  const { run } = useAction();
  return (
    <div className="flex flex-wrap gap-2">
      {canCopy && posts ? <ShareKit url={url} label={label} posts={posts} /> : null}
      {canCopy ? (
        <Button
          variant="outline"
          size="sm"
          className="max-md:h-10"
          aria-label={`Sao chép link ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Đã sao chép link.");
            } catch {
              toast.error("Không sao chép được. Bạn bôi đen rồi chép link nhé.");
            }
          }}
        >
          <Icon icon={Link01Icon} /> Sao chép
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        className="max-md:h-10"
        aria-label={`Xoá link ${label}`}
        onClick={() => setOpen(true)}
      >
        <Icon icon={Delete02Icon} />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Xoá link "${label}"?`}
        description="Link ngừng dùng được. Hồ sơ đã ghi nhận qua link này vẫn được tính cho bạn."
        confirmLabel="Xoá link"
        onConfirm={async () => (await run(() => deleteLinkAction(id))).ok}
      />
    </div>
  );
}
