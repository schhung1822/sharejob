"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { MCP_TOOL_NAMES, MCP_TOOLS } from "@/server/mcp/catalog";
import { Field, TextField } from "../../_components/client";
import { LOG_STATUS_TEXT } from "../_components/shared";

const ALL = "__all__";

export function LogFilters({
  params,
  total,
  clients,
  methods,
  keyPrefix,
}: {
  params: Record<string, string | undefined>;
  total: number;
  clients: string[];
  methods: string[];
  keyPrefix: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = React.useState(params.q ?? "");
  React.useEffect(() => setQ(params.q ?? ""), [params.q]);
  const setParam = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
    router.push(`${pathname}${sp.toString() ? `?${sp}` : ""}`);
  };
  const filtered = ["q", "key", "user", "tool", "status", "client", "method", "from", "to"].some((k) => params[k]);
  const clientOptions = params.client && !clients.includes(params.client) ? [params.client, ...clients] : clients;
  const methodOptions = params.method && !methods.includes(params.method) ? [params.method, ...methods] : methods;

  const select = (
    id: string,
    label: string,
    value: string | undefined,
    options: Array<{ value: string; label: string }>,
    allLabel: string,
  ) => (
    <Field id={id} label={label}>
      <Select
        value={value || ALL}
        onValueChange={(v) => setParam({ [id.replace("lf-", "")]: v === ALL ? undefined : v })}
      >
        <SelectTrigger id={id} className="h-10 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );

  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-0 flex-1 basis-64"
          onSubmit={(e) => {
            e.preventDefault();
            setParam({ q: q.trim() || undefined });
          }}
        >
          <label htmlFor="lf-q" className="sr-only">
            Tìm theo email hoặc mã khoá
          </label>
          <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
          <Input
            id="lf-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Lọc theo email người dùng hoặc mã khoá (mcp_...) rồi nhấn Enter"
            className="pl-9"
          />
        </form>
        {keyPrefix || params.user ? (
          <Button
            variant="secondary"
            size="lg"
            onClick={() => setParam({ key: undefined, user: undefined })}
            aria-label={keyPrefix ? `Bỏ lọc khoá ${keyPrefix}…` : "Bỏ lọc một người dùng"}
          >
            {keyPrefix ? (
              <>
                Khoá <span className="font-mono">{keyPrefix}…</span>
              </>
            ) : (
              "Một người dùng"
            )}
            <Icon icon={Cancel01Icon} />
          </Button>
        ) : null}
        {filtered ? (
          <Button variant="ghost" size="lg" onClick={() => router.push(pathname)}>
            <Icon icon={Cancel01Icon} /> Xoá bộ lọc
          </Button>
        ) : null}
        <span className="ml-auto text-sm text-muted-foreground tabular">{formatNumber(total)} lượt</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {select(
          "lf-tool",
          "Công cụ",
          params.tool,
          MCP_TOOL_NAMES.map((t) => ({ value: t, label: MCP_TOOLS[t].title })),
          "Mọi công cụ",
        )}
        {select(
          "lf-status",
          "Kết quả",
          params.status,
          Object.entries(LOG_STATUS_TEXT).map(([value, label]) => ({ value, label })),
          "Mọi kết quả",
        )}
        {select(
          "lf-client",
          "Ứng dụng",
          params.client,
          clientOptions.map((c) => ({ value: c, label: c })),
          "Mọi ứng dụng",
        )}
        {select(
          "lf-method",
          "Loại request",
          params.method,
          methodOptions.map((m) => ({ value: m, label: m })),
          "Mọi loại",
        )}
        <TextField
          key={`from-${params.from ?? ""}`}
          id="lf-from"
          label="Từ ngày"
          type="date"
          defaultValue={params.from}
          onBlur={(e) => e.target.value !== (params.from ?? "") && setParam({ from: e.target.value || undefined })}
        />
        <TextField
          key={`to-${params.to ?? ""}`}
          id="lf-to"
          label="Đến ngày"
          type="date"
          defaultValue={params.to}
          onBlur={(e) => e.target.value !== (params.to ?? "") && setParam({ to: e.target.value || undefined })}
        />
      </div>
    </section>
  );
}
