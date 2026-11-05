"use client";

import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Combobox } from "../_components/combobox";
import { Field, TextField } from "../_components/client";

export function AuditFilters({
  params,
  actions,
  actors,
}: {
  params: Record<string, string | undefined>;
  actions: Array<{ id: string; name: string }>;
  actors: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const set = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
    router.push(`${pathname}${sp.toString() ? `?${sp}` : ""}`);
  };
  const any = params.action || params.actor || params.from || params.to || params.target;
  return (
    <div className="grid grid-cols-1 items-end gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.4fr_1fr_1fr_auto]">
      <Field id="au-action" label="Hành động">
        <Combobox
          id="au-action"
          value={params.action ?? ""}
          onChange={(v) => set({ action: v || undefined })}
          options={actions}
          allLabel="Mọi hành động"
        />
      </Field>
      <Field id="au-actor" label="Người thực hiện">
        <Combobox
          id="au-actor"
          value={params.actor ?? ""}
          onChange={(v) => set({ actor: v || undefined })}
          options={actors}
          allLabel="Mọi người"
        />
      </Field>
      <TextField
        id="au-from"
        label="Từ ngày"
        type="date"
        defaultValue={params.from}
        onChange={(e) => set({ from: e.target.value || undefined })}
      />
      <TextField
        id="au-to"
        label="Đến ngày"
        type="date"
        defaultValue={params.to}
        onChange={(e) => set({ to: e.target.value || undefined })}
      />
      <Button variant="ghost" size="lg" disabled={!any} onClick={() => router.push(pathname)}>
        Xoá lọc
      </Button>
    </div>
  );
}
