"use client";

import * as React from "react";
import { CheckmarkCircle02Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { Field, TextAreaField, TextField, useAction } from "@/app/admin/_components/client";
import { ResponsiveDialog, toastResult } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BRIEF_MAX } from "@/lib/headhunt";
import { draftJobBriefAction } from "@/server/jobposting/brief-draft";
import {
  eraseInviteAction,
  inviteCollaboratorAction,
  reviewReferralAction,
  saveJobChannelsAction,
} from "@/server/collaborator/headhunt-admin";

export function ReviewReferralButtons({
  referralId,
  name,
  reasons,
}: {
  referralId: string;
  name: string;
  reasons: string[];
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="lg"
        disabled={pending}
        aria-label={`Chuyển nhà tuyển dụng: hồ sơ ${name}`}
        onClick={() => run(() => reviewReferralAction({ referralId, decision: "approve" }))}
      >
        <Icon icon={CheckmarkCircle02Icon} /> Chuyển nhà tuyển dụng
      </Button>
      <Button
        size="lg"
        variant="outline"
        disabled={pending}
        aria-label={`Chưa chuyển: hồ sơ ${name}`}
        onClick={() => setOpen(true)}
      >
        Chưa chuyển
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Chưa chuyển hồ sơ này?"
        description="Ứng viên và cộng tác viên đều đọc được lý do. Ứng viên vẫn tự nộp trực tiếp được."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button
              disabled={pending || !reason}
              onClick={async () => {
                const r = await run(() => reviewReferralAction({ referralId, decision: "reject", reason }));
                if (r.ok) setOpen(false);
              }}
            >
              {pending ? "Đang lưu..." : "Gửi lý do"}
            </Button>
          </>
        }
      >
        <RadioGroup value={reason} onValueChange={setReason} aria-label="Lý do" className="gap-2 py-1">
          {reasons.map((r, i) => (
            <label
              key={r}
              htmlFor={`review-reason-${i}`}
              className="flex cursor-pointer gap-3 rounded-xl border px-3.5 py-2.5 text-sm"
            >
              <RadioGroupItem id={`review-reason-${i}`} value={r} className="mt-0.5" />
              <span className="min-w-0 break-words">{r}</span>
            </label>
          ))}
        </RadioGroup>
      </ResponsiveDialog>
    </div>
  );
}

/** Người được mời viết thư yêu cầu xoá nhận xét: tra bằng chính link họ nhận được. */
export function EraseInviteButton() {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [link, setLink] = React.useState("");
  const [error, setError] = React.useState("");
  return (
    <>
      <Button size="sm" variant="outline" className="max-md:h-10" onClick={() => setOpen(true)}>
        Xoá lời mời theo link
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Xoá lời mời theo link?"
        description="Dùng khi người được mời yêu cầu xoá nhận xét về họ. Lời mời và nhận xét bị xoá hẳn, không khôi phục được."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="destructive"
              disabled={pending || !link.trim()}
              onClick={async () => {
                const r = await run(() => eraseInviteAction(link));
                if (r.ok) {
                  setLink("");
                  setOpen(false);
                } else setError(r.fieldErrors?.link ?? "");
              }}
            >
              {pending ? "Đang xoá..." : "Xoá lời mời"}
            </Button>
          </>
        }
      >
        <TextField
          id="erase-invite-link"
          label="Link lời mời"
          hint="Link người được mời gửi cho bạn, dạng .../moi/<mã>."
          value={link}
          maxLength={300}
          error={error}
          onChange={(e) => {
            setLink(e.target.value);
            setError("");
          }}
        />
      </ResponsiveDialog>
    </>
  );
}

export function JobChannelsButton({
  postingId,
  title,
  ...initial
}: {
  postingId: string;
  title: string;
  headhunt: boolean;
  affiliate: boolean;
  brief: string;
  briefAi: boolean;
  /** Nút "AI viết nháp" đang dùng được */
  canDraft: boolean;
}) {
  const { pending, run } = useAction();
  const [drafting, setDrafting] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [headhunt, setHeadhunt] = React.useState(initial.headhunt);
  const [affiliate, setAffiliate] = React.useState(initial.affiliate);
  const [brief, setBrief] = React.useState(initial.brief);
  const [briefAi, setBriefAi] = React.useState(initial.briefAi);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const channels = [
    {
      id: "headhunt",
      label: "Tuyển hộ",
      text: "Cộng tác viên nhận việc và mời riêng từng ứng viên kèm nhận xét.",
      on: headhunt,
      set: setHeadhunt,
    },
    {
      id: "affiliate",
      label: "Chia sẻ link",
      text: "Cộng tác viên đăng link lên các kênh của họ, ứng viên tự nộp.",
      on: affiliate,
      set: setAffiliate,
    },
  ];
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Phân phối: ${title}`}
        onClick={() => {
          setHeadhunt(initial.headhunt);
          setAffiliate(initial.affiliate);
          setBrief(initial.brief);
          setBriefAi(initial.briefAi);
          setErrors({});
          setOpen(true);
        }}
      >
        Phân phối
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        scrollBody
        title="Cách phân phối việc này"
        description={title}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button
              disabled={pending || drafting}
              onClick={async () => {
                const r = await run(() => saveJobChannelsAction({ postingId, headhunt, affiliate, brief, briefAi }));
                if (r.ok) setOpen(false);
                else setErrors(r.fieldErrors ?? {});
              }}
            >
              {pending ? "Đang lưu..." : "Lưu"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 py-1">
          {channels.map((c) => (
            <div key={c.id} className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5">
              <Checkbox
                id={`channel-${c.id}`}
                checked={c.on}
                onCheckedChange={(v) => {
                  c.set(v === true);
                  setErrors({});
                }}
                aria-invalid={errors.headhunt ? true : undefined}
                aria-describedby={errors.headhunt ? "channels-error" : undefined}
                className="mt-0.5"
              />
              <Label htmlFor={`channel-${c.id}`} className="block text-sm leading-relaxed font-normal">
                <strong className="font-semibold">{c.label}</strong>
                <span className="block text-muted-foreground">{c.text}</span>
              </Label>
            </div>
          ))}
          {errors.headhunt ? (
            <p id="channels-error" role="alert" className="text-xs text-destructive">
              {errors.headhunt}
            </p>
          ) : null}
          <TextAreaField
            id="job-brief"
            label="Ghi chú tuyển cho cộng tác viên (không bắt buộc)"
            hint="Tiêu chí quan trọng nhất, điều nhà tuyển dụng không nhận, quy trình phỏng vấn. Chỉ cộng tác viên thấy việc này đọc được."
            rows={6}
            maxLength={BRIEF_MAX}
            value={brief}
            disabled={drafting}
            error={errors.brief}
            onChange={(e) => {
              setBrief(e.target.value);
              if (!e.target.value.trim()) setBriefAi(false);
              setErrors({});
            }}
          />
          {initial.canDraft ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="max-md:h-10"
                disabled={drafting || pending || brief.trim().length > 0}
                aria-describedby="job-brief-ai"
                onClick={async () => {
                  setDrafting(true);
                  try {
                    const r = await draftJobBriefAction({ postingId });
                    if (!r.ok) return void toastResult(r);
                    if (!r.data) return;
                    setBrief(r.data.brief);
                    setBriefAi(true);
                  } catch {
                    toastResult({ ok: false, error: "Mất kết nối khi viết nháp. Bạn thử lại." });
                  } finally {
                    setDrafting(false);
                  }
                }}
              >
                <Icon icon={SparklesIcon} /> {drafting ? "Đang viết..." : "AI viết nháp"}
              </Button>
              <p id="job-brief-ai" className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
                {brief.trim()
                  ? "Xoá trống ô ghi chú nếu muốn AI viết lại từ đầu."
                  : "AI chỉ đọc nội dung tin đã đăng, không đọc hồ sơ ứng viên."}{" "}
                Bạn đọc lại và sửa trước khi lưu.
              </p>
            </div>
          ) : null}
        </div>
      </ResponsiveDialog>
    </>
  );
}

export function InviteCollaboratorButton({
  postingId,
  title,
  options,
}: {
  postingId: string;
  title: string;
  options: { id: string; label: string }[];
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = React.useState(false);
  const [collaboratorId, setCollaboratorId] = React.useState("");
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        aria-label={`Mời đích danh cộng tác viên cho ${title}`}
        onClick={() => setOpen(true)}
      >
        Mời đích danh
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Mời cộng tác viên cho việc này"
        description={`${title}. Người được mời thấy việc ngay, không chờ lịch mở theo hạng. Người khác vẫn nhận được việc.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button
              disabled={pending || !collaboratorId}
              onClick={async () => {
                const r = await run(() => inviteCollaboratorAction({ postingId, collaboratorId }));
                if (r.ok) {
                  setCollaboratorId("");
                  setOpen(false);
                }
              }}
            >
              {pending ? "Đang mời..." : "Mời"}
            </Button>
          </>
        }
      >
        <Field id="invite-ctv" label="Cộng tác viên" hint="Xếp hạng cao trước." className="py-1">
          <Select value={collaboratorId} onValueChange={setCollaboratorId}>
            <SelectTrigger id="invite-ctv" className="w-full">
              <SelectValue placeholder="Chọn một người" />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </ResponsiveDialog>
    </>
  );
}
