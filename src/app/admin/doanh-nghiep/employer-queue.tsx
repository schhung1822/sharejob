"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ResponsiveDialog } from "@/components/dialogs";
import { CompanyAvatar } from "@/components/jobs/job-card";
import {
  EMPLOYER_METHODS,
  EMPLOYER_METHOD_LABELS,
  EMPLOYER_NOTE_HINT,
  EMPLOYER_NOTE_MAX,
  type EmployerMethod,
  type EmployerStatus,
} from "@/lib/employer-verify";
import { reviewEmployerAction } from "@/server/employer/admin";
import { TextAreaField, useAction } from "../_components/client";
import { ToneBadge, type Tone } from "../_components/ui";

type Row = { label: string; text: string; href?: string };

export type EmployerItem = {
  id: string;
  /** Thời điểm cập nhật hồ sơ lúc người duyệt xem - action từ chối nếu người đăng vừa sửa */
  version: string;
  status: EmployerStatus;
  statusLabel: string;
  tone: Tone;
  name: string;
  taxCode: string;
  legalName: string;
  /** Đã định dạng sẵn (giờ Việt Nam) */
  submittedAt: string | null;
  reviewedAt: string | null;
  method: EmployerMethod | null;
  /** Lời nhắn đã gửi người đăng ở lần xử lý trước */
  note: string | null;
  /** Địa chỉ trụ sở (đã ẩn theo quyền người xem) */
  address: string | null;
  display: Row[];
  contact: Row[];
  domainCheck: { label: string; tone: Tone };
  commitmentAt: string | null;
  owner: { label: string; href: string };
  postings: number;
  pendingPostings: number;
  /** Hồ sơ ứng viên còn hiệu lực của các tin (chỉ có số, dùng để cảnh báo trước khi thu hồi xác minh) */
  activeApplications: number;
  /** Số hồ sơ doanh nghiệp khác cũng khai đúng mã số thuế này */
  sameTaxCode: number;
};

type Mode = "view" | "verify" | "needs_info" | "reject";

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{r.label}</dt>
          <dd className="min-w-0 break-words">
            {!r.text ? (
              <span className="text-muted-foreground">Chưa khai</span>
            ) : r.href ? (
              <a
                href={r.href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 break-all text-primary hover:underline"
              >
                {r.text} <Icon icon={ArrowUpRight01Icon} size={14} />
              </a>
            ) : (
              r.text
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Detail({ item }: { item: EmployerItem }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {item.note && (item.status === "NEEDS_INFO" || item.status === "REJECTED") ? (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-sm break-words">
            <strong className="font-semibold">Lời nhắn đã gửi người đăng:</strong> {item.note}
          </p>
        ) : null}
        <Section title="Thông tin pháp lý (đối chiếu với nguồn công khai)">
          <Rows
            rows={[
              { label: "Mã số thuế", text: item.taxCode },
              { label: "Tên pháp lý", text: item.legalName },
              { label: "Địa chỉ trụ sở", text: item.address ?? "" },
            ]}
          />
        </Section>
        <Section title="Thông tin hiển thị">
          <Rows rows={[{ label: "Tên thương hiệu", text: item.name }, ...item.display]} />
        </Section>
        <Section title="Người liên hệ">
          {item.contact.length ? (
            <Rows rows={item.contact} />
          ) : (
            <p className="text-sm text-muted-foreground">Chưa khai.</p>
          )}
        </Section>
      </div>

      <aside className="flex min-w-0 flex-col gap-3 self-start rounded-2xl border bg-muted/30 p-4 text-sm lg:sticky lg:top-0">
        <h3 className="font-semibold">Đối chiếu</h3>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Email công việc và website</span>
          <ToneBadge tone={item.domainCheck.tone} className="h-auto min-h-6 w-fit py-1 whitespace-normal">
            {item.domainCheck.label}
          </ToneBadge>
          <span className="text-xs text-muted-foreground">
            Chỉ là gợi ý: cả email lẫn website do người đăng tự khai, chưa chứng minh họ kiểm soát hộp thư. Bạn vẫn cần
            xem website và đối chiếu mã số thuế.
          </span>
          {item.sameTaxCode ? (
            <ToneBadge tone="warning" className="h-auto min-h-6 w-fit py-1 whitespace-normal">
              Mã số thuế này còn có ở {item.sameTaxCode} hồ sơ doanh nghiệp khác
            </ToneBadge>
          ) : null}
        </div>
        <dl className="flex flex-col gap-3">
          <div>
            <dt className="text-xs text-muted-foreground">Người đăng (tài khoản)</dt>
            <dd className="break-all">
              <Link href={item.owner.href} prefetch={false} className="text-primary hover:underline">
                {item.owner.label}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Cam kết của doanh nghiệp</dt>
            <dd>{item.commitmentAt ? `Đã cam kết lúc ${item.commitmentAt}` : "Chưa có bản ghi cam kết"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Tin tuyển dụng</dt>
            <dd>
              {item.postings} tin
              {item.pendingPostings ? (
                <>
                  {" · "}
                  <Link
                    href="/admin/tin-tuyen-dung?status=PENDING"
                    prefetch={false}
                    className="text-primary hover:underline"
                  >
                    {item.pendingPostings} chờ duyệt (mở hàng chờ tin)
                  </Link>
                </>
              ) : null}
            </dd>
          </div>
          {item.submittedAt ? (
            <div>
              <dt className="text-xs text-muted-foreground">Gửi xác minh</dt>
              <dd>{item.submittedAt}</dd>
            </div>
          ) : null}
          {item.status === "VERIFIED" && item.reviewedAt ? (
            <div>
              <dt className="text-xs text-muted-foreground">Xác minh lúc</dt>
              <dd>
                {item.reviewedAt}
                {item.method ? ` · ${EMPLOYER_METHOD_LABELS[item.method]}` : ""}
              </dd>
            </div>
          ) : null}
        </dl>
      </aside>
    </div>
  );
}

/** Danh sách doanh nghiệp gọn; bấm một dòng mở hộp chi tiết, xử lý ngay trong hộp. */
export function EmployerQueue({
  items,
  canModerate,
  openId,
}: {
  items: EmployerItem[];
  canModerate: boolean;
  openId: string | null;
}) {
  const { pending, run } = useAction();
  // ?mo= trỏ tới hồ sơ không có trong danh sách (vd bản nháp chưa gửi) thì không mở hộp trống
  const [selectedId, setSelectedId] = React.useState<string | null>(
    openId && items.some((i) => i.id === openId) ? openId : null,
  );
  const [mode, setMode] = React.useState<Mode>("view");
  const [method, setMethod] = React.useState<EmployerMethod | "">("");
  const [note, setNote] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Giữ hồ sơ cuối để hộp không trống trong lúc đóng (hồ sơ vừa xử lý biến khỏi tab hiện tại)
  const lastItem = React.useRef<EmployerItem | null>(null);
  const found = items.find((i) => i.id === selectedId) ?? null;
  if (found) lastItem.current = found;
  const item = found ?? lastItem.current;
  const itemId = item?.id ?? null;

  // Đổi chế độ thì đưa con trỏ vào ô cần nhập (nút vừa bấm đã bị gỡ khỏi chân hộp)
  React.useEffect(() => {
    if (mode === "view" || !itemId) return;
    const target = mode === "verify" ? `method-${EMPLOYER_METHODS[0]}` : `note-${itemId}`;
    const t = window.setTimeout(() => document.getElementById(target)?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [mode, itemId]);

  // Lỗi lời nhắn (vd có số giấy tờ) thì focus lại đúng ô
  React.useEffect(() => {
    if (errors.note && itemId) document.getElementById(`note-${itemId}`)?.focus();
  }, [errors.note, itemId]);

  function reset() {
    setMode("view");
    setMethod("");
    setNote("");
    setErrors({});
  }

  function open(id: string) {
    setSelectedId(id);
    reset();
  }

  function close() {
    if (pending) return;
    setSelectedId(null);
    reset();
    // Bỏ ?mo= khỏi địa chỉ để tải lại trang không mở lại hộp
    const url = new URL(window.location.href);
    if (url.searchParams.has("mo")) {
      url.searchParams.delete("mo");
      window.history.replaceState(null, "", url);
    }
  }

  async function submit(decision: "verify" | "needs_info" | "reject") {
    if (!item) return;
    if (decision === "verify" && !method) {
      setErrors({ method: "Bạn chọn cách đã xác nhận người đăng." });
      document.getElementById(`method-${EMPLOYER_METHODS[0]}`)?.focus();
      return;
    }
    const r = await run(() =>
      reviewEmployerAction(
        decision === "verify"
          ? { employerId: item.id, version: item.version, decision, method: method as EmployerMethod }
          : { employerId: item.id, version: item.version, decision, note },
      ),
    );
    if (r.ok) {
      setSelectedId(null);
      reset();
    } else setErrors(r.fieldErrors ?? {});
  }

  const verified = item?.status === "VERIFIED";
  const canAct = canModerate && item !== null && item.status !== "DRAFT";
  const rejectLabel = verified ? "Thu hồi xác minh" : "Từ chối";
  const identityMissing = item ? !item.taxCode || !item.legalName : false;
  const apps = item?.activeApplications ? `${item.activeApplications} hồ sơ ứng viên đang có` : "hồ sơ ứng viên";
  // Yêu cầu bổ sung và từ chối đều gỡ trạng thái đã xác minh: nói rõ hậu quả với CV ứng viên
  const revokeWarning = verified ? (
    <p role="note" className="rounded-xl bg-warning/15 px-3 py-2.5 text-sm">
      Doanh nghiệp mất trạng thái đã xác minh: không còn xem hoặc tải được {apps}, tin của họ không nhận hồ sơ mới qua
      sharejob.vn và tin mới chưa được duyệt cho tới khi xác minh lại. Tin đang hiển thị vẫn giữ nguyên.
    </p>
  ) : null;

  // Quay lại bỏ luôn lời nhắn và lỗi đã nhập, tránh gửi nhầm lý do của chế độ khác
  const back = (
    <Button variant="outline" size="lg" onClick={reset} disabled={pending}>
      <Icon icon={ArrowLeft01Icon} /> Quay lại
    </Button>
  );
  let footer: React.ReactNode;
  if (mode === "verify") {
    footer = (
      <>
        {back}
        <Button variant="brand" size="lg" onClick={() => submit("verify")} disabled={pending || identityMissing}>
          {pending ? "Đang xử lý..." : "Xác minh doanh nghiệp"}
        </Button>
      </>
    );
  } else if (mode === "needs_info") {
    footer = (
      <>
        {back}
        <Button variant="brand" size="lg" onClick={() => submit("needs_info")} disabled={pending}>
          {pending ? "Đang gửi..." : "Gửi yêu cầu bổ sung"}
        </Button>
      </>
    );
  } else if (mode === "reject") {
    footer = (
      <>
        {back}
        <Button
          variant="destructive"
          size="lg"
          className="bg-destructive text-white hover:bg-destructive/90 dark:text-neutral-950"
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
        {canAct ? (
          <Button variant="outline" size="lg" onClick={() => setMode("needs_info")}>
            Yêu cầu bổ sung
          </Button>
        ) : null}
        {canAct && !verified ? (
          <Button variant="brand" size="lg" onClick={() => setMode("verify")}>
            <Icon icon={CheckmarkCircle02Icon} /> Xác minh
          </Button>
        ) : null}
      </>
    );
  }

  const title =
    mode === "verify"
      ? "Xác minh doanh nghiệp này?"
      : mode === "needs_info"
        ? "Yêu cầu doanh nghiệp bổ sung?"
        : mode === "reject"
          ? verified
            ? "Thu hồi xác minh?"
            : "Từ chối hồ sơ này?"
          : (item?.name ?? "Doanh nghiệp");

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
              <CompanyAvatar name={r.name} logo={null} size={44} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-semibold">{r.name}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {[r.legalName, r.taxCode && `MST ${r.taxCode}`].filter(Boolean).join(" · ") ||
                    "Chưa khai thông tin pháp lý"}
                  {r.pendingPostings ? <span className="sm:hidden"> · {r.pendingPostings} tin chờ duyệt</span> : null}
                </span>
              </span>
              {r.pendingPostings ? (
                <ToneBadge tone="info" className="hidden sm:inline-flex">
                  {r.pendingPostings} tin chờ duyệt
                </ToneBadge>
              ) : null}
              <ToneBadge tone={r.tone} className="hidden sm:inline-flex">
                {r.statusLabel}
              </ToneBadge>
              <span className="hidden shrink-0 text-sm text-muted-foreground md:block">{r.submittedAt ?? "-"}</span>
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
              <CompanyAvatar name={item.name} logo={null} size={44} />
              <span className="min-w-0 break-words">{title}</span>
            </span>
          ) : (
            "Doanh nghiệp"
          )
        }
        description={
          item ? (
            mode === "view" ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <ToneBadge tone={item.tone}>{item.statusLabel}</ToneBadge>
                {item.submittedAt ? <span>Gửi {item.submittedAt}</span> : null}
              </span>
            ) : (
              <span className="break-words">{item.name}</span>
            )
          ) : undefined
        }
        footer={footer}
      >
        {item && mode === "view" ? <Detail item={item} /> : null}

        {item && mode === "verify" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Chỉ doanh nghiệp đã xác minh mới nhận và xem được hồ sơ ứng viên (CV có dữ liệu cá nhân). Bạn đã đối chiếu
              mã số thuế và tên pháp lý dưới đây với thông tin công khai chưa? Bạn tra được ở{" "}
              <a
                href="https://dangkykinhdoanh.gov.vn"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-4"
              >
                dangkykinhdoanh.gov.vn
              </a>
              . Sau khi xác minh, tin của doanh nghiệp này được duyệt như bình thường.
            </p>
            {identityMissing ? (
              <p role="alert" className="rounded-xl bg-warning/15 px-3 py-2.5 text-sm">
                Hồ sơ thiếu mã số thuế hoặc tên pháp lý nên chưa xác minh được. Bạn chọn Yêu cầu bổ sung.
              </p>
            ) : null}
            <dl className="flex flex-col gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Mã số thuế</dt>
                <dd className="font-mono break-all">{item.taxCode || "Chưa khai"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tên pháp lý</dt>
                <dd className="break-words">{item.legalName || "Chưa khai"}</dd>
              </div>
            </dl>
            <fieldset className="flex flex-col gap-2">
              <legend id="method-legend" className="mb-1 text-sm font-medium">
                Bạn đã xác nhận người đăng bằng cách nào?
              </legend>
              <RadioGroup
                value={method}
                onValueChange={(v) => {
                  setMethod(v as EmployerMethod);
                  setErrors({});
                }}
                aria-labelledby="method-legend"
                aria-describedby={errors.method ? "method-error method-note" : "method-note"}
                aria-invalid={Boolean(errors.method)}
              >
                {EMPLOYER_METHODS.map((m) => (
                  <Label
                    key={m}
                    htmlFor={`method-${m}`}
                    className="flex min-h-10 cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 leading-snug font-normal"
                  >
                    <RadioGroupItem id={`method-${m}`} value={m} className="mt-0.5" />
                    {EMPLOYER_METHOD_LABELS[m]}
                  </Label>
                ))}
              </RadioGroup>
              {errors.method ? (
                <p id="method-error" className="text-xs text-destructive" role="alert">
                  {errors.method}
                </p>
              ) : null}
              <p id="method-note" className="text-xs text-muted-foreground">
                Chỉ gọi số lấy từ nguồn công khai (không gọi số người đăng khai), chỉ nêu tên và chức danh người đăng,
                không ghi âm và không nhắc tới ứng viên. Số điện thoại và email người đăng khai chỉ để liên hệ làm rõ hồ
                sơ, không dùng làm bằng chứng.
              </p>
            </fieldset>
          </div>
        ) : null}

        {item && (mode === "needs_info" || mode === "reject") ? (
          <div className="flex flex-col gap-4">
            {revokeWarning}
            <p className="text-sm text-muted-foreground">
              {mode === "needs_info"
                ? "Người đăng đọc lời nhắn này trong hồ sơ và trong email, rồi sửa và gửi lại."
                : "Người đăng đọc lý do trong hồ sơ và trong email. Họ vẫn sửa và gửi lại được nếu thấy có nhầm lẫn."}
            </p>
            <TextAreaField
              id={`note-${item.id}`}
              label={mode === "needs_info" ? "Cần bổ sung gì" : "Lý do"}
              rows={4}
              maxLength={EMPLOYER_NOTE_MAX}
              placeholder={
                mode === "needs_info"
                  ? "Ví dụ: Bạn bổ sung website chính thức của công ty."
                  : "Ví dụ: Mã số thuế không khớp với tên pháp lý."
              }
              hint={EMPLOYER_NOTE_HINT}
              value={note}
              error={errors.note}
              onChange={(e) => {
                setNote(e.target.value);
                setErrors({});
              }}
            />
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}
