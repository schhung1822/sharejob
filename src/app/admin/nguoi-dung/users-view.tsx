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
import { ROLE_INFO, type AccountRole } from "@/lib/account-role";
import type { CandidateFilter } from "@/server/candidates/filter";
import { PROGRAM_STATUS } from "@/lib/collaborator";
import { EMPLOYER_STATUS_LABELS, EMPLOYER_STATUS_TONES, type EmployerStatus } from "@/lib/employer-verify";
import { USER_TABS, hasCandidateFilters, userTabHref, type UserTab } from "@/lib/user-tabs";
import { SENIORITIES, SENIORITY_LABELS } from "@/server/knowledge/schema";
import { ProvincePicker } from "../tri-thuc/_components/province-picker";
import type { ProvinceOpt } from "../tri-thuc/_components/values";
import { deleteCandidates, exportCandidatesCsv, setCandidatesLocked, tagCandidates } from "@/server/admin/candidates";
import { saveSegment } from "@/server/messaging/actions";
import { Combobox } from "../_components/combobox";
import { downloadText, Field, TextField, useAction } from "../_components/client";
import { Pagination, TagChip, ToneBadge } from "../_components/ui";

export type UserRow = {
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
  /** Tên vai trò quản trị, null = không phải quản trị viên */
  adminRole: string | null;
  roles: AccountRole[];
  /** Dùng Kết nối AI tra cứu trong mcp.jobSeekingDays ngày gần nhất. */
  jobSeeking: boolean;
  lastLogin: string | null;
  companies: Array<{ name: string; status: EmployerStatus }>;
  livePostings: number;
  program: { status: keyof typeof PROGRAM_STATUS; referrals: number; placements: number } | null;
};

type ColumnId =
  | "roles"
  | "adminRole"
  | "otherRoles"
  | "company"
  | "postings"
  | "program"
  | "referrals"
  | "placements"
  | "fields"
  | "school"
  | "cvs"
  | "marketing"
  | "tags"
  | "createdAt"
  | "lastLogin";

/** Mỗi mục chỉ hiện cột có nghĩa với vai trò đó. */
const COLUMNS: Record<UserTab, ColumnId[]> = {
  ALL: ["roles", "marketing", "tags", "createdAt", "lastLogin"],
  CANDIDATE: ["fields", "school", "cvs", "marketing", "tags", "createdAt"],
  EMPLOYER: ["company", "postings", "tags", "createdAt", "lastLogin"],
  COLLABORATOR: ["program", "referrals", "placements", "createdAt", "lastLogin"],
  ADMIN: ["adminRole", "otherRoles", "createdAt", "lastLogin"],
  NONE: ["marketing", "tags", "createdAt", "lastLogin"],
};
const COLUMN_LABELS: Record<ColumnId, string> = {
  roles: "Vai trò",
  adminRole: "Quyền quản trị",
  otherRoles: "Vai trò khác",
  company: "Doanh nghiệp",
  postings: "Tin đang hiển thị",
  program: "Chương trình",
  referrals: "Hồ sơ giới thiệu",
  placements: "Đã đi làm",
  fields: "Lĩnh vực",
  school: "Trường",
  cvs: "CV",
  marketing: "Nhận tin",
  tags: "Thẻ",
  createdAt: "Đăng ký",
  lastLogin: "Đăng nhập",
};
const NUMERIC: ReadonlySet<ColumnId> = new Set(["postings", "referrals", "placements", "cvs"]);
const dash = <span className="text-muted-foreground">-</span>;

function RoleBadges({ row }: { row: UserRow }) {
  if (!row.roles.length && !row.adminRole) return <ToneBadge>Chưa chọn</ToneBadge>;
  return (
    <span className="flex flex-wrap gap-1">
      {row.roles.map((role) => (
        <ToneBadge key={role} tone={ROLE_TONES[role]}>
          {ROLE_INFO[role].label}
        </ToneBadge>
      ))}
      {row.adminRole ? <ToneBadge tone="info">Quản trị viên</ToneBadge> : null}
    </span>
  );
}
const ROLE_TONES = { CANDIDATE: "neutral", EMPLOYER: "brand", COLLABORATOR: "warning" } as const;

function Company({ row }: { row: UserRow }) {
  const first = row.companies[0];
  if (!first) return <span className="text-muted-foreground">Chưa khai doanh nghiệp</span>;
  return (
    <span className="flex max-w-72 flex-col items-start gap-1">
      <span className="line-clamp-2 font-medium">
        {first.name}
        {row.companies.length > 1 ? ` và ${row.companies.length - 1} doanh nghiệp khác` : ""}
      </span>
      <ToneBadge tone={EMPLOYER_STATUS_TONES[first.status]}>{EMPLOYER_STATUS_LABELS[first.status]}</ToneBadge>
    </span>
  );
}

function Program({ row }: { row: UserRow }) {
  if (!row.program) return <ToneBadge>Chưa đăng ký chương trình</ToneBadge>;
  const s = PROGRAM_STATUS[row.program.status];
  return <ToneBadge tone={s.tone}>{s.label}</ToneBadge>;
}

function cell(id: ColumnId, r: UserRow): React.ReactNode {
  switch (id) {
    case "roles":
      return <RoleBadges row={r} />;
    case "adminRole":
      return <ToneBadge tone="info">{r.adminRole}</ToneBadge>;
    case "otherRoles":
      return r.roles.length ? <RoleBadges row={{ ...r, adminRole: null }} /> : dash;
    case "company":
      return <Company row={r} />;
    case "postings":
      return formatNumber(r.livePostings);
    case "program":
      return <Program row={r} />;
    case "referrals":
      return formatNumber(r.program?.referrals ?? 0);
    case "placements":
      return formatNumber(r.program?.placements ?? 0);
    case "fields":
      return r.fields.length ? (
        <span className="flex max-w-56 flex-wrap gap-1">
          {r.fields.slice(0, 2).map((f) => (
            <ToneBadge key={f}>{f}</ToneBadge>
          ))}
          {r.fields.length > 2 ? <ToneBadge>+{r.fields.length - 2}</ToneBadge> : null}
        </span>
      ) : (
        dash
      );
    case "school":
      return r.school ?? dash;
    case "cvs":
      return formatNumber(r.cvCount);
    case "marketing":
      return r.marketingEmail || r.marketingZns ? (
        <ToneBadge tone="success">
          {[r.marketingEmail && "Email", r.marketingZns && "ZNS"].filter(Boolean).join(" · ")}
        </ToneBadge>
      ) : (
        <ToneBadge>Không</ToneBadge>
      );
    case "tags":
      return r.tags.length ? (
        <span className="flex max-w-48 flex-wrap gap-1">
          {r.tags.map((t) => (
            <TagChip key={t.id} name={t.name} color={t.color} />
          ))}
        </span>
      ) : (
        dash
      );
    case "createdAt":
      return <span className="font-mono text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>;
    case "lastLogin":
      return <span className="text-xs whitespace-nowrap text-muted-foreground">{r.lastLogin ?? "Chưa có"}</span>;
  }
}

/** Dòng tóm tắt trên thẻ ở điện thoại. */
function summary(tab: UserTab, r: UserRow): string {
  const joined = `đăng ký ${formatDate(r.createdAt)}`;
  if (tab === "CANDIDATE") return `${formatNumber(r.cvCount)} CV · ${joined}`;
  if (tab === "EMPLOYER") return `${formatNumber(r.livePostings)} tin đang hiển thị · ${joined}`;
  if (tab === "COLLABORATOR" && r.program)
    return `${formatNumber(r.program.referrals)} hồ sơ giới thiệu · ${formatNumber(r.program.placements)} đã đi làm · ${joined}`;
  return `Đăng nhập: ${r.lastLogin ?? "chưa có"} · ${joined}`;
}

/** Tham số URL của bộ lọc (để đếm số điều kiện đang bật). */
const FILTER_PARAMS = [
  "field",
  "school",
  "tag",
  "consent",
  "status",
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

export function UsersView({
  tab,
  rows,
  total,
  page,
  pageSize,
  params,
  filter,
  options,
  perms,
}: {
  tab: UserTab;
  rows: UserRow[];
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
  perms: {
    edit: boolean;
    del: boolean;
    exp: boolean;
    segment: boolean;
    interest: boolean;
    jobs: boolean;
    referrals: boolean;
  };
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
  const noun = USER_TABS.find((t) => t.id === tab)!.noun;
  const candidateFilters = hasCandidateFilters(tab);
  const clearHref = userTabHref(tab, {});
  const columns = COLUMNS[tab].filter(
    (c) =>
      (perms.jobs || (c !== "company" && c !== "postings")) &&
      (perms.referrals || (c !== "program" && c !== "referrals" && c !== "placements")),
  );
  const selectable = perms.edit || perms.del || perms.exp;
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  };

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
              Tìm người dùng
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
                ? [{ label: "Xoá bộ lọc", icon: Cancel01Icon, onSelect: () => router.push(clearHref) }]
                : []),
            ]}
          />
          <span className="ml-auto text-sm text-muted-foreground tabular">
            {formatNumber(total)} {noun}
          </span>
        </div>

        {showFilters ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {candidateFilters ? (
              <>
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
              </>
            ) : null}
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
            {candidateFilters ? (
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
            ) : null}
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
            {candidateFilters ? (
              <TextField
                id="f-mincv"
                label="Số CV tối thiểu"
                type="number"
                min={0}
                defaultValue={params.minCv}
                onBlur={(e) =>
                  setParam({ minCv: e.target.value && e.target.value !== "0" ? e.target.value : undefined })
                }
              />
            ) : null}
            {candidateFilters && perms.interest ? (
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
            title={activeFilterCount || params.q ? `Không có ${noun} khớp bộ lọc` : `Chưa có ${noun}`}
            description={
              activeFilterCount || params.q
                ? "Tìm theo tên cần gõ đúng từ (ví dụ: Minh Anh). Bạn thử bỏ bớt điều kiện."
                : "Tài khoản xuất hiện ở đây sau khi đăng ký và chọn vai trò."
            }
            action={
              activeFilterCount || params.q ? (
                <Button variant="outline" size="lg" onClick={() => router.push(clearHref)}>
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
                    {selectable ? (
                      <th className="w-10 px-4 py-3">
                        <Checkbox
                          aria-label="Chọn tất cả trên trang"
                          checked={allChecked}
                          onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
                        />
                      </th>
                    ) : null}
                    <th className={cn("px-3 py-3", !selectable && "pl-5")}>Người dùng</th>
                    {columns.map((c) => (
                      <th key={c} className={cn("px-3 py-3", NUMERIC.has(c) && "text-right")}>
                        {COLUMN_LABELS[c]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      className={cn("border-b last:border-0 hover:bg-muted/40", selected.has(r.id) && "bg-primary/5")}
                    >
                      {selectable ? (
                        <td className="px-4 py-3">
                          <Checkbox
                            aria-label={`Chọn ${r.name}`}
                            checked={selected.has(r.id)}
                            onCheckedChange={(v) => toggle(r.id, Boolean(v))}
                          />
                        </td>
                      ) : null}
                      <td className={cn("px-3 py-3", !selectable && "pl-5")}>
                        <Link
                          prefetch={false}
                          href={`/admin/nguoi-dung/${r.id}`}
                          className="group flex items-center gap-3"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                            {initials(r.name)}
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold group-hover:text-primary">
                              {r.name}
                              {r.status === "LOCKED" ? <ToneBadge tone="danger">Đã khoá</ToneBadge> : null}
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
                      {columns.map((c) => (
                        <td
                          key={c}
                          className={cn(
                            "px-3 py-3",
                            c === "school" && "max-w-48 truncate",
                            NUMERIC.has(c) && "text-right font-mono tabular",
                          )}
                        >
                          {cell(c, r)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Thẻ - điện thoại */}
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  {selectable ? (
                    <Checkbox
                      aria-label={`Chọn ${r.name}`}
                      className="mt-1"
                      checked={selected.has(r.id)}
                      onCheckedChange={(v) => toggle(r.id, Boolean(v))}
                    />
                  ) : null}
                  <Link
                    prefetch={false}
                    href={`/admin/nguoi-dung/${r.id}`}
                    className="flex min-w-0 flex-1 flex-col items-start gap-1.5"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                      {r.name}
                      {r.status === "LOCKED" ? <ToneBadge tone="danger">Đã khoá</ToneBadge> : null}
                      {r.jobSeeking ? <ToneBadge tone="success">Đang tìm việc</ToneBadge> : null}
                    </span>
                    <span className="max-w-full truncate text-xs text-muted-foreground">{r.email}</span>
                    {tab === "ALL" ? <RoleBadges row={r} /> : null}
                    {tab === "ADMIN" ? cell("adminRole", r) : null}
                    {tab === "EMPLOYER" && perms.jobs ? <Company row={r} /> : null}
                    {tab === "COLLABORATOR" && perms.referrals ? <Program row={r} /> : null}
                    {tab === "CANDIDATE" && r.fields.length ? cell("fields", r) : null}
                    {r.tags.length ? cell("tags", r) : null}
                    <span className="text-xs text-muted-foreground">{summary(tab, r)}</span>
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
        title={`Xoá ${formatNumber(ids.length)} người dùng?`}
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
            ? `Xuất ${formatNumber(ids.length)} người dùng ra CSV?`
            : `Xuất ${formatNumber(total)} ${noun} ra CSV?`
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
        description={`Phân khúc dùng bộ lọc hiện tại (${formatNumber(total)} ${noun} lúc này) để gửi chiến dịch.`}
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
