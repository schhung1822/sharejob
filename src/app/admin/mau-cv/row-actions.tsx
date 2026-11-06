"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown01Icon, ArrowUp01Icon, Copy01Icon, Delete02Icon, Edit02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@/components/icon";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import {
  deleteTemplateAction,
  duplicateTemplateAction,
  moveTemplateAction,
  toggleTemplateAction,
} from "@/server/cv/template-admin";
import { CvFrame } from "@/app/app/_components/cv-frame";

export function TemplateThumb({ html }: { html: string }) {
  return <CvFrame html={html} fit="page" title="Xem trước mẫu" />;
}

export function TemplateRowActions({
  id,
  name,
  isActive,
  first,
  last,
  used,
}: {
  id: string;
  name: string;
  isActive: boolean;
  first: boolean;
  last: boolean;
  used: number;
}) {
  const router = useRouter();
  const [del, setDel] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<Parameters<typeof toastResult>[0]>) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (toastResult(r)) router.refresh();
  };
  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <label className="flex items-center gap-2 text-sm">
        <Switch
          checked={isActive}
          disabled={busy}
          onCheckedChange={(v) => run(() => toggleTemplateAction({ id, isActive: v }))}
          aria-label={`Bật/tắt mẫu ${name}`}
        />
        Hiển thị
      </label>
      <div className="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={first || busy}
          aria-label="Lên trên"
          onClick={() => run(() => moveTemplateAction({ id, direction: "up" }))}
        >
          <Icon icon={ArrowUp01Icon} />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={last || busy}
          aria-label="Xuống dưới"
          onClick={() => run(() => moveTemplateAction({ id, direction: "down" }))}
        >
          <Icon icon={ArrowDown01Icon} />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label="Tạo bản sao"
          onClick={() => run(() => duplicateTemplateAction(id))}
        >
          <Icon icon={Copy01Icon} />
        </Button>
        <Button asChild variant="ghost" size="icon-sm" aria-label="Sửa mẫu">
          <Link prefetch={false} href={`/admin/mau-cv/${id}`}>
            <Icon icon={Edit02Icon} />
          </Link>
        </Button>
        <Button variant="ghost" size="icon-sm" disabled={busy} aria-label="Xoá mẫu" onClick={() => setDel(true)}>
          <Icon icon={Delete02Icon} />
        </Button>
      </div>
      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        title={`Xoá mẫu "${name}"?`}
        description={
          used > 0
            ? `${used} CV đang dùng mẫu này sẽ không xem/tải được cho đến khi ứng viên đổi mẫu. Nên tắt mẫu thay vì xoá.`
            : "Mẫu sẽ bị xoá vĩnh viễn."
        }
        confirmText={used > 0 ? "XOA" : undefined}
        confirmLabel="Xoá mẫu"
        onConfirm={async () => {
          const r = await deleteTemplateAction(id);
          if (!toastResult(r)) return false;
          router.refresh();
        }}
      />
    </div>
  );
}
