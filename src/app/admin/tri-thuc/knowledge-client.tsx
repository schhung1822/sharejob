"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive02Icon,
  Briefcase01Icon,
  Building03Icon,
  Cancel01Icon,
  CheckListIcon,
  Copy01Icon,
  Delete02Icon,
  Edit02Icon,
  Layout01Icon,
  MoreHorizontalIcon,
  RepeatIcon,
  Search01Icon,
  SentIcon,
  ViewOffSlashIcon,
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
import { cn } from "@/lib/utils";
import {
  CRITERIA_SCOPE_LABELS,
  KNOWLEDGE_STATUS_LABELS,
  NATIONWIDE_LABEL,
  SENIORITY_LABELS,
  type KnowledgeEntityType,
  type Seniority,
} from "@/server/knowledge/schema";
import { COMPANY_PUBLISH_PERMISSION_MESSAGE } from "@/server/knowledge/lint";
import {
  deleteEntityAction,
  duplicateEntityAction,
  saveCompanyAction,
  saveRoleAction,
  setStatusAction,
  takedownAction,
} from "@/server/knowledge/admin";
import { Combobox } from "../_components/combobox";
import { Field, TextAreaField, useAction } from "../_components/client";
import { Pagination, ToneBadge, type Tone } from "../_components/ui";
import { CompanyForm } from "./_components/company-form";
import { RoleForm } from "./_components/role-form";
import { SenioritySelect } from "./_components/inputs";
import { ProvincePicker, type LeadingOption } from "./_components/province-picker";
import { CompanyPublishGate } from "./_components/publish-gate";
import {
  NATIONWIDE_FILTER,
  REGIONS,
  REGION_LABELS,
  companyFormFromData,
  roleFormFromData,
  toCompanyData,
  toRoleData,
  type CompanyFormValue,
  type FieldErrors,
  type Opt,
  type ProvinceOpt,
  type RoleFormValue,
} from "./_components/values";

export type KStatus = keyof typeof KNOWLEDGE_STATUS_LABELS;

const STATUS_TONE: Record<KStatus, Tone> = { DRAFT: "neutral", PUBLISHED: "success", ARCHIVED: "warning" };

export function StatusBadge({ status }: { status: KStatus }) {
  return <ToneBadge tone={STATUS_TONE[status]}>{KNOWLEDGE_STATUS_LABELS[status]}</ToneBadge>;
}

/** "phiên bản N" - chữ Inter, số Geist Mono. */
export function VersionText({ version }: { version: number }) {
  return (
    <span>
      phiên bản <span className="font-mono tabular">{formatNumber(version)}</span>
    </span>
  );
}

const seniorityText = (s: string | null) => (s ? (SENIORITY_LABELS[s as Seniority] ?? s) : "Mọi cấp");

type Params = Record<string, string | undefined>;

/* ---------------- Điều hướng lọc/phân trang có trạng thái đang tải ---------------- */

type ListNav = { isPending: boolean; go: (url: string, replace?: boolean) => void };
const ListNavContext = React.createContext<ListNav | null>(null);

/** Bọc thanh lọc + kết quả: đổi lọc chạy trong transition, kết quả mờ đi khi đang tải. */
export function KnowledgeListShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const go = React.useCallback(
    (url: string, replace = false) =>
      startTransition(() => (replace ? router.replace(url, { scroll: false }) : router.push(url))),
    [router],
  );
  return <ListNavContext.Provider value={{ isPending, go }}>{children}</ListNavContext.Provider>;
}

/** Vùng kết quả: aria-busy + làm mờ khi đang tải bộ lọc mới. */
export function KnowledgeResults({ children }: { children: React.ReactNode }) {
  const nav = React.useContext(ListNavContext);
  return (
    <div
      aria-busy={nav?.isPending || undefined}
      className={cn("flex flex-col gap-4 transition-opacity", nav?.isPending && "pointer-events-none opacity-60")}
    >
      {children}
    </div>
  );
}

function useSetParam(params: Params) {
  const router = useRouter();
  const pathname = usePathname();
  const nav = React.useContext(ListNavContext);
  return React.useCallback(
    (patch: Params, opts: { replace?: boolean } = {}) => {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
      const url = `${pathname}${sp.toString() ? `?${sp}` : ""}`;
      if (nav) nav.go(url, opts.replace);
      else if (opts.replace) router.replace(url, { scroll: false });
      else router.push(url);
    },
    [params, pathname, router, nav],
  );
}

const CLEARED = {
  q: undefined,
  field: undefined,
  status: undefined,
  scope: undefined,
  province: undefined,
  region: undefined,
};
const isFiltered = (p: Params) => Boolean(p.q || p.field || p.status || p.scope || p.province || p.region);

/* ---------------- Thanh lọc ---------------- */

export function KnowledgeToolbar({
  params,
  fields,
  total,
  unit,
  searchPlaceholder,
  showScope = false,
  provinces,
  nationwideFilter = false,
}: {
  params: Params;
  fields: Opt[];
  total: number;
  unit: string;
  searchPlaceholder: string;
  showScope?: boolean;
  /** Có → hiện bộ lọc miền + tỉnh/thành. */
  provinces?: ProvinceOpt[];
  /** Thêm lựa chọn "Toàn quốc" (bộ tiêu chí không gắn tỉnh). */
  nationwideFilter?: boolean;
}) {
  const setParam = useSetParam(params);
  const [q, setQ] = React.useState(params.q ?? "");
  const active = isFiltered(params);
  const locationLeading: LeadingOption[] = [
    { value: "", label: "Mọi nơi làm việc" },
    ...(nationwideFilter ? [{ value: NATIONWIDE_FILTER, label: NATIONWIDE_LABEL, hint: "Không gắn tỉnh" }] : []),
  ];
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
          <label htmlFor="kn-field" className="sr-only">
            Ngành
          </label>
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
            <SelectTrigger aria-label="Mức áp dụng" className="h-10 w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi mức</SelectItem>
              {(Object.keys(CRITERIA_SCOPE_LABELS) as Array<keyof typeof CRITERIA_SCOPE_LABELS>).map((s) => (
                <SelectItem key={s} value={s}>
                  Mức {CRITERIA_SCOPE_LABELS[s].toLowerCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {provinces ? (
          <>
            <Select
              value={params.region ?? "all"}
              onValueChange={(v) => setParam({ region: v === "all" ? undefined : v, province: undefined })}
            >
              <SelectTrigger aria-label="Miền" className="h-10 w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Mọi miền</SelectItem>
                {REGIONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {REGION_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="w-full sm:w-56">
              <label htmlFor="kn-province" className="sr-only">
                Nơi làm việc
              </label>
              <ProvincePicker
                id="kn-province"
                value={params.province ?? ""}
                onChange={(v) => setParam({ province: v || undefined, region: undefined })}
                provinces={provinces}
                leading={locationLeading}
              />
            </div>
          </>
        ) : null}
        {active ? (
          <Button
            variant="ghost"
            size="lg"
            onClick={() => {
              setQ("");
              setParam(CLEARED);
            }}
          >
            <Icon icon={Cancel01Icon} /> Xoá bộ lọc
          </Button>
        ) : null}
        <span className="ml-auto text-sm text-muted-foreground tabular">
          {formatNumber(total)} {unit}
        </span>
      </div>
    </section>
  );
}

/** Trạng thái trống: có lọc → nút "Xoá bộ lọc"; không lọc → CTA (outline, vì nút chính đã ở đầu trang). */
function ListEmpty({
  params,
  icon,
  title,
  filteredTitle,
  description,
  action,
}: {
  params: Params;
  icon: React.ComponentProps<typeof EmptyState>["icon"];
  title: string;
  filteredTitle: string;
  description: string;
  action: React.ReactNode;
}) {
  const setParam = useSetParam(params);
  const filtered = isFiltered(params);
  return (
    <EmptyState
      icon={icon}
      title={filtered ? filteredTitle : title}
      description={filtered ? "Bạn thử bỏ bớt điều kiện lọc." : description}
      action={
        filtered ? (
          <Button variant="outline" size="lg" onClick={() => setParam(CLEARED)}>
            <Icon icon={Cancel01Icon} /> Xoá bộ lọc
          </Button>
        ) : (
          action
        )
      }
    />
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
  /** Công ty hoặc tiêu chí phạm vi Công ty: xuất bản cần quyền + xác nhận; có "Tạm ẩn (khiếu nại)". */
  companyContent?: boolean;
};

function RowActions({
  row,
  onEdit,
  editHref,
  canDuplicate,
  seniority,
  canPublishCompany = false,
  provinceId,
  provinces,
}: {
  row: RowRef;
  onEdit?: () => void;
  editHref?: string;
  canDuplicate?: boolean;
  seniority?: string | null;
  canPublishCompany?: boolean;
  /** Tiêu chí: nơi làm việc của bản gốc (null = Toàn quốc) - cho phép nhân bản sang tỉnh khác. */
  provinceId?: string | null;
  provinces?: ProvinceOpt[];
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [dialog, setDialog] = React.useState<null | "delete" | "duplicate" | "unpublish" | "publish" | "takedown">(
    null,
  );
  const [dupLevel, setDupLevel] = React.useState<Seniority | "">("");
  const [dupProvince, setDupProvince] = React.useState(provinceId ?? "");
  const withProvince = row.type === "criteria" && Boolean(provinces);
  const [attested, setAttested] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [reasonError, setReasonError] = React.useState<string | undefined>();
  const close = () => setDialog(null);
  const setStatus = (status: KStatus, attest?: boolean) =>
    run(() => setStatusAction({ type: row.type, id: row.id, status, attest }));
  const blockedPublish = row.companyContent && !canPublishCompany;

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
        <DropdownMenuContent align="end" className="w-60">
          {row.status !== "PUBLISHED" ? (
            <DropdownMenuItem
              disabled={blockedPublish}
              onSelect={() => {
                if (row.companyContent) {
                  setAttested(false);
                  setDialog("publish");
                } else void setStatus("PUBLISHED");
              }}
            >
              <Icon icon={SentIcon} />
              <span className="flex flex-col">
                Xuất bản
                {blockedPublish ? (
                  <span className="text-xs text-muted-foreground">{COMPANY_PUBLISH_PERMISSION_MESSAGE}</span>
                ) : null}
              </span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setDialog("unpublish")}>
              <Icon icon={RepeatIcon} /> Gỡ xuất bản
            </DropdownMenuItem>
          )}
          {row.status !== "ARCHIVED" ? (
            <DropdownMenuItem onSelect={() => void setStatus("ARCHIVED")}>
              <Icon icon={Archive02Icon} /> Lưu trữ
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => void setStatus("DRAFT")}>
              <Icon icon={Archive02Icon} /> Khôi phục về bản nháp
            </DropdownMenuItem>
          )}
          {row.companyContent && row.status !== "ARCHIVED" ? (
            <DropdownMenuItem
              onSelect={() => {
                setReason("");
                setReasonError(undefined);
                setDialog("takedown");
              }}
            >
              <Icon icon={ViewOffSlashIcon} /> Tạm ẩn (khiếu nại)
            </DropdownMenuItem>
          ) : null}
          {canDuplicate ? (
            <DropdownMenuItem
              onSelect={() => {
                setDupLevel("");
                setDupProvince(provinceId ?? "");
                setDialog("duplicate");
              }}
            >
              <Icon icon={Copy01Icon} />{" "}
              {withProvince ? "Nhân bản sang cấp bậc / nơi khác" : "Nhân bản sang cấp bậc khác"}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
            <Icon icon={Delete02Icon} /> Xoá
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && close()}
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

      <ConfirmDialog
        open={dialog === "unpublish"}
        onOpenChange={(o) => !o && close()}
        title={`Gỡ xuất bản "${row.name}"?`}
        description="Mục chuyển về bản nháp và biến mất khỏi câu trả lời MCP ngay lập tức."
        confirmLabel="Gỡ xuất bản"
        destructive={false}
        onConfirm={async () => (await setStatus("DRAFT")).ok}
      />

      <ResponsiveDialog
        open={dialog === "publish"}
        onOpenChange={(o) => !o && close()}
        title={`Xuất bản "${row.name}"?`}
        description="Nội dung về công ty sẽ hiển thị cho ứng dụng AI của người dùng qua MCP."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={close}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !attested || !canPublishCompany}
              onClick={async () => {
                const r = await setStatus("PUBLISHED", true);
                if (r.ok) close();
              }}
            >
              <Icon icon={SentIcon} /> Xuất bản
            </Button>
          </>
        }
      >
        <div className="pb-2">
          <CompanyPublishGate
            id={`attest-${row.id}`}
            canPublish={canPublishCompany}
            attested={attested}
            onAttestedChange={setAttested}
          />
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={dialog === "takedown"}
        onOpenChange={(o) => !o && close()}
        title={`Tạm ẩn "${row.name}"?`}
        description={
          row.type === "company"
            ? "Công ty và mọi bộ tiêu chí của công ty được chuyển sang Lưu trữ, biến mất khỏi MCP ngay. Dùng khi có khiếu nại hoặc yêu cầu gỡ."
            : "Bộ tiêu chí được chuyển sang Lưu trữ, biến mất khỏi MCP ngay. Dùng khi có khiếu nại hoặc yêu cầu gỡ."
        }
        footer={
          <>
            <Button variant="outline" size="lg" onClick={close}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || reason.trim().length < 3}
              onClick={async () => {
                const type = row.type === "company" ? "company" : "criteria";
                const r = await run(() => takedownAction({ type, id: row.id, reason }));
                if (r.ok) close();
                else setReasonError(r.fieldErrors?.reason);
              }}
            >
              <Icon icon={ViewOffSlashIcon} /> Tạm ẩn
            </Button>
          </>
        }
      >
        <div className="pb-2">
          <TextAreaField
            id={`takedown-${row.id}`}
            label="Lý do hoặc mã khiếu nại"
            rows={3}
            maxLength={300}
            value={reason}
            error={reasonError}
            hint="Ghi vào nhật ký kiểm toán. Không ghi thông tin cá nhân của người khiếu nại."
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </ResponsiveDialog>

      {canDuplicate ? (
        <ResponsiveDialog
          open={dialog === "duplicate"}
          onOpenChange={(o) => !o && close()}
          title={withProvince ? "Nhân bản sang cấp bậc / nơi làm việc khác" : "Nhân bản sang cấp bậc khác"}
          description={`Tạo bản nháp từ "${row.name}" rồi mở để bạn chỉnh cho ${withProvince ? "cấp bậc hoặc nơi làm việc mới" : "cấp bậc mới"}.`}
          footer={
            <>
              <Button variant="outline" size="lg" onClick={close}>
                Huỷ
              </Button>
              <Button
                variant="brand"
                size="lg"
                disabled={
                  pending ||
                  ((dupLevel || null) === (seniority ?? null) && (!withProvince || dupProvince === (provinceId ?? "")))
                }
                onClick={async () => {
                  const type = row.type === "criteria" ? "criteria" : "guideline";
                  const r = await run(
                    () =>
                      duplicateEntityAction({
                        type,
                        id: row.id,
                        seniority: dupLevel || null,
                        ...(withProvince ? { provinceId: dupProvince || null } : {}),
                      }),
                    { refresh: false },
                  );
                  if (r.ok) {
                    close();
                    router.push(`/admin/tri-thuc/${type === "criteria" ? "tieu-chi" : "bo-cuc"}/${r.data.id}`);
                  }
                }}
              >
                <Icon icon={Copy01Icon} /> Tạo bản sao
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4 pb-2">
            <Field
              id="dup-level"
              label="Cấp bậc của bản sao"
              hint={`Bản gốc: ${seniorityText(seniority ?? null)}. Mỗi đối tượng chỉ có một bộ cho mỗi cấp bậc${withProvince ? " và nơi làm việc" : ""}.`}
            >
              <SenioritySelect id="dup-level" value={dupLevel} onChange={setDupLevel} />
            </Field>
            {withProvince && provinces ? (
              <Field
                id="dup-province"
                label="Nơi làm việc của bản sao"
                hint={`Bản gốc: ${provinceId ? (provinces.find((p) => p.id === provinceId)?.name ?? "-") : NATIONWIDE_LABEL}.`}
              >
                <ProvincePicker id="dup-province" value={dupProvince} onChange={setDupProvince} provinces={provinces} />
              </Field>
            ) : null}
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

/**
 * Nút lưu cho form tri thức: "Lưu bản nháp" (phụ) + "Lưu & xuất bản" (chính).
 * - Mục đang xuất bản: nút phụ là "Lưu, gỡ xuất bản" và hỏi xác nhận (gỡ khỏi MCP ngay).
 * - `publishDisabledReason`: khoá nút xuất bản (VD thiếu quyền / chưa tích ô xác nhận nội dung công ty).
 */
export function SaveButtons({
  pending,
  status,
  disabled,
  publishDisabled,
  onCancel,
  onSave,
  hidePrimary,
  hideSecondary,
}: {
  pending: boolean;
  status?: KStatus | null;
  disabled?: boolean;
  publishDisabled?: boolean;
  onCancel?: () => void;
  /** publish: true = xuất bản, false = bản nháp. */
  onSave: (publish: boolean) => void;
  hidePrimary?: boolean;
  hideSecondary?: boolean;
}) {
  const [confirm, setConfirm] = React.useState(false);
  const published = status === "PUBLISHED";
  return (
    <>
      {onCancel ? (
        <Button variant="ghost" size="lg" onClick={onCancel}>
          Huỷ
        </Button>
      ) : null}
      {hideSecondary ? null : (
        <Button
          variant="outline"
          size="lg"
          disabled={pending || disabled}
          onClick={() => (published ? setConfirm(true) : onSave(false))}
        >
          {published ? "Lưu, gỡ xuất bản" : "Lưu bản nháp"}
        </Button>
      )}
      {hidePrimary ? null : (
        <Button
          variant="brand"
          size="lg"
          disabled={pending || disabled || publishDisabled}
          onClick={() => onSave(true)}
        >
          <Icon icon={SentIcon} /> {pending ? "Đang lưu..." : "Lưu & xuất bản"}
        </Button>
      )}
      <UnpublishConfirm open={confirm} onOpenChange={setConfirm} onConfirm={() => onSave(false)} />
    </>
  );
}

/** Xác nhận "Lưu, gỡ xuất bản" (gỡ khỏi MCP ngay). */
export function UnpublishConfirm({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Lưu và gỡ xuất bản?"
      description="Mục chuyển về bản nháp và biến mất khỏi câu trả lời MCP ngay lập tức."
      confirmLabel="Lưu, gỡ xuất bản"
      destructive={false}
      onConfirm={() => onConfirm()}
    />
  );
}

/** Đóng dialog form: nếu có thay đổi chưa lưu thì hỏi trước. */
function useDialogDiscard<T>(edit: T | null, setEdit: (v: T | null) => void, baseline: React.RefObject<string>) {
  const [ask, setAsk] = React.useState(false);
  const dirty = edit !== null && JSON.stringify(edit) !== baseline.current;
  const requestClose = () => (dirty ? setAsk(true) : setEdit(null));
  const dialog = (
    <ConfirmDialog
      open={ask}
      onOpenChange={setAsk}
      title="Bỏ thay đổi chưa lưu?"
      description="Nội dung bạn vừa nhập sẽ bị mất."
      confirmLabel="Bỏ thay đổi"
      onConfirm={() => setEdit(null)}
    />
  );
  return { requestClose, dialog };
}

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
    if (params.moi !== "1") {
      opened.current = false;
      return;
    }
    if (opened.current) return;
    opened.current = true;
    open();
    setParam({ moi: undefined }, { replace: true });
  }, [params.moi, open, setParam]);
}

type RoleEdit = { id?: string; status?: KStatus; value: RoleFormValue };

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
  const [edit, setEditState] = React.useState<RoleEdit | null>(null);
  const baseline = React.useRef("");
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const setEdit = React.useCallback((v: RoleEdit | null) => {
    if (v === null) setErrors({});
    setEditState(v);
  }, []);
  const open = React.useCallback(
    (v: RoleEdit) => {
      baseline.current = JSON.stringify(v);
      setEdit(v);
    },
    [setEdit],
  );
  const openNew = React.useCallback(
    () => open({ value: roleFormFromData({ fieldId: params.field ?? "" }) }),
    [open, params.field],
  );
  useOpenFromParam(params, openNew);
  const { requestClose, dialog: discardDialog } = useDialogDiscard(edit, setEdit, baseline);

  const save = async (publish: boolean) => {
    if (!edit) return;
    const r = await run(() => saveRoleAction({ ...toRoleData(edit.value), id: edit.id, publish }));
    if (r.ok) setEdit(null);
    else setErrors(r.fieldErrors ?? {});
  };
  const rowRef = (r: RoleRow): RowRef => ({
    type: "role",
    id: r.id,
    name: r.name,
    status: r.status,
    cascade: cascadeText(r),
  });
  const edit$ = (r: RoleRow) => open({ id: r.id, status: r.status, value: r.data });

  return (
    <KnowledgeResults>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <ListEmpty
            params={params}
            icon={Briefcase01Icon}
            title="Chưa có vị trí"
            filteredTitle="Không có vị trí khớp bộ lọc"
            description="Thêm vị trí phổ biến trong từng ngành, VD: Nhân viên Digital Marketing, Lập trình viên Backend."
            action={
              <Button variant="outline" size="lg" onClick={openNew}>
                Thêm vị trí
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Vị trí</th>
                    <th className={th}>Ngành</th>
                    <th className={th}>Cấp bậc</th>
                    <th className={`${th} text-right`}>Tiêu chí · Bố cục</th>
                    <th className={th}>Trạng thái</th>
                    <th className={`${th} hidden xl:table-cell`}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <button type="button" className="flex flex-col text-left" onClick={() => edit$(r)}>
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
                          {r.levels.length > 3 ? <ToneBadge>+{formatNumber(r.levels.length - 3)}</ToneBadge> : null}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular">
                        {formatNumber(r.criteria)} · {formatNumber(r.guidelines)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="hidden max-w-40 px-3 py-3 xl:table-cell">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions row={rowRef(r)} onEdit={() => edit$(r)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y lg:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-1.5 text-left"
                    onClick={() => edit$(r)}
                  >
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.name} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.fieldName} · {formatNumber(r.criteria)} tiêu chí · {formatNumber(r.guidelines)} bố cục
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </button>
                  <RowActions row={rowRef(r)} onEdit={() => edit$(r)} />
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
          if (!o) requestClose();
        }}
        title={edit?.id ? "Sửa vị trí" : "Thêm vị trí"}
        description="Vị trí thuộc một ngành. Tiêu chí và bố cục CV gắn với vị trí sau khi lưu."
        className="sm:max-w-2xl"
        footer={
          <SaveButtons
            pending={pending}
            status={edit?.status}
            disabled={!edit?.value.name.trim()}
            onCancel={requestClose}
            onSave={save}
          />
        }
      >
        {edit ? (
          <div className="pb-2">
            <RoleForm
              value={edit.value}
              onChange={(v) => setEditState({ ...edit, value: v })}
              fields={fields}
              errors={errors}
            />
          </div>
        ) : null}
      </ResponsiveDialog>
      {discardDialog}
    </KnowledgeResults>
  );
}

function cascadeText(r: { criteria: number; guidelines?: number }) {
  const parts = [
    r.criteria ? `${formatNumber(r.criteria)} bộ tiêu chí` : "",
    r.guidelines ? `${formatNumber(r.guidelines)} bố cục CV` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" và ") : undefined;
}

/* ---------------- Công ty ---------------- */

export type CompanyRow = {
  id: string;
  name: string;
  slug: string;
  fieldName: string | null;
  size: string | null;
  website: string | null;
  /** Tên tỉnh/thành nơi làm việc (rỗng = chưa rõ). */
  provinceNames: string[];
  status: KStatus;
  criteria: number;
  updatedLabel: string;
  updatedBy: string | null;
  data: CompanyFormValue;
};

type CompanyEdit = { id?: string; status?: KStatus; value: CompanyFormValue };

/** Tên tỉnh/thành rút gọn: 2 tên đầu + "+N". */
function LocationList({ names, empty = "Chưa rõ" }: { names: string[]; empty?: string }) {
  if (!names.length) return <span className="text-muted-foreground">{empty}</span>;
  return (
    <span className="flex max-w-56 flex-wrap gap-1">
      {names.slice(0, 2).map((n) => (
        <ToneBadge key={n}>{n}</ToneBadge>
      ))}
      {names.length > 2 ? (
        <ToneBadge>
          +{formatNumber(names.length - 2)}
          <span className="sr-only">: {names.slice(2).join(", ")}</span>
        </ToneBadge>
      ) : null}
    </span>
  );
}

export function CompaniesTab({
  rows,
  fields,
  total,
  page,
  pageSize,
  params,
  canPublishCompany,
  provinces,
}: {
  rows: CompanyRow[];
  fields: Opt[];
  total: number;
  page: number;
  pageSize: number;
  params: Params;
  /** Quyền `knowledge.publishCompany` của người xem. */
  canPublishCompany: boolean;
  provinces: ProvinceOpt[];
}) {
  const pathname = usePathname();
  const { pending, run } = useAction();
  const [edit, setEditState] = React.useState<CompanyEdit | null>(null);
  const baseline = React.useRef("");
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [attested, setAttested] = React.useState(false);
  const setEdit = React.useCallback((v: CompanyEdit | null) => {
    if (v === null) setErrors({});
    setAttested(false);
    setEditState(v);
  }, []);
  const open = React.useCallback(
    (v: CompanyEdit) => {
      baseline.current = JSON.stringify(v);
      setEdit(v);
    },
    [setEdit],
  );
  const openNew = React.useCallback(
    () => open({ value: companyFormFromData({ fieldId: params.field ?? "" }) }),
    [open, params.field],
  );
  useOpenFromParam(params, openNew);
  const { requestClose, dialog: discardDialog } = useDialogDiscard(edit, setEdit, baseline);

  const save = async (publish: boolean) => {
    if (!edit) return;
    const r = await run(() =>
      saveCompanyAction({ ...toCompanyData(edit.value), id: edit.id, publish, attest: publish ? attested : undefined }),
    );
    if (r.ok) setEdit(null);
    else setErrors(r.fieldErrors ?? {});
  };
  const rowRef = (r: CompanyRow): RowRef => ({
    type: "company",
    id: r.id,
    name: r.name,
    status: r.status,
    cascade: cascadeText(r),
    companyContent: true,
  });
  const edit$ = (r: CompanyRow) => open({ id: r.id, status: r.status, value: r.data });
  // Mục đang xuất bản: lưu (giữ xuất bản) cũng cần quyền + xác nhận.
  const publishDisabled = !canPublishCompany || !attested;

  return (
    <KnowledgeResults>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <ListEmpty
            params={params}
            icon={Building03Icon}
            title="Chưa có công ty"
            filteredTitle="Không có công ty khớp bộ lọc"
            description="Chỉ thêm thông tin công ty có nguồn kiểm chứng (trang tuyển dụng của công ty, báo chí) và ghi rõ nguồn."
            action={
              <Button variant="outline" size="lg" onClick={openNew}>
                Thêm công ty
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Công ty</th>
                    <th className={th}>Ngành</th>
                    <th className={th}>Nơi làm việc</th>
                    <th className={`${th} hidden xl:table-cell`}>Quy mô</th>
                    <th className={`${th} text-right`}>Tiêu chí</th>
                    <th className={th}>Trạng thái</th>
                    <th className={`${th} hidden xl:table-cell`}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <button type="button" className="flex flex-col text-left" onClick={() => edit$(r)}>
                          <span className="font-semibold hover:text-primary">{r.name}</span>
                          <span className="max-w-64 truncate font-mono text-xs text-muted-foreground">
                            {r.website ?? r.slug}
                          </span>
                        </button>
                      </td>
                      <td className="max-w-48 truncate px-3 py-3">{r.fieldName ?? "-"}</td>
                      <td className="px-3 py-3">
                        <LocationList names={r.provinceNames} />
                      </td>
                      <td className="hidden px-3 py-3 xl:table-cell">{r.size ?? "-"}</td>
                      <td className="px-3 py-3 text-right font-mono tabular">{formatNumber(r.criteria)}</td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="hidden max-w-40 px-3 py-3 xl:table-cell">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions row={rowRef(r)} onEdit={() => edit$(r)} canPublishCompany={canPublishCompany} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y lg:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-1.5 text-left"
                    onClick={() => edit$(r)}
                  >
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.name} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {[
                        r.fieldName,
                        r.provinceNames.length ? r.provinceNames.join(", ") : null,
                        r.size,
                        `${formatNumber(r.criteria)} bộ tiêu chí`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </button>
                  <RowActions row={rowRef(r)} onEdit={() => edit$(r)} canPublishCompany={canPublishCompany} />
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
          if (!o) requestClose();
        }}
        title={edit?.id ? "Sửa công ty" : "Thêm công ty"}
        description="Chỉ ghi thông tin có nguồn kiểm chứng và ghi rõ nguồn tham khảo."
        className="sm:max-w-2xl"
        footer={
          <SaveButtons
            pending={pending}
            status={edit?.status}
            disabled={!edit?.value.name.trim()}
            publishDisabled={publishDisabled}
            onCancel={requestClose}
            onSave={save}
          />
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <CompanyForm
              value={edit.value}
              onChange={(v) => setEditState({ ...edit, value: v })}
              fields={fields}
              provinces={provinces}
              errors={errors}
            />
            <CompanyPublishGate
              id="company-attest"
              canPublish={canPublishCompany}
              attested={attested}
              onAttestedChange={setAttested}
              error={errors.attest}
            />
          </div>
        ) : null}
      </ResponsiveDialog>
      {discardDialog}
    </KnowledgeResults>
  );
}

/* ---------------- Tiêu chí ---------------- */

export type CriteriaRow = {
  id: string;
  title: string;
  scope: keyof typeof CRITERIA_SCOPE_LABELS;
  /** "Ngành · Vị trí · Công ty" - phần đã chọn. */
  targetName: string;
  /** null = Toàn quốc */
  provinceId: string | null;
  provinceName: string | null;
  /** Có gắn công ty → xuất bản cần quyền + xác nhận, có "Tạm ẩn". */
  hasCompany: boolean;
  seniority: string | null;
  items: number;
  must: number;
  version: number;
  status: KStatus;
  updatedLabel: string;
  updatedBy: string | null;
};

/** Huy hiệu nơi làm việc của bộ tiêu chí: tỉnh/thành hoặc "Toàn quốc". */
function LocationBadge({ name }: { name: string | null }) {
  return name ? <ToneBadge tone="info">{name}</ToneBadge> : <ToneBadge>{NATIONWIDE_LABEL}</ToneBadge>;
}

export function CriteriaTab({
  rows,
  total,
  page,
  pageSize,
  params,
  canPublishCompany,
  provinces,
}: {
  rows: CriteriaRow[];
  total: number;
  page: number;
  pageSize: number;
  params: Params;
  canPublishCompany: boolean;
  provinces: ProvinceOpt[];
}) {
  const pathname = usePathname();
  const href = (id: string) => `/admin/tri-thuc/tieu-chi/${id}`;
  const rowRef = (r: CriteriaRow): RowRef => ({
    type: "criteria",
    id: r.id,
    name: r.title,
    status: r.status,
    companyContent: r.hasCompany,
  });
  return (
    <KnowledgeResults>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <ListEmpty
            params={params}
            icon={CheckListIcon}
            title="Chưa có bộ tiêu chí"
            filteredTitle="Không có bộ tiêu chí khớp bộ lọc"
            description="Bộ tiêu chí cho biết nhà tuyển dụng ưu tiên gì ở một ngành, vị trí, công ty và nơi làm việc."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/admin/tri-thuc/tieu-chi/moi">Thêm bộ tiêu chí</Link>
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Bộ tiêu chí</th>
                    <th className={th}>Áp dụng cho</th>
                    <th className={th}>Nơi làm việc</th>
                    <th className={th}>Cấp bậc</th>
                    <th className={`${th} text-right`}>Tiêu chí</th>
                    <th className={th}>Trạng thái</th>
                    <th className={`${th} hidden xl:table-cell`}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <Link prefetch={false} href={href(r.id)} className="flex flex-col">
                          <span className="font-semibold hover:text-primary">{r.title}</span>
                          <span className="text-xs text-muted-foreground">
                            <VersionText version={r.version} />
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex max-w-64 items-center gap-2">
                          <ToneBadge tone={r.hasCompany ? "brand" : "neutral"}>
                            {CRITERIA_SCOPE_LABELS[r.scope]}
                          </ToneBadge>
                          <span className="truncate" title={r.targetName}>
                            {r.targetName}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <LocationBadge name={r.provinceName} />
                      </td>
                      <td className="px-3 py-3">{seniorityText(r.seniority)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular">
                        {formatNumber(r.items)}
                        <span className="block font-sans text-xs text-muted-foreground">
                          {formatNumber(r.must)} bắt buộc
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="hidden max-w-40 px-3 py-3 xl:table-cell">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          row={rowRef(r)}
                          editHref={href(r.id)}
                          canDuplicate
                          seniority={r.seniority}
                          canPublishCompany={canPublishCompany}
                          provinceId={r.provinceId}
                          provinces={provinces}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y lg:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Link prefetch={false} href={href(r.id)} className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.title} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.targetName} · {seniorityText(r.seniority)} · {formatNumber(r.items)} tiêu chí
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <LocationBadge name={r.provinceName} />
                      <span className="text-xs text-muted-foreground">
                        {r.updatedLabel}
                        {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                      </span>
                    </span>
                  </Link>
                  <RowActions
                    row={rowRef(r)}
                    editHref={href(r.id)}
                    canDuplicate
                    seniority={r.seniority}
                    canPublishCompany={canPublishCompany}
                    provinceId={r.provinceId}
                    provinces={provinces}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />
    </KnowledgeResults>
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
  const href = (id: string) => `/admin/tri-thuc/bo-cuc/${id}`;
  const rowRef = (r: GuidelineRow): RowRef => ({ type: "guideline", id: r.id, name: r.title, status: r.status });
  return (
    <KnowledgeResults>
      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <ListEmpty
            params={params}
            icon={Layout01Icon}
            title="Chưa có bố cục CV"
            filteredTitle="Không có bố cục khớp bộ lọc"
            description="Bố cục CV chuẩn cho từng ngành, vị trí và cấp bậc: thứ tự mục, số trang, mẹo trình bày."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/admin/tri-thuc/bo-cuc/moi">Thêm bố cục</Link>
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Bố cục</th>
                    <th className={th}>Áp dụng cho</th>
                    <th className={th}>Cấp bậc</th>
                    <th className={`${th} text-right`}>Trang · Mục</th>
                    <th className={th}>Trạng thái</th>
                    <th className={`${th} hidden xl:table-cell`}>Cập nhật</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-5 py-3">
                        <Link prefetch={false} href={href(r.id)} className="flex flex-col">
                          <span className="font-semibold hover:text-primary">{r.title}</span>
                          <span className="text-xs text-muted-foreground">
                            <VersionText version={r.version} />
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex max-w-60 items-center gap-2">
                          <ToneBadge>{r.isFieldDefault ? "Ngành" : "Vị trí"}</ToneBadge>
                          <span className="truncate">{r.targetName}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">{seniorityText(r.seniority)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular">
                        {formatNumber(r.pages)} · {formatNumber(r.sections)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="hidden max-w-40 px-3 py-3 xl:table-cell">
                        <Updated label={r.updatedLabel} by={r.updatedBy} />
                      </td>
                      <td className="px-5 py-3">
                        <RowActions row={rowRef(r)} editHref={href(r.id)} canDuplicate seniority={r.seniority} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y lg:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Link prefetch={false} href={href(r.id)} className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {r.title} <StatusBadge status={r.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.targetName} · {seniorityText(r.seniority)} · {formatNumber(r.pages)} trang ·{" "}
                      {formatNumber(r.sections)} mục
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.updatedLabel}
                      {r.updatedBy ? ` · ${r.updatedBy}` : ""}
                    </span>
                  </Link>
                  <RowActions row={rowRef(r)} editHref={href(r.id)} canDuplicate seniority={r.seniority} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />
    </KnowledgeResults>
  );
}
