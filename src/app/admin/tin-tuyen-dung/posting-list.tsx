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
import {
  approveJobPostingAction,
  rejectJobPostingAction,
  unverifyEmployerAction,
  verifyEmployerAction,
} from "@/server/jobposting/admin";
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
  /** Doanh nghiệp đăng tin: thông tin người đăng khai để đối chiếu và tình trạng xác minh */
  employer: { id: string; taxCode: string; legalName: string; verifiedAt: string | null };
};

/** Khối xác minh doanh nghiệp trong cột thông tin: hiện khi tin nhận hồ sơ qua sharejob.vn hoặc doanh nghiệp đã khai mã số thuế. */
function EmployerVerification({
  item,
  canModerate,
  onVerify,
  onUnverify,
}: {
  item: PostingItem;
  canModerate: boolean;
  onVerify: () => void;
  onUnverify: () => void;
}) {
  const e = item.employer;
  if (!item.acceptApplications && !e.taxCode) return null;
  const ready = e.taxCode !== "" && e.legalName !== "";
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 font-semibold">
          <Icon icon={ShieldUserIcon} size={16} /> Xác minh doanh nghiệp
        </h4>
        <ToneBadge tone={e.verifiedAt ? "success" : "warning"}>{e.verifiedAt ? "Đã xác minh" : "Chưa xác minh"}</ToneBadge>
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
      {canModerate ? (
        e.verifiedAt ? (
          <Button type="button" variant="outline" size="sm" onClick={onUnverify}>
            Huỷ xác minh
          </Button>
        ) : ready ? (
          <Button type="button" variant="brand" size="sm" onClick={onVerify}>
            Xác minh doanh nghiệp
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">Người đăng chưa khai đủ mã số thuế và tên pháp lý.</p>
        )
      ) : null}
    </div>
  );
}

function PostingDetail({
  item,
  canModerate,
  onMode,
}: {
  item: PostingItem;
  canModerate: boolean;
  onMode: (mode: Mode) => void;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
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
        <EmployerVerification
          item={item}
          canModerate={canModerate}
          onVerify={() => onMode("verify")}
          onUnverify={() => onMode("unverify")}
        />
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

type Mode = "view" | "approve" | "reject" | "verify" | "unverify";

/** Danh sách tin gọn; bấm một tin mở hộp chi tiết, duyệt / từ chối ngay trong hộp. */
export function PostingList({ items, canModerate }: { items: PostingItem[]; canModerate: boolean }) {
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
  const item = found ?? lastItem.current;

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

  async function submit(kind: "approve" | "reject") {
    if (!item) return;
    const r = await run(() =>
      kind === "approve"
        ? approveJobPostingAction({ id: item.id, version: item.version, coordinates })
        : rejectJobPostingAction({ id: item.id, version: item.version, reason }),
    );
    if (r.ok) {
      setSelectedId(null);
      setMode("view");
    } else setErrors(r.fieldErrors ?? {});
  }

  /** Xác minh hoặc huỷ xác minh doanh nghiệp của tin đang xem; xong thì quay lại màn chi tiết với số liệu mới. */
  async function submitEmployer(kind: "verify" | "unverify") {
    if (!item) return;
    const r = await run(() =>
      kind === "verify"
        ? verifyEmployerAction({
            employerId: item.employer.id,
            taxCode: item.employer.taxCode,
            legalName: item.employer.legalName,
          })
        : unverifyEmployerAction({ employerId: item.employer.id, reason }),
    );
    if (r.ok) {
      setMode("view");
      setReason("");
    } else setErrors(r.fieldErrors ?? {});
  }

  const published = item?.status === "PUBLISHED";
  const canAct = canModerate && item !== null && (item.status === "PENDING" || item.status === "PUBLISHED");
  const rejectLabel = published ? "Gỡ tin" : "Từ chối";

  let footer: React.ReactNode;
  if (mode === "approve") {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={() => setMode("view")} disabled={pending}>
          <Icon icon={ArrowLeft01Icon} /> Quay lại
        </Button>
        <Button variant="brand" size="lg" onClick={() => submit("approve")} disabled={pending}>
          {pending ? "Đang duyệt..." : "Duyệt và hiển thị"}
        </Button>
      </>
    );
  } else if (mode === "verify" || mode === "unverify") {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={() => setMode("view")} disabled={pending}>
          <Icon icon={ArrowLeft01Icon} /> Quay lại
        </Button>
        <Button
          variant={mode === "verify" ? "brand" : "destructive"}
          size="lg"
          className={mode === "unverify" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
          onClick={() => submitEmployer(mode)}
          disabled={pending}
        >
          {pending ? "Đang xử lý..." : mode === "verify" ? "Xác minh doanh nghiệp" : "Huỷ xác minh"}
        </Button>
      </>
    );
  } else if (mode === "reject") {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={() => setMode("view")} disabled={pending}>
          <Icon icon={ArrowLeft01Icon} /> Quay lại
        </Button>
        <Button
          variant="destructive"
          size="lg"
          className="bg-destructive text-white hover:bg-destructive/90"
          onClick={() => submit("reject")}
          disabled={pending}
        >
          {pending ? "Đang xử lý..." : rejectLabel}
        </Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="outline" size="lg" onClick={close}>
          Đóng
        </Button>
        {canAct ? (
          <Button variant="outline" size="lg" onClick={() => setMode("reject")}>
            {rejectLabel}
          </Button>
        ) : null}
        {canAct && !published ? (
          <Button variant="brand" size="lg" onClick={() => setMode("approve")}>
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
        open={selectedId !== null}
        onOpenChange={(o) => !o && close()}
        scrollBody
        className={mode === "view" ? "sm:max-w-5xl" : "sm:max-w-lg"}
        title={
          item ? (
            <span className="flex items-center gap-3 text-left">
              <CompanyAvatar name={item.company} logo={item.logo} size={44} />
              <span className="min-w-0 break-words">
                {mode === "approve"
                  ? "Duyệt và hiển thị tin này?"
                  : mode === "verify"
                    ? "Xác minh doanh nghiệp này?"
                    : mode === "unverify"
                      ? "Huỷ xác minh doanh nghiệp?"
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
              </span>
            ) : (
              <span className="break-words">{item.title}</span>
            )
          ) : undefined
        }
        footer={footer}
      >
        {item && mode === "view" ? (
          <PostingDetail
            item={item}
            canModerate={canModerate}
            onMode={(m) => {
              setReason("");
              setErrors({});
              setMode(m);
            }}
          />
        ) : null}

        {item && mode === "verify" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Chỉ doanh nghiệp đã xác minh mới nhận và xem được hồ sơ ứng viên (CV chứa dữ liệu cá nhân). Bạn đối chiếu hai
              thông tin dưới đây với đăng ký kinh doanh trên{" "}
              <a
                href="https://dangkykinhdoanh.gov.vn"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                Cổng thông tin quốc gia về đăng ký doanh nghiệp
              </a>
              , và xem website công ty có khớp tên không.
            </p>
            <dl className="flex flex-col gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Mã số thuế</dt>
                <dd className="font-mono">{item.employer.taxCode}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tên pháp lý</dt>
                <dd className="break-words">{item.employer.legalName}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground">
              Người đăng đổi mã số thuế hoặc tên pháp lý sau này thì xác minh tự mất hiệu lực và phải làm lại.
            </p>
          </div>
        ) : null}

        {item && mode === "unverify" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Doanh nghiệp sẽ không còn mở được hồ sơ ứng viên và tin không nhận hồ sơ mới qua sharejob.vn. Hiện có{" "}
              {item.applications} hồ sơ còn hiệu lực. Lý do được ghi vào nhật ký kiểm toán.
            </p>
            <TextAreaField
              id={`unverify-${item.id}`}
              label="Lý do"
              rows={3}
              maxLength={300}
              placeholder="Ví dụ: Mã số thuế không khớp tên công ty."
              value={reason}
              error={errors.reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrors({});
              }}
            />
          </div>
        ) : null}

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
              maxLength={300}
              placeholder="Ví dụ: Website công ty không mở được."
              value={reason}
              error={errors.reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrors({});
              }}
            />
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}
