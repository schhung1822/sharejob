"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy01Icon, Delete02Icon, Link04Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { Field } from "@/app/admin/_components/client";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { createReportLinkAction, revokeReportLinkAction, saveReportSettingsAction } from "@/server/partners/actions";

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success("Đã sao chép.");
  } catch {
    toast.error("Trình duyệt không cho sao chép. Bạn bôi đen rồi chép tay.");
  }
}

/** Một dòng link: nhãn, địa chỉ, nút sao chép. `of`: tên đối tác, để phân biệt các nút cùng tên khi đọc màn hình. */
export function CopyLine({ label, value, of }: { label: string; value: string; of?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-muted/50 px-3 py-2">
      <span className="w-28 shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 basis-56 font-mono text-xs break-all">{value}</span>
      <Button type="button" variant="ghost" size="sm" className="max-md:h-10" onClick={() => copy(value)}>
        <Icon icon={Copy01Icon} /> Sao chép
        <span className="sr-only">
          {label}
          {of ? ` của ${of}` : ""}
        </span>
      </Button>
    </div>
  );
}

/** Link báo cáo của một đối tác: tạo, đổi (link cũ hết dùng) hoặc thu hồi. */
export function ReportLink({ slug, name, url }: { slug: string; name: string; url: string | null }) {
  const router = useRouter();
  // Tách việc đang hỏi và trạng thái mở: đóng hộp thoại không đổi chữ giữa hiệu ứng
  const [ask, setAsk] = React.useState<"rotate" | "revoke">("rotate");
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const confirm = (what: "rotate" | "revoke") => {
    setAsk(what);
    setOpen(true);
  };
  const create = () =>
    start(async () => {
      if (toastResult(await createReportLinkAction(slug))) router.refresh();
    });

  return (
    <div className="flex flex-col gap-2">
      {url ? <CopyLine label="Link báo cáo" of={name} value={url} /> : null}
      <div className="flex flex-wrap gap-2">
        {url ? (
          <>
            <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => confirm("rotate")}>
              <Icon icon={RefreshIcon} /> Đổi link
              <span className="sr-only">báo cáo của {name}</span>
            </Button>
            <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => confirm("revoke")}>
              <Icon icon={Delete02Icon} /> Thu hồi
              <span className="sr-only">link báo cáo của {name}</span>
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" size="sm" className="max-md:h-10" disabled={pending} onClick={create}>
            <Icon icon={Link04Icon} /> Tạo link báo cáo
            <span className="sr-only">cho {name}</span>
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={ask === "rotate" ? "Đổi link báo cáo?" : "Thu hồi link báo cáo?"}
        description={
          ask === "rotate"
            ? `Link cũ của ${name} hết dùng ngay. Bạn cần gửi link mới cho họ.`
            : `${name} không xem được báo cáo nữa cho tới khi bạn tạo link mới.`
        }
        confirmLabel={ask === "rotate" ? "Đổi link" : "Thu hồi"}
        onConfirm={async () => {
          const action = ask === "rotate" ? createReportLinkAction : revokeReportLinkAction;
          if (!toastResult(await action(slug))) return false;
          router.refresh();
        }}
      />
    </div>
  );
}

/** Công tắc mở báo cáo cho đối tác và mức ẩn số nhỏ. */
export function ReportSettings({ enabled, minGroup }: { enabled: boolean; minGroup: number }) {
  const router = useRouter();
  const [on, setOn] = React.useState(enabled);
  const [min, setMin] = React.useState(String(minGroup));
  const [pending, start] = React.useTransition();
  const save = () =>
    start(async () => {
      const res = await saveReportSettingsAction({ reportEnabled: on, minGroupSize: Number(min) });
      if (toastResult(res)) router.refresh();
    });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Switch id="bao-cao" checked={on} onCheckedChange={setOn} />
        <Label htmlFor="bao-cao">Cho đối tác xem báo cáo bằng link riêng</Label>
      </div>
      <Field
        id="nguong"
        label="Ẩn số nhỏ hơn"
        hint="Từ 3 đến 50. Số dưới mức này không hiện; số lớn hơn được làm tròn xuống theo bội số của mức này."
      >
        <Input
          id="nguong"
          type="number"
          min={3}
          max={50}
          inputMode="numeric"
          className="max-w-32"
          value={min}
          onChange={(e) => setMin(e.target.value)}
        />
      </Field>
      <Button type="button" variant="outline" size="lg" className="self-start" disabled={pending} onClick={save}>
        Lưu cài đặt báo cáo
      </Button>
    </div>
  );
}
