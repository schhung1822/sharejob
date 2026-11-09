"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive02Icon,
  Briefcase01Icon,
  Building03Icon,
  CheckListIcon,
  Copy01Icon,
  Delete02Icon,
  Edit02Icon,
  Layout01Icon,
  MoreHorizontalIcon,
  RepeatIcon,
  Search01Icon,
  SentIcon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import {
  CRITERIA_SCOPE_LABELS,
  KNOWLEDGE_STATUS_LABELS,
  SENIORITY_LABELS,
  type KnowledgeEntityType,
  type Seniority,
} from "@/server/knowledge/schema";
import {
  deleteEntityAction,
  duplicateEntityAction,
  saveCompanyAction,
  saveRoleAction,
  setStatusAction,
} from "@/server/knowledge/admin";
import { Combobox } from "../_components/combobox";
import { Field, useAction } from "../_components/client";
import { Pagination, ToneBadge, type Tone } from "../_components/ui";
import { CompanyForm } from "./_components/company-form";
import { RoleForm } from "./_components/role-form";
import { SenioritySelect } from "./_components/inputs";
import {
  companyFormFromData,
  roleFormFromData,
  toCompanyData,
  toRoleData,
  type CompanyFormValue,
  type FieldErrors,
  type Opt,
  type RoleFormValue,
} from "./_components/values";

export type KStatus = keyof typeof KNOWLEDGE_STATUS_LABELS;

const STATUS_TONE: Record<KStatus, Tone> = { DRAFT: "neutral", PUBLISHED: "success", ARCHIVED: "warning" };

export function StatusBadge({ status }: { status: KStatus }) {
  return <ToneBadge tone={STATUS_TONE[status]}>{KNOWLEDGE_STATUS_LABELS[status]}</ToneBadge>;
}

const seniorityText = (s: string | null) => (s ? (SENIORITY_LABELS[s as Seniority] ?? s) : "Mọi cấp");

type Params = Record<string, string | undefined>;

function useSetParam(params: Params) {
  const router = useRouter();
  const pathname = usePathname();
  return React.useCallback(
    (patch: Params, opts: { replace?: boolean } = {}) => {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
      const url = `${pathname}${sp.toString() ? `?${sp}` : ""}`;
      if (opts.replace) router.replace(url, { scroll: false });
      else router.push(url);
    },
    [params, pathname, router],
  );
}

/* ---------------- Thanh lọc ---------------- */

export function KnowledgeToolbar({
  params,
  fields,
  total,
  unit,
  searchPlaceholder,
  showScope = false,
}: {
  params: Params;
  fields: Opt[];
  total: number;
  unit: string;
  searchPlaceholder: string;
  showScope?: boolean;
}) {
  const setParam = useSetParam(params);
  const [q, setQ] = React.useState(params.q ?? "");
  const active = Boolean(params.q || params.field || params.status || params.scope);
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
          <label htmlFor="kn-q" className="sr-only">
            Tìm kiếm
          </label>
          <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
          <Input
            id="kn-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9"
          />
        </form>
        <div className="w-full sm:w-56">
          <Combobox
            id="kn-field"
            value={params.field ?? ""}
            onChange={(v) => setParam({ field: v || undefined })}
            options={fields}
            allLabel="Mọi ngành"
          />
        </div>
        <Select value={params.status ?? "all"} onValueChange={(v) => setParam({ status: v === "all" ? undefined : v })}>
          <SelectTrigger aria-label="Trạng thái" className="h-10 w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi trạng thái</SelectItem>
            {(Object.keys(KNOWLEDGE_STATUS_LABELS) as KStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {KNOWLEDGE_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {showScope ? (
          <Select value={params.scope ?? "all"} onValueChange={(v) => setParam({ scope: v === "all" ? undefined : v })}>
            <SelectTrigger aria-label="Phạm vi" className="h-10 w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi phạm vi</SelectItem>
              {(Object.keys(CRITERIA_SCOPE_LABELS) as Array<keyof typeof CRITERIA_SCOPE_LABELS>).map((s) => (
                <SelectItem key={s} value={s}>
                  {CRITERIA_SCOPE_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {active ? (
          <Button
            variant="ghost"
            size="lg"
            onClick={() => {
              setQ("");
              setParam({ q: undefined, field: undefined, status: undefined, scope: undefined });
            }}
          >
            <Icon icon={Cancel01Icon} /> Xoá lọc
          </Button>
        ) : null}
        <span className="ml-auto text-sm text-muted-foreground tabular">
          {formatNumber(total)} {unit}
        </span>
      </div>
    </section>
  );
}

/* ---------------- Thao tác từng dòng ---------------- */

type RowRef = {
  type: KnowledgeEntityType;
  id: string;
  name: string;
  status: KStatus;
  /** Mô tả phần bị xoá theo (VD "3 bộ tiêu chí và 1 bố cục"). */
  cascade?: string;
};

function RowActions({
  row,
  onEdit,
  editHref,
  canDuplicate,
  seniority,
}: {
  row: RowRef;
  onEdit?: () => void;
  editHref?: string;
  canDuplicate?: boolean;
  seniority?: string | null;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [del, setDel] = React.useState(false);
  const [dup, setDup] = React.useState(false);
  const [dupLevel, setDupLevel] = React.useState<Seniority | "">("");
  const setStatus = (status: KStatus) => run(() => setStatusAction({ type: row.type, id: row.id, status }));

  return (
    <div className="flex items-center justify-end gap-0.5">
      {editHref ? (
        <Button asChild variant="ghost" size="icon-sm" aria-label={`Sửa ${row.name}`}>
          <Link prefetch={false} href={editHref}>
            <Icon icon={Edit02Icon} />
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="icon-sm" aria-label={`Sửa ${row.name}`} onClick={onEdit}>
          <Icon icon={Edit02Icon} />
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Thao tác khác cho ${row.name}`} disabled={pending}>
            <Icon icon={MoreHorizontalIcon} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {row.status !== "PUBLISHED" ? (
            <DropdownMenuItem onSelect={() => setStatus("PUBLISHED")}>
              <Icon icon={SentIcon} /> Xuất bản
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setStatus("DRAFT")}>
              <Icon icon={RepeatIcon} /> Gỡ xuất bản
            </DropdownMenuItem>
          )}
          {row.status !== "ARCHIVED" ? (
            <DropdownMenuItem onSelect={() => setStatus("ARCHIVED")}>
              <Icon icon={Archive02Icon} /> Lưu trữ
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setStatus("DRAFT")}>
              <Icon icon={Archive02Icon} /> Khôi phục về bản nháp
            </DropdownMenuItem>
          )}
          {canDuplicate ? (
            <DropdownMenuItem
              onSelect={() => {
                setDupLevel("");
                setDup(true);
              }}
            >
              <Icon icon={Copy01Icon} /> Nhân bản sang cấp bậc khác
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDel(true)}>
            <Icon icon={Delete02Icon} /> Xoá
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        title={`Xoá "${row.name}"?`}
        description={
          row.cascade
            ? `${row.cascade} sẽ bị xoá theo. Không khôi phục được - nên dùng "Lưu trữ" nếu chỉ muốn ẩn khỏi MCP.`
            : 'Xoá vĩnh viễn, không khôi phục được. Nên dùng "Lưu trữ" nếu chỉ muốn ẩn khỏi MCP.'
        }
        confirmLabel="Xoá vĩnh viễn"
        confirmText={row.cascade ? "XOA" : undefined}
        onConfirm={async () => (await run(() => deleteEntityAction({ type: row.type, id: row.id }))).ok}
      />

      {canDuplicate ? (
        <ResponsiveDialog
          open={dup}
          onOpenChange={setDup}
          title="Nhân bản sang cấp bậc khác"
          description={`Tạo bản nháp từ "${row.name}" rồi mở để bạn chỉnh cho cấp bậc mới.`}
          footer={
            <>
              <Button variant="outline" size="lg" onClick={() => setDup(false)}>
                Huỷ
              </Button>
              <Button
                variant="brand"
                size="lg"
                disabled={pending || (dupLevel || null) === (seniority ?? null)}
                onClick={async () => {
                  const type = row.type === "criteria" ? "criteria" : "guideline";
                  const r = await run(() => duplicateEntityAction({ type, id: row.id, seniority: dupLevel || null }), {
                    refresh: false,
                  });
                  if (r.ok) {
                    setDup(false);
                    router.push(`/admin/tri-thuc/${type === "criteria" ? "tieu-chi" : "bo-cuc"}/${r.data.id}`);
                  }
                }}
              >
                <Icon icon={Copy01Icon} /> Tạo bản sao
              </Button>
            </>
          }
        >
          <div className="pb-2">
            <Field
              id="dup-level"
              label="Cấp bậc của bản sao"
              hint={`Bản gốc: ${seniorityText(seniority ?? null)}. Mỗi đối tượng chỉ có một bộ cho mỗi cấp bậc.`}
            >
              <SenioritySelect id="dup-level" value={dupLevel} onChange={setDupLevel} />
            </Field>
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

function Updated({ label, by }: { label: string; by: string | null }) {
  return (
    <span className="flex flex-col text-xs text-muted-foreground">
      <span>{label}</span>
      {by ? <span className="truncate">{by}</span> : null}
    </span>
  );
}

const th = "px-3 py-3";

/* ---------------- Vị trí ---------------- */

export type RoleRow = {
  id: string;
  name: string;
  slug: string;
  fieldName: string;
  levels: string[];
  status: KStatus;
  criteria: number;
  guidelines: number;
  updatedLabel: string;
  updatedBy: string | null;
  data: RoleFormValue;
};

function useOpenFromParam(params: Params, open: () => void) {
  const setParam = useSetParam(params);
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (params.moi === "1" && !opened.current) {
      opened.current = true;
      open();
      setParam({ moi: undefined }, { replace: true });
    }
  }, [params.moi, open, setParam]);
}

export function RolesTab({
  rows,
  fields,
  total,
  page,
  pageSize,
  params,
}: {
  rows: RoleRow[];
  fields: Opt[];
  total: number;
  page: number;
  pageSize: number;
  params: Params;
}) {
  const pathname = usePathname();
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<{ id?: string; status?: KStatus; value: RoleFormValue } | null>(null);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const openNew = React.useCallback(
    () => setEdit({ value: roleFormFromData({ fieldId: params.field ?? "" }) }),
    [params.field],
  );
  useOpenFromParam(params, openNew);

  const save = async (publish: boolean | undefined) => {
    if (!edit) return;
    const r = await run(() => saveRoleAction({ ...toRoleData(edit.value), id: edit.id, publish }));
    if (r.ok) {
      setEdit(null);
      setErrors({});
    } else setErrors(r.fieldErrors ?? {});
  };
  const filtered = Boolean(params.q || params.field || params.status);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={Briefcase01Icon}
            title={filtered ? "Không có vị trí khớp bộ lọc" : "Chưa có vị trí"}
            description={
              filtered
                ? "Bạn thử bỏ bớt điều kiện lọc."
                : "Thêm vị trí phổ biến trong từng ngành, VD: Nhân viên Digital Marketing, Lập trình viên Backend."
            }
            action={
              filtered ? undefined : (
                <Button variant="brand" size="lg" onClick={openNew}>
                  Thêm vị trí
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Vị trí</th>
                    <th className={th}>Ngành</th>
                    <th className={th}>Cấp bậc</th>
                    <th className={`${th} text-right`}>Tiêu chí · Bố cục</th>
                    <th className={th}>Trạng thái</th>
                    <th className={th}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          className="flex flex-col text-left"
                          onClick={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                        >
                          <span className="font-semibold hover:text-primary">{r.name}</span>
                          <span className="font-mono text-xs text-muted-foreground">{r.slug}</span>
                        </button>
                      </td>
                      <td className="max-w-48 truncate px-3 py-3">{r.fieldName}</td>
                      <td className="px-3 py-3">
                        <div className="flex max-w-56 flex-wrap gap-1">
                          {r.levels.length ? (
                            r.levels.slice(0, 3).map((l) => <ToneBadge key={l}>{seniorityText(l)}</ToneBadge>)
                          ) : (
                            <span className="text-muted-foreground">Mọi cấp</span>
                          )}
                          {r.levels.length > 3 ? <ToneBadge>+{r.levels.length - 3}</ToneBadge> : null}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular">
                        {r.criteria} · {r.guidelines}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="max-w-40 px-3 py-3">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          row={{ type: "role", id: r.id, name: r.name, status: r.status, cascade: cascadeText(r) }}
                          onEdit={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-1.5 text-left"
                    onClick={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                  >
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.name} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.fieldName} · {r.criteria} tiêu chí · {r.guidelines} bố cục
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </button>
                  <RowActions
                    row={{ type: "role", id: r.id, name: r.name, status: r.status, cascade: cascadeText(r) }}
                    onEdit={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
          }
        }}
        title={edit?.id ? "Sửa vị trí" : "Thêm vị trí"}
        description="Vị trí thuộc một ngành. Tiêu chí và bố cục CV gắn với vị trí sau khi lưu."
        className="sm:max-w-2xl"
        footer={
          <SaveButtons
            pending={pending}
            status={edit?.status}
            disabled={!edit?.value.name.trim()}
            onCancel={() => setEdit(null)}
            onSave={save}
          />
        }
      >
        {edit ? (
          <div className="pb-2">
            <RoleForm value={edit.value} onChange={(v) => setEdit({ ...edit, value: v })} fields={fields} errors={errors} />
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}

function cascadeText(r: { criteria: number; guidelines?: number }) {
  const parts = [
    r.criteria ? `${r.criteria} bộ tiêu chí` : "",
    r.guidelines ? `${r.guidelines} bố cục CV` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" và ") : undefined;
}

/**
 * Nút lưu cho form tri thức: "Lưu bản nháp" (phụ) + "Lưu & xuất bản" (chính).
 * Với mục đang xuất bản: nút phụ đổi thành "Lưu, gỡ xuất bản" để rõ hệ quả.
 */
export function SaveButtons({
  pending,
  status,
  disabled,
  onCancel,
  onSave,
}: {
  pending: boolean;
  status?: KStatus;
  disabled?: boolean;
  onCancel?: () => void;
  /** publish: true = xuất bản, false = bản nháp. */
  onSave: (publish: boolean) => void;
}) {
  return (
    <>
      {onCancel ? (
        <Button variant="ghost" size="lg" onClick={onCancel}>
          Huỷ
        </Button>
      ) : null}
      <Button variant="outline" size="lg" disabled={pending || disabled} onClick={() => onSave(false)}>
        {status === "PUBLISHED" ? "Lưu, gỡ xuất bản" : "Lưu bản nháp"}
      </Button>
      <Button variant="brand" size="lg" disabled={pending || disabled} onClick={() => onSave(true)}>
        <Icon icon={SentIcon} /> {pending ? "Đang lưu..." : "Lưu & xuất bản"}
      </Button>
    </>
  );
}

/* ---------------- Công ty ---------------- */

export type CompanyRow = {
  id: string;
  name: string;
  slug: string;
  fieldName: string | null;
  size: string | null;
  website: string | null;
  status: KStatus;
  criteria: number;
  updatedLabel: string;
  updatedBy: string | null;
  data: CompanyFormValue;
};

export function CompaniesTab({
  rows,
  fields,
  total,
  page,
  pageSize,
  params,
}: {
  rows: CompanyRow[];
  fields: Opt[];
  total: number;
  page: number;
  pageSize: number;
  params: Params;
}) {
  const pathname = usePathname();
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<{ id?: string; status?: KStatus; value: CompanyFormValue } | null>(null);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const openNew = React.useCallback(
    () => setEdit({ value: companyFormFromData({ fieldId: params.field ?? "" }) }),
    [params.field],
  );
  useOpenFromParam(params, openNew);

  const save = async (publish: boolean) => {
    if (!edit) return;
    const r = await run(() => saveCompanyAction({ ...toCompanyData(edit.value), id: edit.id, publish }));
    if (r.ok) {
      setEdit(null);
      setErrors({});
    } else setErrors(r.fieldErrors ?? {});
  };
  const filtered = Boolean(params.q || params.field || params.status);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={Building03Icon}
            title={filtered ? "Không có công ty khớp bộ lọc" : "Chưa có công ty"}
            description={
              filtered
                ? "Bạn thử bỏ bớt điều kiện lọc."
                : "Chỉ thêm thông tin công ty có nguồn kiểm chứng (trang tuyển dụng chính thức, thông báo của công ty)."
            }
            action={
              filtered ? undefined : (
                <Button variant="brand" size="lg" onClick={openNew}>
                  Thêm công ty
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Công ty</th>
                    <th className={th}>Ngành</th>
                    <th className={th}>Quy mô</th>
                    <th className={`${th} text-right`}>Tiêu chí</th>
                    <th className={th}>Trạng thái</th>
                    <th className={th}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          className="flex flex-col text-left"
                          onClick={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                        >
                          <span className="font-semibold hover:text-primary">{r.name}</span>
                          <span className="max-w-64 truncate font-mono text-xs text-muted-foreground">
                            {r.website ?? r.slug}
                          </span>
                        </button>
                      </td>
                      <td className="max-w-48 truncate px-3 py-3">{r.fieldName ?? "-"}</td>
                      <td className="px-3 py-3">{r.size ?? "-"}</td>
                      <td className="px-3 py-3 text-right font-mono tabular">{r.criteria}</td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="max-w-40 px-3 py-3">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          row={{ type: "company", id: r.id, name: r.name, status: r.status, cascade: cascadeText(r) }}
                          onEdit={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-1.5 text-left"
                    onClick={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                  >
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.name} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {[r.fieldName, r.size, `${r.criteria} bộ tiêu chí`].filter(Boolean).join(" · ")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </button>
                  <RowActions
                    row={{ type: "company", id: r.id, name: r.name, status: r.status, cascade: cascadeText(r) }}
                    onEdit={() => setEdit({ id: r.id, status: r.status, value: r.data })}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
          }
        }}
        title={edit?.id ? "Sửa công ty" : "Thêm công ty"}
        description="Chỉ ghi thông tin có nguồn kiểm chứng và ghi rõ nguồn tham khảo."
        className="sm:max-w-2xl"
        footer={
          <SaveButtons
            pending={pending}
            status={edit?.status}
            disabled={!edit?.value.name.trim()}
            onCancel={() => setEdit(null)}
            onSave={save}
          />
        }
      >
        {edit ? (
          <div className="pb-2">
            <CompanyForm
              value={edit.value}
              onChange={(v) => setEdit({ ...edit, value: v })}
              fields={fields}
              errors={errors}
            />
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}

/* ---------------- Tiêu chí ---------------- */

export type CriteriaRow = {
  id: string;
  title: string;
  scope: keyof typeof CRITERIA_SCOPE_LABELS;
  targetName: string;
  seniority: string | null;
  items: number;
  must: number;
  version: number;
  status: KStatus;
  updatedLabel: string;
  updatedBy: string | null;
};

export function CriteriaTab({
  rows,
  total,
  page,
  pageSize,
  params,
}: {
  rows: CriteriaRow[];
  total: number;
  page: number;
  pageSize: number;
  params: Params;
}) {
  const pathname = usePathname();
  const filtered = Boolean(params.q || params.field || params.status || params.scope);
  const href = (id: string) => `/admin/tri-thuc/tieu-chi/${id}`;
  return (
    <>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={CheckListIcon}
            title={filtered ? "Không có bộ tiêu chí khớp bộ lọc" : "Chưa có bộ tiêu chí"}
            description={
              filtered
                ? "Bạn thử bỏ bớt điều kiện lọc."
                : "Bộ tiêu chí cho biết nhà tuyển dụng ưu tiên gì ở một ngành, vị trí hoặc công ty."
            }
            action={
              filtered ? undefined : (
                <Button asChild variant="brand" size="lg">
                  <Link href="/admin/tri-thuc/tieu-chi/moi">Thêm bộ tiêu chí</Link>
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Bộ tiêu chí</th>
                    <th className={th}>Áp dụng cho</th>
                    <th className={th}>Cấp bậc</th>
                    <th className={`${th} text-right`}>Tiêu chí</th>
                    <th className={th}>Trạng thái</th>
                    <th className={th}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <Link prefetch={false} href={href(r.id)} className="flex flex-col">
                          <span className="font-semibold hover:text-primary">{r.title}</span>
                          <span className="font-mono text-xs text-muted-foreground">phiên bản {r.version}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex max-w-60 items-center gap-2">
                          <ToneBadge tone="info">{CRITERIA_SCOPE_LABELS[r.scope]}</ToneBadge>
                          <span className="truncate">{r.targetName}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">{seniorityText(r.seniority)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular">
                        {r.items}
                        <span className="block text-xs text-muted-foreground">{r.must} bắt buộc</span>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="max-w-40 px-3 py-3">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          row={{ type: "criteria", id: r.id, name: r.title, status: r.status }}
                          editHref={href(r.id)}
                          canDuplicate
                          seniority={r.seniority}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Link prefetch={false} href={href(r.id)} className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.title} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {CRITERIA_SCOPE_LABELS[r.scope]}: {r.targetName} · {seniorityText(r.seniority)} · {r.items} tiêu chí
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </Link>
                  <RowActions
                    row={{ type: "criteria", id: r.id, name: r.title, status: r.status }}
                    editHref={href(r.id)}
                    canDuplicate
                    seniority={r.seniority}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />
    </>
  );
}

/* ---------------- Bố cục CV ---------------- */

export type GuidelineRow = {
  id: string;
  title: string;
  targetName: string;
  isFieldDefault: boolean;
  seniority: string | null;
  pages: number;
  sections: number;
  version: number;
  status: KStatus;
  updatedLabel: string;
  updatedBy: string | null;
};

export function GuidelinesTab({
  rows,
  total,
  page,
  pageSize,
  params,
}: {
  rows: GuidelineRow[];
  total: number;
  page: number;
  pageSize: number;
  params: Params;
}) {
  const pathname = usePathname();
  const filtered = Boolean(params.q || params.field || params.status);
  const href = (id: string) => `/admin/tri-thuc/bo-cuc/${id}`;
  return (
    <>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={Layout01Icon}
            title={filtered ? "Không có bố cục khớp bộ lọc" : "Chưa có bố cục CV"}
            description={
              filtered
                ? "Bạn thử bỏ bớt điều kiện lọc."
                : "Bố cục CV chuẩn cho từng ngành, vị trí và cấp bậc: thứ tự mục, số trang, mẹo trình bày."
            }
            action={
              filtered ? undefined : (
                <Button asChild variant="brand" size="lg">
                  <Link href="/admin/tri-thuc/bo-cuc/moi">Thêm bố cục</Link>
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Bố cục</th>
                    <th className={th}>Áp dụng cho</th>
                    <th className={th}>Cấp bậc</th>
                    <th className={`${th} text-right`}>Trang · Mục</th>
                    <th className={th}>Trạng thái</th>
                    <th className={th}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <Link prefetch={false} href={href(r.id)} className="flex flex-col">
                          <span className="font-semibold hover:text-primary">{r.title}</span>
                          <span className="font-mono text-xs text-muted-foreground">phiên bản {r.version}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex max-w-60 items-center gap-2">
                          <ToneBadge tone="info">{r.isFieldDefault ? "Ngành" : "Vị trí"}</ToneBadge>
                          <span className="truncate">{r.targetName}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">{seniorityText(r.seniority)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular">
                        {r.pages} · {r.sections}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="max-w-40 px-3 py-3">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          row={{ type: "guideline", id: r.id, name: r.title, status: r.status }}
                          editHref={href(r.id)}
                          canDuplicate
                          seniority={r.seniority}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Link prefetch={false} href={href(r.id)} className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.title} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.targetName} · {seniorityText(r.seniority)} · {r.pages} trang · {r.sections} mục
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </Link>
                  <RowActions
                    row={{ type: "guideline", id: r.id, name: r.title, status: r.status }}
                    editHref={href(r.id)}
                    canDuplicate
                    seniority={r.seniority}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />
    </>
  );
}
