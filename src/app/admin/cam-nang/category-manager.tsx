"use client";

import * as React from "react";
import { ArrowDown01Icon, ArrowUp01Icon, Delete02Icon, Edit02Icon, Layers01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import { deleteHandbookCategory, moveHandbookCategory, saveHandbookCategory } from "@/server/admin/handbook";
import { TextField, useAction } from "../_components/client";

export type CategoryRow = { id: string; name: string; slug: string; count: number };

/** Chủ đề của cẩm nang: thêm, đổi tên, sắp xếp; chỉ xoá được chủ đề chưa có bài nào. */
export function CategoryManager({
  open,
  onOpenChange,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRow[];
}) {
  const { pending, run } = useAction();
  const [newName, setNewName] = React.useState("");
  const [addError, setAddError] = React.useState<string>();
  const [editing, setEditing] = React.useState<{ id: string; name: string } | null>(null);
  const [editError, setEditError] = React.useState<string>();
  const [del, setDel] = React.useState<CategoryRow | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => saveHandbookCategory({ name: newName }));
    if (r.ok) {
      setNewName("");
      setAddError(undefined);
    } else setAddError(r.fieldErrors?.name ?? r.error);
  }

  async function rename() {
    if (!editing) return;
    const r = await run(() => saveHandbookCategory(editing));
    if (r.ok) {
      setEditing(null);
      setEditError(undefined);
    } else setEditError(r.fieldErrors?.name ?? r.error);
  }

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Chủ đề cẩm nang"
        description="Chủ đề dùng để lọc bài ở trang Cẩm nang. Chỉ xoá được chủ đề chưa có bài nào."
        className="sm:max-w-xl"
        footer={
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <form onSubmit={add} className="flex items-start gap-2">
            <TextField
              id="hb-cat-new"
              label="Thêm chủ đề"
              placeholder="Ví dụ: Kỹ năng mềm"
              maxLength={60}
              className="flex-1"
              value={newName}
              error={addError}
              onChange={(e) => {
                setNewName(e.target.value);
                setAddError(undefined);
              }}
            />
            <Button
              type="submit"
              variant="outline"
              size="lg"
              className="mt-[1.625rem]"
              disabled={pending || !newName.trim()}
            >
              Thêm chủ đề
            </Button>
          </form>

          {categories.length ? (
            <ul className="divide-y rounded-xl border">
              {categories.map((c, i) => {
                const prev = categories[i - 1];
                const next = categories[i + 1];
                const isEditing = editing?.id === c.id;
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                    {isEditing ? (
                      <form
                        className="flex min-w-0 flex-1 basis-60 items-start gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void rename();
                        }}
                      >
                        <TextField
                          id={`hb-cat-${c.id}`}
                          label="Tên chủ đề"
                          maxLength={60}
                          className="flex-1"
                          value={editing.name}
                          error={editError}
                          onChange={(e) => {
                            setEditing({ id: c.id, name: e.target.value });
                            setEditError(undefined);
                          }}
                        />
                        <Button type="submit" size="sm" className="mt-[1.625rem]" disabled={pending}>
                          Lưu
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="mt-[1.625rem]"
                          onClick={() => {
                            setEditing(null);
                            setEditError(undefined);
                          }}
                        >
                          Huỷ
                        </Button>
                      </form>
                    ) : (
                      <>
                        <div className="flex min-w-0 flex-1 basis-40 flex-col">
                          <span className="font-medium break-words">{c.name}</span>
                          <span className="text-xs text-muted-foreground">{formatNumber(c.count)} bài viết</span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Đưa chủ đề ${c.name} lên trên`}
                            disabled={pending || !prev}
                            onClick={() =>
                              prev &&
                              run(() => moveHandbookCategory({ id: c.id, targetId: prev.id, placement: "before" }), {
                                success: "Đã đổi thứ tự.",
                              })
                            }
                          >
                            <Icon icon={ArrowUp01Icon} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Đưa chủ đề ${c.name} xuống dưới`}
                            disabled={pending || !next}
                            onClick={() =>
                              next &&
                              run(() => moveHandbookCategory({ id: c.id, targetId: next.id, placement: "after" }), {
                                success: "Đã đổi thứ tự.",
                              })
                            }
                          >
                            <Icon icon={ArrowDown01Icon} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Đổi tên chủ đề ${c.name}`}
                            onClick={() => {
                              setEditing({ id: c.id, name: c.name });
                              setEditError(undefined);
                            }}
                          >
                            <Icon icon={Edit02Icon} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={
                              c.count > 0 ? `Chưa xoá được chủ đề ${c.name} vì còn bài viết` : `Xoá chủ đề ${c.name}`
                            }
                            title={c.count > 0 ? "Còn bài viết trong chủ đề này" : "Xoá chủ đề"}
                            disabled={c.count > 0}
                            onClick={() => setDel(c)}
                          >
                            <Icon icon={Delete02Icon} />
                          </Button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={Layers01Icon}
              title="Chưa có chủ đề"
              description="Thêm chủ đề đầu tiên để bắt đầu viết bài."
              className="py-8"
            />
          )}
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title="Xoá chủ đề này?"
        description={del ? `Chủ đề "${del.name}" chưa có bài nào nên xoá được.` : undefined}
        confirmLabel="Xoá chủ đề"
        onConfirm={async () => (del ? (await run(() => deleteHandbookCategory({ id: del.id }))).ok : true)}
      />
    </>
  );
}
