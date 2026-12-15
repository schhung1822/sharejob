"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Cancel01Icon,
  Delete02Icon,
  Download01Icon,
  FilterIcon,
  LockIcon,
  Search01Icon,
  Tag01Icon,
  UserMultipleIcon,
  ArrowDown01Icon,
  SquareLock02Icon,
  Layers01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { ConfirmDialog, MoreMenu, ReauthField, ResponsiveDialog } from "@/components/dialogs";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACCOUNT_ROLES, ROLE_INFO, type AccountRole } from "@/lib/account-role";
import type { CandidateFilter } from "@/server/candidates/filter";
import { SENIORITIES, SENIORITY_LABELS } from "@/server/knowledge/schema";
import { ProvincePicker } from "../tri-thuc/_components/province-picker";
import type { ProvinceOpt } from "../tri-thuc/_components/values";
import { deleteCandidates, exportCandidatesCsv, setCandidatesLocked, tagCandidates } from "@/server/admin/candidates";
import { saveSegment } from "@/server/messaging/actions";
import { Combobox } from "../_components/combobox";
import { downloadText, Field, TextField, useAction } from "../_components/client";
import { Pagination, TagChip, ToneBadge } from "../_components/ui";

export type CandidateRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  fields: string[];
  school: string | null;
  cvCount: number;
  marketingEmail: boolean;
  marketingZns: boolean;
  tags: Array<{ id: string; name: string; color: string }>;
  createdAt: string;
  status: "ACTIVE" | "LOCKED";
  hasProfile: boolean;
  isAdmin: boolean;
  roles: AccountRole[];
  /** Dùng Kết nối AI tra cứu trong mcp.jobSeekingDays ngày gần nhất. */
  jobSeeking: boolean;
};

/** Tham số URL của bộ lọc (để đếm số điều kiện đang bật). */
const FILTER_PARAMS = [
  "field",
  "school",
  "tag",
  "consent",
  "status",
  "role",
  "from",
  "to",
  "minCv",
  "profile",
  "seeking",
  "iField",
  "iRole",
  "iCompany",
  "iProvince",
  "iLevel",
];

type Opt = { id: string; name: string };

function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return (p.length > 1 ? p[p.length - 2][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

export function CandidatesView({
  rows,
  total,
  page,
  pageSize,
  params,
  filter,
  options,
  perms,
}: {
  rows: CandidateRow[];
  total: number;
  page: number;
  pageSize: number;
  params: Record<string, string | undefined>;
  filter: CandidateFilter;
  options: {
    fields: Opt[];
    schools: Opt[];
    tags: Array<{ id: string; name: string; color: string }>;
    roles: Opt[];
    companies: Opt[];
    provinces: ProvinceOpt[];
  };
  /** interest = quyền mcp.view (nhu cầu tìm việc là dữ liệu hành vi). */
  perms: { edit: boolean; del: boolean; exp: boolean; segment: boolean; interest: boolean };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [q, setQ] = React.useState(params.q ?? "");
  const [showFilters, setShowFilters] = React.useState(FILTER_PARAMS.some((k) => Boolean(params[k])));
  const [delOpen, setDelOpen] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState<null | "selected" | "filter">(null);
  const [segOpen, setSegOpen] = React.useState(false);
  const [segName, setSegName] = React.useState("");
  const [segCode, setSegCode] = React.useState("");
  const { pending, run } = useAction();

  React.useEffect(() => setSelected(new Set()), [rows]);

  const setParam = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
    router.push(`${pathname}${sp.toString() ? `?${sp}` : ""}`);
  };

  const ids = Array.from(selected);
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const activeFilterCount = FILTER_PARAMS.filter((k) => params[k]).length;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="relative min-w-0 flex-1 basis-64"
            onSubmit={(e) => {
              e.preventDefault();
              setParam({ q: q.trim() || undefined });
            }}
          >
            <label htmlFor="cand-q" className="sr-only">
              Tìm ứng viên
            </label>
            <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
            <Input
              id="cand-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên, email hoặc số điện thoại rồi nhấn Enter"
              className="pl-9"
            />
          </form>
          <Button variant={showFilters ? "secondary" : "outline"} size="lg" onClick={() => setShowFilters((s) => !s)}>
            <Icon icon={FilterIcon} /> Bộ lọc{activeFilterCount ? ` · ${activeFilterCount}` : ""}
          </Button>
          <MoreMenu
            items={[
              ...(perms.segment
                ? [{ label: "Lưu bộ lọc thành phân khúc", icon: Layers01Icon, onSelect: () => setSegOpen(true) }]
                : []),
              ...(perms.exp
                ? [{ label: "Xuất CSV theo bộ lọc", icon: Download01Icon, onSelect: () => setExportOpen("filter") }]
                : []),
              ...(activeFilterCount || params.q
                ? [{ label: "Xoá bộ lọc", icon: Cancel01Icon, onSelect: () => router.push(pathname) }]
                : []),
            ]}
          />
          <span className="ml-auto text-sm text-muted-foreground tabular">{formatNumber(total)} ứng viên</span>
        </div>

        {showFilters ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field id="f-field" label="Lĩnh vực">
              <Combobox
                id="f-field"
                value={params.field ?? ""}
                onChange={(v) => setParam({ field: v || undefined })}
                options={options.fields}
                allLabel="Tất cả lĩnh vực"
              />
            </Field>
            <Field id="f-school" label="Trường học">
              <Combobox
                id="f-school"
                value={params.school ?? ""}
                onChange={(v) => setParam({ school: v || undefined })}
                options={options.schools}
                allLabel="Tất cả trường"
              />
            </Field>
            <Field id="f-tag" label="Thẻ">
              <Combobox
                id="f-tag"
                value={params.tag ?? ""}
                onChange={(v) => setParam({ tag: v || undefined })}
                options={options.tags}
                allLabel="Tất cả thẻ"
              />
            </Field>
            <Field id="f-consent" label="Đồng ý nhận tin">
              <Select
                value={params.consent ?? "all"}
                onValueChange={(v) => setParam({ consent: v === "all" ? undefined : v })}
              >
                <SelectTrigger id="f-consent" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  <SelectItem value="email">Đồng ý nhận email</SelectItem>
                  <SelectItem value="zns">Đồng ý nhận ZNS</SelectItem>
                  <SelectItem value="none">Không đồng ý kênh nào</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id="f-status" label="Trạng thái">
              <Select
                value={params.status ?? "all"}
                onValueChange={(v) => setParam({ status: v === "all" ? undefined : v })}
              >
                <SelectTrigger id="f-status" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                  <SelectItem value="LOCKED">Đã khoá</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id="f-role" label="Vai trò">
              <Select
                value={params.role ?? "all"}
                onValueChange={(v) => setParam({ role: v === "all" ? undefined : v })}
              >
                <SelectTrigger id="f-role" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {ACCOUNT_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {ROLE_INFO[role].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="f-profile" label="Hồ sơ">
              <Select
                value={params.profile ?? "all"}
                onValueChange={(v) => setParam({ profile: v === "all" ? undefined : v })}
              >
                <SelectTrigger id="f-profile" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  <SelectItem value="yes">Đã hoàn thiện hồ sơ</SelectItem>
                  <SelectItem value="no">Chưa có hồ sơ</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <TextField
                id="f-from"
                label="Đăng ký từ"
                type="date"
                defaultValue={params.from}
                onBlur={(e) => setParam({ from: e.target.value || undefined })}
              />
              <TextField
                id="f-to"
                label="Đến"
                type="date"
                defaultValue={params.to}
                onBlur={(e) => setParam({ to: e.target.value || undefined })}
              />
            </div>
            <TextField
              id="f-mincv"
              label="Số CV tối thiểu"
              type="number"
              min={0}
              defaultValue={params.minCv}
              onBlur={(e) => setParam({ minCv: e.target.value && e.target.value !== "0" ? e.target.value : undefined })}
            />
            {perms.interest ? (
              <>
                <p className="col-span-full border-t pt-3 text-xs font-semibold text-muted-foreground">
                  Nhu cầu tìm việc (từ Kết nối AI)
                </p>
                <Field id="f-seeking" label="Đang tìm việc">
                  <Select
                    value={params.seeking ?? "all"}
                    onValueChange={(v) => setParam({ seeking: v === "all" ? undefined : v })}
                  >
                    <SelectTrigger id="f-seeking" className="h-10 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả</SelectItem>
                      <SelectItem value="yes">Đang tìm việc</SelectItem>
                      <SelectItem value="no">Không tra cứu gần đây</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field id="f-ifield" label="Ngành quan tâm">
                  <Combobox
                    id="f-ifield"
                    value={params.iField ?? ""}
                    onChange={(v) => setParam({ iField: v || undefined })}
                    options={options.fields}
                    allLabel="Tất cả ngành"
                  />
                </Field>
                <Field id="f-irole" label="Vị trí quan tâm">
                  <Combobox
                    id="f-irole"
                    value={params.iRole ?? ""}
                    onChange={(v) => setParam({ iRole: v || undefined })}
                    options={options.roles}
                    allLabel="Tất cả vị trí"
                  />
                </Field>
                <Field id="f-icompany" label="Công ty quan tâm">
                  <Combobox
                    id="f-icompany"
                    value={params.iCompany ?? ""}
                    onChange={(v) => setParam({ iCompany: v || undefined })}
                    options={options.companies}
                    allLabel="Tất cả công ty"
                  />
                </Field>
                <Field id="f-iprovince" label="Khu vực quan tâm">
                  <ProvincePicker
                    id="f-iprovince"
                    value={params.iProvince ?? ""}
                    onChange={(v) => setParam({ iProvince: v || undefined })}
                    provinces={options.provinces}
                    leading={[{ value: "", label: "Tất cả khu vực" }]}
                  />
                </Field>
                <Field id="f-ilevel" label="Cấp bậc quan tâm">
                  <Select
                    value={params.iLevel ?? "all"}
                    onValueChange={(v) => setParam({ iLevel: v === "all" ? undefined : v })}
                  >
                    <SelectTrigger id="f-ilevel" className="h-10 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả cấp bậc</SelectItem>
                      {SENIORITIES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {SENIORITY_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </>
            ) : null}
          </div>
        ) : null}
      </section>

      {ids.length ? (
        <div
          className="glass sticky top-20 z-10 flex flex-wrap items-center gap-2 rounded-3xl px-4 py-2.5"
          role="toolbar"
          aria-label="Thao tác hàng loạt"
        >
          <strong className="mr-2 text-sm">Đã chọn {formatNumber(ids.length)}</strong>
          {perms.edit && options.tags.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={pending}>
                  <Icon icon={Tag01Icon} /> Thẻ <Icon icon={ArrowDown01Icon} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
                <DropdownMenuLabel>Gắn thẻ</DropdownMenuLabel>
                {options.tags.map((t) => (
                  <DropdownMenuItem
                    key={`a-${t.id}`}
                    onSelect={() => run(() => tagCandidates({ userIds: ids, tagId: t.id }))}
                  >
                    <TagChip name={t.name} color={t.color} />
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Bỏ thẻ</DropdownMenuLabel>
                {options.tags.map((t) => (
                  <DropdownMenuItem
                    key={`r-${t.id}`}
                    onSelect={() => run(() => tagCandidates({ userIds: ids, tagId: t.id, remove: true }))}
                  >
                    <Icon icon={Cancel01Icon} /> {t.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {perms.edit ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => run(() => setCandidatesLocked({ userIds: ids, locked: true }))}
              >
                <Icon icon={LockIcon} /> Khoá
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => run(() => setCandidatesLocked({ userIds: ids, locked: false }))}
              >
                <Icon icon={SquareLock02Icon} /> Mở khoá
              </Button>
            </>
          ) : null}
          {perms.exp ? (
            <Button variant="outline" size="sm" disabled={pending} onClick={() => setExportOpen("selected")}>
              <Icon icon={Download01Icon} /> Xuất CSV
            </Button>
          ) : null}
          {perms.del ? (
            <Button variant="destructive" size="sm" disabled={pending} onClick={() => setDelOpen(true)}>
              <Icon icon={Delete02Icon} /> Xoá
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>
            Bỏ chọn
          </Button>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={UserMultipleIcon}
            title={activeFilterCount || params.q ? "Không có ứng viên khớp bộ lọc" : "Chưa có ứng viên"}
            description={
              activeFilterCount || params.q
                ? "Tìm theo tên cần gõ đúng từ (ví dụ: Minh Anh). Bạn thử bỏ bớt điều kiện."
                : "Ứng viên sẽ xuất hiện khi đăng ký và đồng ý điều khoản."
            }
            action={
              activeFilterCount || params.q ? (
                <Button variant="outline" size="lg" onClick={() => router.push(pathname)}>
                  Xoá bộ lọc
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Bảng - từ md trở lên */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="w-10 px-4 py-3">
                      <Checkbox
                        aria-label="Chọn tất cả trên trang"
                        checked={allChecked}
                        onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
                      />
                    </th>
                    <th className="px-3 py-3">Ứng viên</th>
                    <th className="px-3 py-3">Lĩnh vực</th>
                    <th className="px-3 py-3">Trường</th>
                    <th className="px-3 py-3 text-right">CV</th>
                    <th className="px-3 py-3">Nhận tin</th>
                    <th className="px-3 py-3">Thẻ</th>
                    <th className="px-3 py-3">Đăng ký</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      className={cn("border-b last:border-0 hover:bg-muted/40", selected.has(r.id) && "bg-primary/5")}
                    >
                      <td className="px-4 py-3">
                        <Checkbox
                          aria-label={`Chọn ${r.name}`}
                          checked={selected.has(r.id)}
                          onCheckedChange={(v) => {
                            const n = new Set(selected);
                            if (v) n.add(r.id);
                            else n.delete(r.id);
                            setSelected(n);
                          }}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          prefetch={false}
                          href={`/admin/ung-vien/${r.id}`}
                          className="group flex items-center gap-3"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                            {initials(r.name)}
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold group-hover:text-primary">
                              {r.name}
                              {r.status === "LOCKED" ? <ToneBadge tone="danger">Đã khoá</ToneBadge> : null}
                              {r.isAdmin ? <ToneBadge tone="info">Admin</ToneBadge> : null}
                              {r.roles
                                .filter((role) => role !== "CANDIDATE")
                                .map((role) => (
                                  <ToneBadge key={role} tone="warning">
                                    {ROLE_INFO[role].label}
                                  </ToneBadge>
                                ))}
                              {r.jobSeeking ? <ToneBadge tone="success">Đang tìm việc</ToneBadge> : null}
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              {r.email}
                              {r.phone ? (
                                <>
                                  {" "}
                                  · <span className="font-mono">{r.phone}</span>
                                </>
                              ) : null}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex max-w-56 flex-wrap gap-1">
                          {r.fields.length ? (
                            r.fields.slice(0, 2).map((f) => <ToneBadge key={f}>{f}</ToneBadge>)
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                          {r.fields.length > 2 ? <ToneBadge>+{r.fields.length - 2}</ToneBadge> : null}
                        </div>
                      </td>
                      <td className="max-w-48 truncate px-3 py-3">
                        {r.school ?? <span className="text-muted-foreground">-</span>}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular">{r.cvCount}</td>
                      <td className="px-3 py-3">
                        {r.marketingEmail || r.marketingZns ? (
                          <ToneBadge tone="success">
                            {[r.marketingEmail && "Email", r.marketingZns && "ZNS"].filter(Boolean).join(" · ")}
                          </ToneBadge>
                        ) : (
                          <ToneBadge>Không</ToneBadge>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex max-w-48 flex-wrap gap-1">
                          {r.tags.map((t) => (
                            <TagChip key={t.id} name={t.name} color={t.color} />
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-muted-foreground">{formatDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Thẻ - điện thoại */}
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Checkbox
                    aria-label={`Chọn ${r.name}`}
                    className="mt-1"
                    checked={selected.has(r.id)}
                    onCheckedChange={(v) => {
                      const n = new Set(selected);
                      if (v) n.add(r.id);
                      else n.delete(r.id);
                      setSelected(n);
                    }}
                  />
                  <Link
                    prefetch={false}
                    href={`/admin/ung-vien/${r.id}`}
                    className="flex min-w-0 flex-1 flex-col gap-1.5"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                      {r.name}
                      {r.status === "LOCKED" ? <ToneBadge tone="danger">Đã khoá</ToneBadge> : null}
                      {r.jobSeeking ? <ToneBadge tone="success">Đang tìm việc</ToneBadge> : null}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{r.email}</span>
                    <span className="flex flex-wrap gap-1">
                      {r.fields.slice(0, 2).map((f) => (
                        <ToneBadge key={f}>{f}</ToneBadge>
                      ))}
                      {r.tags.map((t) => (
                        <TagChip key={t.id} name={t.name} color={t.color} />
                      ))}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.cvCount} CV · đăng ký {formatDate(r.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />

      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title={`Xoá ${formatNumber(ids.length)} ứng viên?`}
        description="Hồ sơ, CV và JD sẽ bị xoá vĩnh viễn, không khôi phục được. Bằng chứng đồng ý và nhật ký được giữ ở dạng đã tách danh tính."
        confirmLabel="Xoá vĩnh viễn"
        confirmText="XOA"
        reauth
        onConfirm={async (code) => {
          const r = await run(() => deleteCandidates({ userIds: ids, code: code ?? "" }));
          if (r.ok) setSelected(new Set());
          return r.ok;
        }}
      />
      <ConfirmDialog
        open={exportOpen !== null}
        onOpenChange={(o) => !o && setExportOpen(null)}
        title={
          exportOpen === "selected"
            ? `Xuất ${formatNumber(ids.length)} ứng viên ra CSV?`
            : "Xuất ứng viên theo bộ lọc ra CSV?"
        }
        description="File chứa dữ liệu cá nhân. Chỉ lưu ở nơi an toàn và xoá khi không còn cần. Thao tác được ghi vào nhật ký kiểm toán."
        confirmLabel="Xuất CSV"
        destructive={false}
        reauth
        onConfirm={async (code) => {
          const r = await run(
            () =>
              exportCandidatesCsv({ code: code ?? "", ...(exportOpen === "selected" ? { userIds: ids } : { filter }) }),
            { refresh: false },
          );
          if (r.ok) downloadText(r.data.csv, r.data.filename);
          return r.ok;
        }}
      />
      <ResponsiveDialog
        open={segOpen}
        onOpenChange={setSegOpen}
        title="Lưu thành phân khúc"
        description={`Phân khúc dùng bộ lọc hiện tại (${formatNumber(total)} ứng viên lúc này) để gửi chiến dịch.`}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setSegOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || segName.trim().length < 2 || segCode.length !== 6}
              onClick={async () => {
                const r = await run(() => saveSegment({ name: segName, filter, code: segCode }), { refresh: false });
                if (r.ok) {
                  setSegOpen(false);
                  setSegName("");
                  setSegCode("");
                }
              }}
            >
              Lưu phân khúc
            </Button>
          </>
        }
      >
        <TextField
          id="seg-name"
          label="Tên phân khúc"
          value={segName}
          onChange={(e) => setSegName(e.target.value)}
          placeholder="VD: Digital Marketing - đồng ý email"
        />
        <ReauthField value={segCode} onChange={setSegCode} />
      </ResponsiveDialog>
    </div>
  );
}
