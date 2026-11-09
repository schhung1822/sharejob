"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Delete02Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { ConfirmDialog } from "@/components/dialogs";
import { adminDeleteCv } from "@/server/admin/misc";
import { Combobox } from "../_components/combobox";
import { useAction } from "../_components/client";

export function CvFilters({
  params,
  templates,
  statuses,
}: {
  params: Record<string, string | undefined>;
  templates: Array<{ id: string; name: string }>;
  statuses: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = React.useState(params.q ?? "");
  const set = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
    router.push(`${pathname}${sp.toString() ? `?${sp}` : ""}`);
  };
  return (
    <div className="grid grid-cols-1 gap-3 rounded-2xl border bg-card p-4 md:grid-cols-[2fr_1fr_1fr]">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: q.trim() || undefined });
        }}
      >
        <label htmlFor="cv-q" className="sr-only">
          Tìm theo tiêu đề CV
        </label>
        <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
        <Input
          id="cv-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tiêu đề CV"
          className="pl-9"
        />
      </form>
      <Combobox
        value={params.status ?? ""}
        onChange={(v) => set({ status: v || undefined })}
        options={statuses}
        allLabel="Mọi trạng thái"
      />
      <Combobox
        value={params.template ?? ""}
        onChange={(v) => set({ template: v || undefined })}
        options={templates}
        allLabel="Mọi mẫu CV"
      />
    </div>
  );
}

export function CvRowActions({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = React.useState(false);
  const { run } = useAction();
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={`Xoá CV ${title}`}>
        <Icon icon={Delete02Icon} /> Xoá
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        reauth
        title="Xoá CV này?"
        description="CV và nội dung đã ghép sẽ bị xoá vĩnh viễn. Hồ sơ ứng viên không bị ảnh hưởng."
        confirmLabel="Xoá CV"
        onConfirm={async (code) => (await run(() => adminDeleteCv({ id, code: code ?? "" }))).ok}
      />
    </>
  );
}
