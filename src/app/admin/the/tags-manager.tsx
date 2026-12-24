"use client";

import * as React from "react";
import Link from "next/link";
import { Add01Icon, Delete02Icon, Edit02Icon, Tag01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader } from "@/components/page";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteTag, upsertTag } from "@/server/admin/misc";
import { TAG_COLORS, TAG_COLOR_CLASSES, TAG_COLOR_LABELS } from "@/server/admin/constants";
import { TextField, useAction } from "../_components/client";
import { TagChip } from "../_components/ui";

type TagRow = { id: string; name: string; color: string; count: number };

export function TagsManager({ tags }: { tags: TagRow[] }) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<{ id?: string; name: string; color: string } | null>(null);
  const [del, setDel] = React.useState<TagRow | null>(null);
  const [err, setErr] = React.useState<string>();

  const add = (
    <Button variant="brand" size="lg" onClick={() => setEdit({ name: "", color: "neutral" })}>
      <Icon icon={Add01Icon} /> Thêm thẻ
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Thẻ người dùng"
        description="Phân loại ứng viên bằng thẻ để lọc và gửi chiến dịch."
        action={add}
      />
      <section className="rounded-2xl border bg-card">
        {tags.length ? (
          <ul className="divide-y">
            {tags.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <TagChip name={t.name} color={t.color} />
                <Link
                  prefetch={false}
                  href={`/admin/nguoi-dung?tag=${t.id}`}
                  className="text-sm text-muted-foreground hover:text-primary"
                >
                  {formatNumber(t.count)} ứng viên
                </Link>
                <span className="ml-auto flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Sửa thẻ ${t.name}`}
                    onClick={() => setEdit({ id: t.id, name: t.name, color: t.color })}
                  >
                    <Icon icon={Edit02Icon} />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Xoá thẻ ${t.name}`} onClick={() => setDel(t)}>
                    <Icon icon={Delete02Icon} />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Tag01Icon}
            title="Chưa có thẻ"
            description="Tạo thẻ như Tiềm năng, Đã liên hệ, Kỹ thuật để phân loại ứng viên."
            action={add}
          />
        )}
      </section>

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErr(undefined);
          }
        }}
        title={edit?.id ? "Sửa thẻ" : "Thêm thẻ"}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEdit(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !edit?.name.trim()}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() => upsertTag(edit));
                if (r.ok) setEdit(null);
                else setErr(r.fieldErrors?.name);
              }}
            >
              Lưu thẻ
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <TextField
              id="tag-name"
              label="Tên thẻ"
              value={edit.name}
              error={err}
              maxLength={40}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Màu</legend>
              <div className="flex flex-wrap gap-2">
                {TAG_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEdit({ ...edit, color: c })}
                    aria-pressed={edit.color === c}
                    className={cn(
                      "h-8 rounded-4xl px-3 text-xs font-semibold ring-offset-2 ring-offset-background",
                      TAG_COLOR_CLASSES[c],
                      edit.color === c && "ring-2 ring-primary",
                    )}
                  >
                    {TAG_COLOR_LABELS[c]}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              Xem trước: <TagChip name={edit.name || "Tên thẻ"} color={edit.color} />
            </div>
          </div>
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Xoá thẻ "${del?.name}"?`}
        description={
          del?.count
            ? `Thẻ sẽ được gỡ khỏi ${formatNumber(del.count)} ứng viên. Ứng viên không bị ảnh hưởng.`
            : "Thẻ chưa gắn cho ứng viên nào."
        }
        confirmLabel="Xoá thẻ"
        onConfirm={async () => (del ? (await run(() => deleteTag({ id: del.id }))).ok : true)}
      />
    </>
  );
}
