"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Add01Icon, Delete02Icon, Edit02Icon, FilterIcon, SentIcon } from "@hugeicons/core-free-icons";
import type { CandidateFilter } from "@/server/candidates/filter";
import type { FilterOptions } from "@/server/messaging/options";
import { countSegment, deleteSegment, saveSegment } from "@/server/messaging/actions";
import { PageHeader, EmptyState, Panel } from "@/components/page";
import { ConfirmDialog, ReauthField, ResponsiveDialog, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/icon";
import { formatNumber, formatRelative } from "@/lib/format";
import { Field } from "@/app/admin/chien-dich/_components/bits";
import { FilterBuilder, filterUsesInterest, INTEREST_CONSENT_NOTE } from "./_components/filter-builder";

type Row = { id: string; name: string; filter: CandidateFilter; summary: string[]; count: number; updatedAt: string };

export function useLiveCount(filter: CandidateFilter, enabled = true) {
  const [count, setCount] = React.useState<{ matched: number; emailConsented: number; znsConsented: number } | null>(
    null,
  );
  const [loading, setLoading] = React.useState(false);
  const key = JSON.stringify(filter);
  React.useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await countSegment({ filter: JSON.parse(key) });
        if (r.ok) setCount(r.data);
      } catch {
        /* lỗi mạng: giữ số liệu cũ */
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [key, enabled]);
  return { count, loading };
}

function SegmentEditor({
  open,
  onOpenChange,
  initial,
  options,
  showInterest,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: Row | null;
  options: FilterOptions;
  showInterest: boolean;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(initial?.name ?? "");
  const [filter, setFilter] = React.useState<CandidateFilter>(initial?.filter ?? {});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const [code, setCode] = React.useState("");
  React.useEffect(() => {
    if (open) {
      setCode("");
      setName(initial?.name ?? "");
      setFilter(initial?.filter ?? {});
      setErrors({});
    }
  }, [open, initial]);
  const { count, loading } = useLiveCount(filter, open);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? "Sửa phân khúc" : "Tạo phân khúc"}
      description="Các điều kiện kết hợp với nhau. Số lượng cập nhật ngay khi bạn đổi điều kiện."
      className="sm:max-w-3xl"
      footer={
        <>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            variant="brand"
            size="lg"
            disabled={pending || code.length !== 6}
            onClick={async () => {
              setPending(true);
              let r: Awaited<ReturnType<typeof saveSegment>>;
              try {
                r = await saveSegment({ id: initial?.id, name, filter, code });
              } catch {
                toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
                return;
              } finally {
                setPending(false);
              }
              if (!r.ok) setErrors(r.fieldErrors ?? {});
              if (toastResult(r)) {
                onOpenChange(false);
                router.refresh();
              }
            }}
          >
            {pending ? "Đang lưu..." : "Lưu phân khúc"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <Field label="Tên phân khúc" htmlFor="seg-name" error={errors.name}>
          <Input
            id="seg-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Digital Marketing đã đồng ý nhận email"
          />
        </Field>
        <FilterBuilder value={filter} onChange={setFilter} options={options} showInterest={showInterest} />
        <ReauthField value={code} onChange={setCode} />
        <div
          className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-muted px-4 py-3 text-sm"
          aria-live="polite"
        >
          <span>
            Khớp: <strong className="font-mono">{loading || !count ? "…" : formatNumber(count.matched)}</strong>
          </span>
          <span className="text-muted-foreground">
            Đồng ý email: <span className="font-mono">{count ? formatNumber(count.emailConsented) : "…"}</span>
          </span>
          <span className="text-muted-foreground">
            Đồng ý ZNS: <span className="font-mono">{count ? formatNumber(count.znsConsented) : "…"}</span>
          </span>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

export function SegmentsClient({
  segments,
  options,
  showInterest = false,
}: {
  segments: Row[];
  options: FilterOptions;
  /** Quyền mcp.view: hiện điều kiện nhu cầu tìm việc. */
  showInterest?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<Row | null>(null);
  const [open, setOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState<Row | null>(null);
  const openNew = () => {
    setEditing(null);
    setOpen(true);
  };
  return (
    <>
      <PageHeader
        title="Phân khúc"
        description="Lưu nhóm ứng viên theo điều kiện để dùng lại khi gửi chiến dịch."
        action={
          <Button variant="brand" size="lg" onClick={openNew}>
            <Icon icon={Add01Icon} /> Tạo phân khúc
          </Button>
        }
      />
      {segments.length === 0 ? (
        <Panel>
          <EmptyState
            icon={FilterIcon}
            title="Chưa có phân khúc nào"
            description="Tạo phân khúc theo lĩnh vực, trường học, thẻ hoặc trạng thái đồng ý nhận tin."
            action={
              <Button variant="brand" size="lg" onClick={openNew}>
                <Icon icon={Add01Icon} /> Tạo phân khúc
              </Button>
            }
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {segments.map((s) => (
            <section key={s.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="truncate font-semibold">{s.name}</h2>
                  <p className="text-xs text-muted-foreground">Cập nhật {formatRelative(s.updatedAt)}</p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-2xl font-semibold tabular">{formatNumber(s.count)}</span>
                  <span className="text-xs text-muted-foreground">ứng viên</span>
                </span>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {s.summary.map((t) => (
                  <li key={t} className="rounded-4xl bg-muted px-2.5 py-1 text-xs">
                    {t}
                  </li>
                ))}
              </ul>
              {filterUsesInterest(s.filter) ? (
                <p className="text-xs text-muted-foreground">{INTEREST_CONSENT_NOTE}</p>
              ) : null}
              <div className="mt-auto flex flex-wrap gap-2 pt-1">
                <Button asChild variant="outline" size="sm">
                  <Link prefetch={false} href={`/admin/chien-dich/moi?segment=${s.id}`}>
                    <Icon icon={SentIcon} /> Gửi chiến dịch
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(s);
                    setOpen(true);
                  }}
                >
                  <Icon icon={Edit02Icon} /> Sửa
                </Button>
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDeleting(s)}>
                  <Icon icon={Delete02Icon} /> Xoá
                </Button>
              </div>
            </section>
          ))}
        </div>
      )}
      <SegmentEditor
        open={open}
        onOpenChange={setOpen}
        initial={editing}
        options={options}
        showInterest={showInterest}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        reauth
        title={`Xoá phân khúc "${deleting?.name ?? ""}"?`}
        description="Chỉ xoá điều kiện đã lưu. Ứng viên và chiến dịch đã gửi không bị ảnh hưởng."
        confirmLabel="Xoá phân khúc"
        onConfirm={async (code) => {
          if (!deleting) return;
          const r = await deleteSegment({ id: deleting.id, code: code ?? "" });
          if (toastResult(r)) router.refresh();
          else return false;
        }}
      />
    </>
  );
}
