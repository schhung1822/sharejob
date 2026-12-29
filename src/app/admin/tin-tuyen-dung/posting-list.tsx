"use client";

import * as React from "react";
import Link from "next/link";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  ShieldUserIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ResponsiveDialog } from "@/components/dialogs";
import { CompanyAvatar } from "@/components/jobs/job-card";
import { cn } from "@/lib/utils";
import { EMPLOYER_STATUS_LABELS, EMPLOYER_STATUS_TONES, type EmployerStatus } from "@/lib/employer-verify";
import { appendReason, nextPendingId, presetLabel, REJECT_REASON_MAX_CHARS } from "@/lib/posting-moderation";
import { approveJobPostingAction, rejectJobPostingAction } from "@/server/jobposting/admin";
import { TextAreaField, TextField, useAction } from "../_components/client";
import { ToneBadge, type Tone } from "../_components/ui";

export type PostingItem = {
  id: string;
  /** Thời điểm cập nhật của tin lúc người duyệt xem - action từ chối nếu tin vừa bị sửa */
  version: string;
  status: "PENDING" | "PUBLISHED" | "REJECTED" | "CLOSED";
  statusLabel: string;
  tone: Tone;
  title: string;
  company: string;
  logo: string | null;
  place: string;
  salary: string;
  /** Đã định dạng sẵn (giờ Việt Nam) */
  submittedAt: string;
  publicHref: string | null;
  warnings: Array<{ key: string; label: string; message: string }>;
  rejectReason: string | null;
  /** Thông tin chung (đã che thông tin cá nhân theo quyền người xem). `href`: có link; `logo`: hiện ảnh logo */
  fields: Array<{ label: string; text: string; href?: string; external?: boolean; logo?: string }>;
  /** Các khối nội dung dài của tin (đã bỏ khối trống) */
  blocks: Array<{ title: string; text: string }>;
  /** Tin nhận hồ sơ qua sharejob.vn */
  acceptApplications: boolean;
  /** Số hồ sơ ứng tuyển còn hiệu lực của tin (người duyệt chỉ thấy số, không xem được hồ sơ) */
  applications: number;
  /** Tin của doanh nghiệp chưa có tài khoản: sửa và đăng lại, mở hộp thư nhận thay (null = không áp dụng / không có quyền) */
  editHref?: string | null;
  inboxHref?: string | null;
  /** Doanh nghiệp đăng tin: thông tin người đăng khai để đối chiếu và tình trạng xác minh */
  employer: { id: string; taxCode: string; legalName: string; verifiedAt: string | null; status: EmployerStatus };
};

/** Lý do chưa duyệt được, theo trạng thái hồ sơ doanh nghiệp (người đăng hay quản trị viên phải làm gì tiếp). */
const BLOCKED_REASONS: Record<EmployerStatus, string> = {
  DRAFT: "người đăng chưa gửi hồ sơ xác minh doanh nghiệp, bạn chờ họ gửi",
  PENDING: "hồ sơ doanh nghiệp đang chờ quản trị viên xác minh",
  NEEDS_INFO: "doanh nghiệp đang được yêu cầu bổ sung hồ sơ",
  REJECTED: "hồ sơ xác minh của doanh nghiệp đã bị từ chối",
  VERIFIED: "",
};

const BLOCKED_ID = "posting-blocked-reason";

/**
 * Tin chưa duyệt được (nút Duyệt tin bị khoá): mọi tin đều nhận hồ sơ qua sharejob.vn nên cần doanh nghiệp đã xác minh,
 * và tin cũ chưa bật nhận hồ sơ phải được người đăng sửa rồi gửi lại.
 */
function isApprovalBlocked(item: PostingItem): boolean {
  return !item.employer.verifiedAt || !item.acceptApplications;
}

/** Dòng báo trên đầu hộp khi tin chưa duyệt được (nút Duyệt tin bị khoá). */
function BlockedNotice({ item }: { item: PostingItem }) {
  const e = item.employer;
  return (
    <p id={BLOCKED_ID} role="note" className="rounded-xl bg-warning/15 px-3 py-2.5 text-sm lg:col-span-2">
      <strong className="font-semibold">Chưa duyệt được tin này:</strong>{" "}
      {!e.verifiedAt ? (
        <>
          {BLOCKED_REASONS[e.status]}.{" "}
          {e.status === "DRAFT" ? null : (
            <Link
              href={`/admin/doanh-nghiep?mo=${e.id}`}
              prefetch={false}
              className="font-medium text-primary underline underline-offset-4"
            >
              Mở hồ sơ doanh nghiệp
            </Link>
          )}
        </>
      ) : null}
      {!e.verifiedAt && !item.acceptApplications ? " " : null}
      {!item.acceptApplications
        ? "tin cũ chưa nhận hồ sơ qua sharejob.vn, bạn từ chối kèm lý do để doanh nghiệp sửa và gửi lại."
        : null}
    </p>
  );
}

/**
 * Khối doanh nghiệp trong cột thông tin: trạng thái xác minh và link sang hàng chờ Admin › Xác minh doanh nghiệp
 * (đối chiếu, xác minh, yêu cầu bổ sung đều làm ở đó, không làm ở đây).
 */
function EmployerVerification({ item }: { item: PostingItem }) {
  const e = item.employer;
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 font-semibold">
          <Icon icon={ShieldUserIcon} size={16} /> Xác minh doanh nghiệp
        </h4>
        <ToneBadge tone={EMPLOYER_STATUS_TONES[e.status]}>{EMPLOYER_STATUS_LABELS[e.status]}</ToneBadge>
      </div>
      <dl className="flex flex-col gap-1.5">
        <div>
          <dt className="text-xs text-muted-foreground">Mã số thuế người đăng khai</dt>
          <dd className="font-mono break-all">{e.taxCode || "Chưa khai"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Tên pháp lý người đăng khai</dt>
          <dd className="break-words">{e.legalName || "Chưa khai"}</dd>
        </div>
        {e.verifiedAt ? (
          <div>
            <dt className="text-xs text-muted-foreground">Xác minh lúc</dt>
            <dd>{e.verifiedAt}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs text-muted-foreground">Hồ sơ ứng viên đang có</dt>
          <dd>{item.applications}</dd>
        </div>
      </dl>
      {e.status === "DRAFT" ? (
        <p className="text-xs text-muted-foreground">Người đăng chưa gửi hồ sơ xác minh nên chưa có gì để mở.</p>
      ) : (
        <Link
          href={`/admin/doanh-nghiep?mo=${e.id}`}
          prefetch={false}
          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          Mở hồ sơ doanh nghiệp <Icon icon={ArrowRight01Icon} size={16} />
        </Link>
      )}
    </div>
  );
}

function PostingDetail({ item }: { item: PostingItem }) {
  const blocked = isApprovalBlocked(item) && item.status === "PENDING";
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      {blocked ? <BlockedNotice item={item} /> : null}
      {/* Trái: nội dung tin và các cảnh báo; trên điện thoại nằm dưới khối thông tin */}
      <div className="flex min-w-0 flex-col gap-4 max-lg:order-2">
        {item.warnings.length ? (
          <div className="flex gap-2.5 rounded-xl bg-warning/15 px-3 py-2.5 text-sm">
            <Icon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0 text-warning-foreground" />
            <ul className="flex flex-col gap-1">
              {item.warnings.map((w) => (
                <li key={w.key}>
                  <strong className="font-semibold">{w.label}:</strong> {w.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {item.rejectReason && item.status === "REJECTED" ? (
          <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm">
            <strong className="font-semibold">Lý do từ chối:</strong> {item.rejectReason}
          </p>
        ) : null}
        {item.blocks.length ? (
          item.blocks.map((b) => (
            <section key={b.title} className="flex flex-col gap-1.5">
              <h3 className="text-sm font-semibold">{b.title}</h3>
              <p className="rounded-xl border bg-muted/30 px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-line">
                {b.text}
              </p>
            </section>
          ))
        ) : (
          <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            Tin này không có phần mô tả chi tiết.
          </p>
        )}
      </div>

      {/* Phải: thông tin để đối chiếu */}
      <aside className="flex min-w-0 flex-col gap-3 self-start rounded-2xl border bg-muted/30 p-4 max-lg:order-1 lg:sticky lg:top-0">
        <h3 className="text-sm font-semibold">Thông tin chung</h3>
        <dl className="flex flex-col gap-3 text-sm">
          {item.fields.map((f) => (
            <div key={f.label} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className="min-w-0 break-words">
                {f.logo ? (
                  <CompanyAvatar name={item.company} logo={f.logo} size={64} />
                ) : f.href && f.external ? (
                  <a
                    href={f.href}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="break-all text-primary hover:underline"
                  >
                    {f.text}
                  </a>
                ) : f.href ? (
                  <Link href={f.href} prefetch={false} className="break-all text-primary hover:underline">
                    {f.text}
                  </Link>
                ) : (
                  f.text
                )}
              </dd>
            </div>
          ))}
        </dl>
        {item.inboxHref || item.editHref ? (
          <div className="flex flex-wrap gap-2">
            {item.inboxHref ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={item.inboxHref} prefetch={false}>
                  Hộp thư hồ sơ · {item.applications}
                </Link>
              </Button>
            ) : null}
            {item.editHref ? (
              <Button asChild size="sm" variant="outline">
                <Link href={item.editHref} prefetch={false}>
                  Sửa và đăng lại
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
        <EmployerVerification item={item} />
        {item.publicHref ? (
          <a
            href={item.publicHref}
            target="_blank"
            rel="noopener"
            className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Xem trang công khai <Icon icon={ArrowUpRight01Icon} size={16} />
          </a>
        ) : null}
      </aside>
    </div>
  );
}

type Mode = "view" | "approve" | "reject";

/** Danh sách tin gọn; bấm một tin mở hộp chi tiết, duyệt / từ chối ngay trong hộp. */
export function PostingList({
  items,
  canModerate,
  reasonPresets,
}: {
  items: PostingItem[];
  canModerate: boolean;
  /** Lý do từ chối soạn sẵn (Admin › Cài đặt › Tin tuyển dụng) */
  reasonPresets: string[];
}) {
  const { pending, run } = useAction();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<Mode>("view");
  const [coordinates, setCoordinates] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Giữ tin cuối để hộp không trống trong lúc đóng (tin vừa duyệt biến khỏi danh sách)
  const lastItem = React.useRef<PostingItem | null>(null);
  const found = items.find((i) => i.id === selectedId) ?? null;
  if (found) lastItem.current = found;
  // Chỉ giữ lại đúng tin đang chọn (hoặc tin vừa đóng): không hiện tin cũ dưới tên tin kế
  const item = found ?? (selectedId === null || lastItem.current?.id === selectedId ? lastItem.current : null);
  // Chỉ duyệt liên tiếp ở hàng chờ: tin đã hiển thị hay đã đóng không có "tin kế"
  const nextId = item && item.status === "PENDING" ? nextPendingId(items, item.id) : null;
  const position = items.findIndex((i) => i.id === item?.id);

  function open(id: string) {
    setSelectedId(id);
    setMode("view");
    setCoordinates("");
    setReason("");
    setErrors({});
  }

  function close() {
    if (pending) return;
    setSelectedId(null);
    setMode("view");
  }

  async function submit(kind: "approve" | "reject", thenNext = false) {
    if (!item) return;
    // Chọn tin kế TRƯỚC khi gửi: gửi xong thì tin này đã rời danh sách
    const after = thenNext ? nextId : null;
    const r = await run(() =>
      kind === "approve"
        ? approveJobPostingAction({ id: item.id, version: item.version, coordinates })
        : rejectJobPostingAction({ id: item.id, version: item.version, reason }),
    );
    if (r.ok) {
      if (after) open(after);
      else {
        setSelectedId(null);
        setMode("view");
      }
    } else setErrors(r.fieldErrors ?? {});
  }

  const published = item?.status === "PUBLISHED";
  const canAct = canModerate && item !== null && (item.status === "PENDING" || item.status === "PUBLISHED");
  const rejectLabel = published ? "Gỡ tin" : "Từ chối";
  // Có lý do chưa nằm trong ô mà chèn vào sẽ quá dài: phải nói vì sao nút mờ
  const presetsTooLong = reasonPresets.some((p) => !reason.includes(p) && appendReason(reason, p) === null);

  let footer: React.ReactNode;
  if (mode === "approve") {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={() => setMode("view")} disabled={pending}>
          <Icon icon={ArrowLeft01Icon} /> Quay lại
        </Button>
        <Button variant={nextId ? "outline" : "brand"} size="lg" onClick={() => submit("approve")} disabled={pending}>
          {pending && !nextId ? "Đang duyệt..." : nextId ? "Duyệt và đóng" : "Duyệt và hiển thị"}
        </Button>
        {nextId ? (
          <Button variant="brand" size="lg" onClick={() => submit("approve", true)} disabled={pending}>
            {pending ? "Đang duyệt..." : "Duyệt và xem tin kế"}
          </Button>
        ) : null}
      </>
    );
  } else if (mode === "reject") {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={() => setMode("view")} disabled={pending}>
          <Icon icon={ArrowLeft01Icon} /> Quay lại
        </Button>
        {nextId ? (
          <Button variant="outline" size="lg" onClick={() => submit("reject")} disabled={pending}>
            {rejectLabel} và đóng
          </Button>
        ) : null}
        <Button
          variant="destructive"
          size="lg"
          className="bg-destructive text-white hover:bg-destructive/90 dark:text-neutral-950"
          onClick={() => submit("reject", Boolean(nextId))}
          disabled={pending}
        >
          {pending ? "Đang xử lý..." : nextId ? `${rejectLabel} và xem tin kế` : rejectLabel}
        </Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={close}>
          Đóng
        </Button>
        {nextId ? (
          <Button variant="outline" size="lg" onClick={() => open(nextId)}>
            Tin kế <Icon icon={ArrowRight01Icon} />
          </Button>
        ) : null}
        {canAct ? (
          <Button variant="outline" size="lg" onClick={() => setMode("reject")}>
            {rejectLabel}
          </Button>
        ) : null}
        {canAct && !published ? (
          <Button
            variant="brand"
            size="lg"
            onClick={() => setMode("approve")}
            disabled={isApprovalBlocked(item)}
            aria-describedby={isApprovalBlocked(item) ? BLOCKED_ID : undefined}
          >
            <Icon icon={CheckmarkCircle02Icon} /> Duyệt tin
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {items.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => open(r.id)}
              className="flex w-full items-center gap-4 px-4 py-3.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-5"
            >
              <CompanyAvatar name={r.company} logo={r.logo} size={44} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-semibold">{r.title}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {[r.company, r.place, r.salary].filter(Boolean).join(" · ")}
                </span>
              </span>
              {r.warnings.length ? (
                <ToneBadge tone="warning" className="hidden sm:inline-flex">
                  <Icon icon={Alert02Icon} size={14} /> {r.warnings.length} cảnh báo
                </ToneBadge>
              ) : null}
              <span className="hidden shrink-0 text-sm text-muted-foreground md:block">{r.submittedAt}</span>
              <Icon icon={ArrowRight01Icon} size={18} className="shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>

      <ResponsiveDialog
        open={selectedId !== null && item !== null}
        onOpenChange={(o) => !o && close()}
        scrollBody
        bodyKey={item?.id}
        className={mode === "view" ? "sm:max-w-5xl" : "sm:max-w-lg"}
        title={
          item ? (
            <span className="flex items-center gap-3 text-left">
              <CompanyAvatar name={item.company} logo={item.logo} size={44} />
              <span className="min-w-0 break-words">
                {mode === "approve"
                  ? "Duyệt và hiển thị tin này?"
                  : mode === "reject"
                    ? published
                      ? "Gỡ tin đang hiển thị?"
                      : "Từ chối tin này?"
                    : item.title}
              </span>
            </span>
          ) : (
            "Tin tuyển dụng"
          )
        }
        description={
          item ? (
            mode === "view" ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <ToneBadge tone={item.tone}>{item.statusLabel}</ToneBadge>
                <span>
                  {item.company} · Gửi {item.submittedAt}
                </span>
                {nextId && position >= 0 ? (
                  <span className="tabular">
                    · Tin {position + 1}/{items.length} trên trang này
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="break-words">{item.title}</span>
            )
          ) : undefined
        }
        footer={footer}
      >
        {item && mode === "view" ? <PostingDetail item={item} /> : null}

        {item && mode === "approve" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Bạn đã kiểm tra website công ty và nội dung tin. Tin sẽ hiện ngay trên trang việc làm.
            </p>
            <p className={cn("rounded-xl bg-muted px-3 py-2.5 text-sm", !item.place && "hidden")}>
              <span className="text-muted-foreground">Nơi làm việc trên tin: </span>
              {item.place}
            </p>
            <TextField
              id={`coords-${item.id}`}
              label="Toạ độ nơi làm việc (không bắt buộc)"
              placeholder="21.0285, 105.8542"
              hint="Chép từ bản đồ theo đúng địa chỉ trên tin. Để trống thì tin không có chấm trên bản đồ đường phố."
              value={coordinates}
              error={errors.coordinates}
              onChange={(e) => {
                setCoordinates(e.target.value);
                setErrors({});
              }}
            />
          </div>
        ) : null}

        {item && mode === "reject" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {published
                ? "Tin sẽ ngừng hiển thị. Người đăng thấy lý do, sửa tin rồi gửi duyệt lại."
                : "Người đăng sẽ thấy lý do, sửa tin rồi gửi duyệt lại."}{" "}
              Lý do được gửi kèm email thông báo cho người đăng.
            </p>
            <TextAreaField
              id={`reason-${item.id}`}
              label="Lý do"
              rows={4}
              maxLength={REJECT_REASON_MAX_CHARS}
              placeholder="Ví dụ: Website công ty không mở được."
              value={reason}
              error={errors.reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrors({});
              }}
            />
            {reasonPresets.length ? (
              <div role="group" aria-label="Lý do soạn sẵn" className="flex flex-wrap items-center gap-2">
                <span aria-live="polite" className="w-full text-xs text-muted-foreground">
                  {presetsTooLong
                    ? `Ô lý do tối đa ${REJECT_REASON_MAX_CHARS} ký tự nên nút mờ không chèn thêm được.`
                    : "Bấm để chèn lý do soạn sẵn"}
                </span>
                {reasonPresets.map((preset) => {
                  const next = appendReason(reason, preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      title={preset}
                      // aria-disabled thay cho disabled: nút vừa bấm không làm mất con trỏ bàn phím
                      aria-disabled={next === null || undefined}
                      disabled={pending}
                      onClick={() => {
                        if (next === null) return;
                        setReason(next);
                        setErrors({});
                      }}
                      className="min-h-9 rounded-4xl border bg-card px-3 py-1.5 text-left text-xs font-medium outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-card"
                    >
                      {presetLabel(preset)}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}
