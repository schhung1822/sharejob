"use client";

import * as React from "react";
import {
  Bookmark01Icon,
  BookmarkCheck01Icon,
  Copy01Icon,
  Link01Icon,
  RefreshIcon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { TextAreaField, TextField, useAction } from "@/app/admin/_components/client";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { INVITE_LABEL_MAX, INVITE_PLEDGE, PITCH_MAX, PITCH_MIN, type InviteState } from "@/lib/headhunt";
import { setMarketSavedAction } from "@/server/collaborator/actions";
import {
  cancelInviteAction,
  claimJobAction,
  createInviteAction,
  renewInviteAction,
  setHeadhuntSavedAction,
  unclaimJobAction,
} from "@/server/collaborator/headhunt-actions";

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Không sao chép được. Bạn bôi đen rồi chép nhé.");
  }
}

export function ClaimButton({ postingId, title }: { postingId: string; title: string }) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="outline"
      size="lg"
      disabled={pending}
      aria-label={`Nhận tuyển: ${title}`}
      onClick={() => run(() => claimJobAction(postingId))}
    >
      <Icon icon={UserAdd01Icon} /> {pending ? "Đang nhận..." : "Nhận tuyển"}
    </Button>
  );
}

/** Nút lưu việc để xem sau. `channel` chọn kênh kiểm tra khi lưu (danh sách đã lưu dùng chung cho hai kênh). */
export function SaveHeadhuntButton({
  postingId,
  title,
  saved,
  channel = "headhunt",
}: {
  postingId: string;
  title: string;
  saved: boolean;
  channel?: "headhunt" | "affiliate";
}) {
  const { pending, run } = useAction();
  const save = channel === "affiliate" ? setMarketSavedAction : setHeadhuntSavedAction;
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      aria-disabled={pending || undefined}
      aria-pressed={saved}
      aria-label={`Lưu việc: ${title}`}
      title={saved ? "Bỏ lưu" : "Lưu việc"}
      className={saved ? "text-primary" : undefined}
      onClick={() => {
        if (!pending) void run(() => save({ postingId, saved: !saved }));
      }}
    >
      <Icon icon={saved ? BookmarkCheck01Icon : Bookmark01Icon} size={18} />
    </Button>
  );
}

/** Hành động phụ của trang một việc: xem tin công khai, trả lại việc. */
export function JobMenu({
  postingId,
  title,
  slug,
  claimed,
}: {
  postingId: string;
  title: string;
  slug: string;
  claimed: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const { run } = useAction();
  return (
    <>
      <MoreMenu
        items={[
          { label: "Xem tin công khai", href: `/viec-lam/${slug}` },
          ...(claimed ? [{ label: "Trả lại việc", onSelect: () => setOpen(true) }] : []),
        ]}
      />
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Trả lại việc ${title}?`}
        description="Việc rời khỏi danh sách bạn đang nhận. Ứng viên bạn đã giới thiệu vẫn được tính cho bạn, và bạn nhận lại được khi việc còn mở."
        confirmLabel="Trả lại việc"
        onConfirm={async () => (await run(() => unclaimJobAction(postingId))).ok}
      />
    </>
  );
}

export function InviteForm({
  postingId,
  jobTitle,
  company,
  hours,
  full,
}: {
  postingId: string;
  jobTitle: string;
  company: string;
  hours: number;
  /** Đã đủ số lời mời và hồ sơ đang chờ của hạng */
  full: boolean;
}) {
  const { pending, run } = useAction();
  const [label, setLabel] = React.useState("");
  const [pitch, setPitch] = React.useState("");
  const [talked, setTalked] = React.useState(false);
  const [retick, setRetick] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [url, setUrl] = React.useState<string | null>(null);
  const message = url
    ? `Chào bạn, mình thấy việc ${jobTitle} tại ${company} hợp với bạn. Bạn xem lời mời và nhận xét của mình ở đây, thấy phù hợp thì tự nộp hồ sơ nhé: ${url}`
    : "";

  if (url)
    return (
      <div className="flex flex-col gap-3" role="status">
        <p className="text-sm">Gửi link này cho đúng một người. Link dùng được một lần, trong {hours} giờ.</p>
        <p className="rounded-xl border bg-muted/40 px-3 py-2.5 font-mono text-sm break-all select-all">{url}</p>
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-medium">Tin nhắn mẫu</p>
          <p className="rounded-xl bg-muted/60 px-3 py-2.5 break-words select-all">{message}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="lg" onClick={() => copy(url, "Đã sao chép link.")}>
            <Icon icon={Link01Icon} /> Sao chép link
          </Button>
          <Button variant="outline" size="lg" onClick={() => copy(message, "Đã sao chép tin nhắn.")}>
            <Icon icon={Copy01Icon} /> Sao chép tin nhắn mẫu
          </Button>
          <Button
            variant="ghost"
            size="lg"
            onClick={() => {
              setUrl(null);
              setLabel("");
              setPitch("");
              setTalked(false);
            }}
          >
            Mời người khác
          </Button>
        </div>
      </div>
    );

  if (full)
    return (
      <p role="note" className="rounded-xl border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
        Bạn đã dùng hết số lượt đang chờ của hạng cho việc này. Có người trả lời, hoặc bạn huỷ bớt lời mời, thì mời tiếp
        được.
      </p>
    );

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => createInviteAction({ postingId, label, pitch, talked }));
        if (r.ok) {
          setErrors({});
          setUrl(r.data?.url ?? null);
        } else setErrors(r.fieldErrors ?? {});
      }}
    >
      <TextField
        id="invite-label"
        label="Biệt danh để bạn nhận ra"
        hint="Chỉ bạn thấy. Không ghi họ tên đầy đủ, số điện thoại hay email."
        placeholder="Ví dụ: bạn kế toán ở công ty cũ"
        value={label}
        maxLength={INVITE_LABEL_MAX}
        error={errors.label}
        onChange={(e) => {
          setLabel(e.target.value);
          setErrors(({ label: _fixed, ...rest }) => rest);
        }}
      />
      <TextAreaField
        id="invite-pitch"
        label="Vì sao người này hợp với việc"
        hint={`${pitch.trim().length}/${PITCH_MAX} ký tự, ít nhất ${PITCH_MIN}. Viết 3-5 dòng về kinh nghiệm và kỹ năng. Người được mời đọc trước, nhà tuyển dụng đọc sau khi họ đồng ý.`}
        rows={5}
        value={pitch}
        maxLength={PITCH_MAX}
        error={errors.pitch}
        onChange={(e) => {
          setPitch(e.target.value);
          // Lời cam kết nói về đúng nhận xét này: sửa thì cam kết lại
          if (talked) setRetick(true);
          setTalked(false);
          setErrors(({ pitch: _fixed, ...rest }) => rest);
        }}
      />
      <div className="flex items-start gap-2.5">
        <Checkbox
          id="invite-talked"
          checked={talked}
          onCheckedChange={(v) => {
            setTalked(v === true);
            setRetick(false);
          }}
          aria-invalid={errors.talked ? true : undefined}
          className="mt-0.5"
        />
        <Label htmlFor="invite-talked" className="block min-w-0 text-sm leading-relaxed font-normal">
          {INVITE_PLEDGE}
        </Label>
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {retick ? "Bạn vừa sửa nhận xét nên cần tích lại ô trên." : ""}
      </p>
      <div>
        <Button type="submit" variant="brand" size="lg" disabled={pending || !talked || !label.trim() || !pitch.trim()}>
          <Icon icon={UserAdd01Icon} /> {pending ? "Đang tạo..." : "Tạo lời mời"}
        </Button>
      </div>
    </form>
  );
}

export function InviteActions({
  id,
  url,
  label,
  state,
  canRenew,
}: {
  id: string;
  url: string;
  label: string;
  state: InviteState;
  canRenew: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const { pending, run } = useAction();
  return (
    <div className="flex flex-wrap gap-2">
      {state === "ACTIVE" ? (
        <Button
          variant="outline"
          size="sm"
          className="max-md:h-10"
          aria-label={`Sao chép link mời ${label}`}
          onClick={() => copy(url, "Đã sao chép link.")}
        >
          <Icon icon={Link01Icon} /> Sao chép
        </Button>
      ) : null}
      {state === "EXPIRED" && canRenew ? (
        <Button
          variant="outline"
          size="sm"
          className="max-md:h-10"
          disabled={pending}
          aria-label={`Mời lại ${label}`}
          onClick={() => run(() => renewInviteAction(id))}
        >
          <Icon icon={RefreshIcon} /> Mời lại
        </Button>
      ) : null}
      {state === "ACTIVE" || state === "EXPIRED" ? (
        <Button
          variant="ghost"
          size="sm"
          className="max-md:h-10"
          aria-label={`Huỷ lời mời ${label}`}
          onClick={() => setOpen(true)}
        >
          Huỷ
        </Button>
      ) : null}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={false}
        title={`Huỷ lời mời "${label}"?`}
        description="Link ngừng dùng được và nhận xét bạn viết bị xoá."
        confirmLabel="Huỷ lời mời"
        onConfirm={async () => (await run(() => cancelInviteAction(id))).ok}
      />
    </div>
  );
}
