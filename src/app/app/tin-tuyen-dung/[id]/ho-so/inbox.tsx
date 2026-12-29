"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download04Icon, FileViewIcon, InformationCircleIcon, Search01Icon } from "@hugeicons/core-free-icons";
import { TextAreaField, TextField, useAction } from "@/app/admin/_components/client";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  APPLICATION_STATUS_LABELS,
  EMPLOYER_STATUSES,
  STATUS_NOTE_MAX,
  type ApplicationStatusKey,
} from "@/lib/job-application";
import { formatDateTime, formatNumber } from "@/lib/format";
import { OFFER_STATUSES, type HiringView } from "@/lib/hiring";
import { INTERVIEW_MAX_DAYS_AHEAD, INTERVIEW_PLACE_MAX, parseInterviewLocal } from "@/lib/interview";
import { paginate } from "@/lib/paginate";
import { matchesSearch, SEARCH_MAX } from "@/lib/search";
import { cn } from "@/lib/utils";
import { updateApplicationStatusAction } from "@/server/jobapply/employer-actions";

/** Dữ liệu thuần của một hồ sơ trên hộp thư (đã định dạng ngày giờ ở máy chủ). */
export type InboxRow = {
  id: string;
  /** Mã hồ sơ, chỉ hiện ở hộp thư sharejob.vn nhận thay */
  code?: string;
  status: ApplicationStatusKey;
  tone: Tone;
  /** Họ tên ghi trên CV; rỗng = chưa có (hồ sơ nộp trước khi hệ thống lưu tên) */
  name: string;
  cvTitle: string;
  /** Tệp ứng viên tự tải lên */
  fromUpload: boolean;
  /** Đến từ giới thiệu của cộng tác viên */
  referred?: boolean;
  /** Nhận xét của người giới thiệu (kênh Tuyển hộ), ứng viên đã đọc và đồng ý cho xem */
  pitch?: string | null;
  /** Vòng phỏng vấn đang ở; null = chưa ghi */
  interviewRound?: number | null;
  /** Tên tin hồ sơ nộp vào; chỉ có ở hộp thư tổng hợp nhiều tin (hộp thư của một tin không cần) */
  postingTitle?: string;
  message: string;
  statusNote: string;
  /** Giờ hẹn phỏng vấn cho ô datetime-local (giờ Việt Nam); rỗng = chưa đặt */
  interviewAt: string;
  /** Giờ hẹn đã định dạng để hiển thị */
  interviewAtLabel: string | null;
  interviewPlace: string;
  submittedAt: string;
  statusAt: string;
  viewedAt: string | null;
  views: number;
  downloads: number;
} & Partial<HiringView>;

/** Phần "công cụ tuyển dụng" đang mở: danh mục lý do từ chối và có nhận đề nghị làm việc hay không. */
export type InboxHiring = { rejectReasons: string[]; offerEnabled: boolean };

const ROUNDS = ["1", "2", "3", "4", "5"];
const NO_ROUND = "none";
const PAGE_SIZE = 20;
/** Ít hồ sơ hơn mức này thì nhìn là thấy, không cần ô tìm. */
const SEARCH_FROM = 8;

/** Cột của bảng kanban. Hồ sơ đã rút không có cột: không còn gì để xử lý. */
const BOARD_STATUSES: ApplicationStatusKey[] = ["SUBMITTED", ...EMPLOYER_STATUSES];

const initial = (name: string) => (name.trim().charAt(0) || "?").toLocaleUpperCase("vi-VN");

/**
 * Danh sách hồ sơ của một tin; bấm một hồ sơ mở hộp chi tiết: xem hoặc tải CV (mỗi lần đều được ghi lại), đổi trạng thái
 * và ghi chú gửi ứng viên. Hồ sơ đã rút chỉ còn dòng trạng thái, không mở được.
 */
export function Inbox({
  rows,
  view = "list",
  hiring = { rejectReasons: [], offerEnabled: false },
  totals,
  total,
  filtered = false,
}: {
  rows: InboxRow[];
  view?: "list" | "board";
  hiring?: InboxHiring;
  /** Số hồ sơ thật của từng trạng thái; bảng chỉ tải các hồ sơ mới nhất nên không đếm theo danh sách */
  totals?: Partial<Record<ApplicationStatusKey, number>>;
  /** Số hồ sơ thật khớp bộ lọc đang chọn; lớn hơn số dòng nghĩa là chỉ tải các hồ sơ mới nhất */
  total?: number;
  /** Danh sách đang lọc theo trạng thái: không gợi ý lọc thêm để thấy hồ sơ cũ */
  filtered?: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<ApplicationStatusKey>("VIEWED");
  const [note, setNote] = React.useState("");
  const [interviewAt, setInterviewAt] = React.useState("");
  const [interviewPlace, setInterviewPlace] = React.useState("");
  const [round, setRound] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [rejectReason, setRejectReason] = React.useState("");
  const [offerSalary, setOfferSalary] = React.useState("");
  const [offerStartDate, setOfferStartDate] = React.useState("");
  const [dragOver, setDragOver] = React.useState<ApplicationStatusKey | null>(null);
  // Tìm và chia trang trên trình duyệt: họ tên ứng viên không lên URL, không gửi về máy chủ
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(0);
  const searching = query.trim().length > 0;
  const matched = searching
    ? rows.filter((r) =>
        // Hồ sơ đã rút không còn tên, chỉ tìm được theo mã (email báo rút hồ sơ ghi mã này)
        r.status === "WITHDRAWN" ? matchesSearch(query, r.code) : matchesSearch(query, r.name, r.code, r.postingTitle),
      )
    : rows;
  const paged = paginate(matched, page, PAGE_SIZE);
  const listRef = React.useRef<HTMLUListElement>(null);
  const olderHint = filtered
    ? ""
    : view === "board"
      ? " Hồ sơ cũ hơn: chuyển sang Danh sách rồi lọc theo trạng thái."
      : " Hồ sơ cũ hơn: bạn lọc theo trạng thái.";
  const lastRow = React.useRef<InboxRow | null>(null);
  const found = rows.find((r) => r.id === selectedId) ?? null;
  if (found) lastRow.current = found;
  const row = found ?? lastRow.current;

  function open(r: InboxRow, next?: ApplicationStatusKey) {
    setSelectedId(r.id);
    // "Đã nộp" là trạng thái hệ thống: hồ sơ mới mở ra thì đề xuất "Đã xem"
    setStatus(next ?? (r.status === "SUBMITTED" || r.status === "WITHDRAWN" ? "VIEWED" : r.status));
    setRejectReason(r.rejectReason ?? "");
    setOfferSalary(r.offerSalary ?? "");
    setOfferStartDate(r.offerStartDate ?? "");
    setNote(r.statusNote);
    setInterviewAt(r.interviewAt);
    setInterviewPlace(r.interviewPlace);
    setRound(r.interviewRound ? String(r.interviewRound) : "");
    setErrors({});
  }

  function close() {
    if (pending) return;
    setSelectedId(null);
  }

  // Hộp mở bằng state (không có DialogTrigger) nên tự trả con trỏ về thẻ / hàng vừa bấm sau khi đóng
  const openedId = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (selectedId) {
      openedId.current = selectedId;
      return;
    }
    const id = openedId.current;
    if (!id) return;
    const timer = window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus(), 350);
    return () => window.clearTimeout(timer);
  }, [selectedId]);

  // Lịch phỏng vấn chỉ tính khi trạng thái là "Mời phỏng vấn"
  const scheduleChanged =
    status === "INTERVIEW" &&
    (row?.interviewAt !== interviewAt ||
      row?.interviewPlace !== interviewPlace.trim() ||
      (row?.interviewRound ? String(row.interviewRound) : "") !== round);
  const offering = hiring.offerEnabled && OFFER_STATUSES.includes(status);
  const decisionChanged =
    row !== null &&
    ((status === "REJECTED" && (row.rejectReason ?? "") !== rejectReason) ||
      (offering && ((row.offerSalary ?? "") !== offerSalary.trim() || (row.offerStartDate ?? "") !== offerStartDate)));
  const changed =
    row !== null && (row.status !== status || row.statusNote !== note.trim() || scheduleChanged || decisionChanged);
  // Lý do đã lưu vẫn hiện để giữ được, dù Admin đã bỏ nó khỏi danh mục
  const reasons =
    row?.rejectReason && !hiring.rejectReasons.includes(row.rejectReason)
      ? [row.rejectReason, ...hiring.rejectReasons]
      : hiring.rejectReasons;
  const willClearOffer =
    row !== null && Boolean(row.offerSalary || row.offerStartDate) && !OFFER_STATUSES.includes(status);

  async function save() {
    if (!row) return;
    const r = await run(() =>
      updateApplicationStatusAction({
        id: row.id,
        status,
        note,
        interviewAt: status === "INTERVIEW" ? interviewAt : "",
        interviewPlace: status === "INTERVIEW" ? interviewPlace : "",
        interviewRound: status === "INTERVIEW" && round ? Number(round) : null,
        rejectReason: status === "REJECTED" ? rejectReason : "",
        offerSalary: offering ? offerSalary : "",
        offerStartDate: offering ? offerStartDate : "",
      }),
    );
    if (r.ok) setSelectedId(null);
    else {
      const fe = r.fieldErrors ?? {};
      setErrors(fe);
      // Đưa con trỏ tới ô lỗi đầu tiên (nút Lưu nằm ở chân hộp, ô lỗi có thể đang ngoài vùng nhìn thấy)
      const targets: Array<[string, string]> = [
        ["rejectReason", "reject-reason-0"],
        ["offerSalary", "offer-salary"],
        ["offerStartDate", "offer-start"],
        ["interviewAt", "interview-at"],
        ["interviewPlace", "interview-place"],
        ["note", "status-note"],
      ];
      const first = targets.find(([key]) => fe[key])?.[1];
      if (first) window.setTimeout(() => document.getElementById(first)?.focus(), 0);
    }
  }

  // Xem trước giờ ứng viên sẽ thấy; nhập theo giờ Việt Nam bất kể múi giờ của máy
  const interviewPreview = (() => {
    const at = interviewAt ? parseInterviewLocal(interviewAt) : null;
    return at ? formatDateTime(at) : null;
  })();
  const willClearSchedule =
    row !== null && row.status === "INTERVIEW" && row.interviewAt !== "" && status !== "INTERVIEW";

  // Mở CV làm đổi trạng thái "Đã nộp" → "Đã xem" ở máy chủ: tải lại danh sách sau khi tab CV mở
  const refreshSoon = () => window.setTimeout(() => router.refresh(), 1500);

  const board = (
    <div
      tabIndex={0}
      role="region"
      aria-label="Bảng hồ sơ theo trạng thái"
      className="overflow-x-auto pb-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-start gap-3">
        {BOARD_STATUSES.map((column) => {
          const cards = matched.filter((r) => r.status === column);
          // "Đã nộp" do hệ thống đặt: không kéo hồ sơ trở lại cột này
          const droppable = column !== "SUBMITTED";
          return (
            <section
              key={column}
              aria-label={APPLICATION_STATUS_LABELS[column]}
              onDragOver={(e) => {
                if (!droppable) return;
                e.preventDefault();
                setDragOver(column);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const dropped = rows.find((r) => r.id === e.dataTransfer.getData("text/plain"));
                // Thả chỉ mở hộp với trạng thái mới chọn sẵn; chưa lưu gì cho tới khi bấm "Lưu trạng thái"
                if (droppable && dropped && dropped.status !== column) open(dropped, column);
              }}
              className={cn(
                "flex w-64 shrink-0 flex-col gap-2 rounded-2xl border bg-muted/30 p-2.5",
                dragOver === column && "border-primary/50 bg-primary/5",
              )}
            >
              <h3 className="px-1 text-sm font-semibold">
                {APPLICATION_STATUS_LABELS[column]}{" "}
                <span className="font-normal text-muted-foreground">
                  · {searching ? cards.length : (totals?.[column] ?? cards.length)}
                </span>
              </h3>
              {cards.length ? (
                <ul className="flex flex-col gap-2">
                  {cards.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        draggable
                        data-row={r.id}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", r.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => setDragOver(null)}
                        onClick={() => open(r)}
                        className="flex w-full flex-col gap-1 rounded-xl border bg-card p-3 text-left text-sm outline-none transition-colors hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <span className="font-semibold break-words">
                          {r.name || "Ứng viên (chưa có tên trên hồ sơ)"}
                        </span>
                        <span className="text-xs text-muted-foreground">Nộp {r.submittedAt}</span>
                        {r.referred ? <ToneBadge tone="info">Qua cộng tác viên</ToneBadge> : null}
                        {column === "INTERVIEW" && (r.interviewAtLabel || r.interviewRound) ? (
                          <span className="text-xs font-medium">
                            {[
                              r.interviewRound ? `Vòng ${r.interviewRound}` : "",
                              r.interviewAtLabel ? `Hẹn ${r.interviewAtLabel}` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        ) : null}
                        {column === "REJECTED" && r.rejectReason ? (
                          <span className="text-xs text-muted-foreground">{r.rejectReason}</span>
                        ) : null}
                        {OFFER_STATUSES.includes(column) && r.offerStartLabel ? (
                          <span className="text-xs font-medium">Đi làm {r.offerStartLabel}</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-1 py-3 text-xs text-muted-foreground">Chưa có hồ sơ.</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {rows.length > SEARCH_FROM || query ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-52 flex-1 sm:max-w-sm">
            <Icon
              icon={Search01Icon}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Tìm ứng viên theo tên"
              placeholder="Tìm ứng viên theo tên"
              maxLength={SEARCH_MAX}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="bg-card pl-9"
            />
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {searching ? `Khớp ${formatNumber(matched.length)} / ${formatNumber(rows.length)}` : ""}
          </p>
        </div>
      ) : null}
      {total !== undefined && total > rows.length ? (
        <p role="note" className="px-1 text-sm text-muted-foreground">
          Đang hiện {formatNumber(rows.length)} hồ sơ mới nhất trên tổng {formatNumber(total)}.{olderHint} Ô tìm chỉ
          thấy các hồ sơ đang hiện.
        </p>
      ) : null}
      {searching && !matched.length ? (
        <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Không có ứng viên nào khớp.
        </p>
      ) : view === "board" ? (
        board
      ) : (
        <ul
          ref={listRef}
          tabIndex={-1}
          aria-label="Danh sách hồ sơ"
          className="scroll-mt-24 divide-y overflow-hidden rounded-2xl border bg-card outline-none"
        >
          {paged.items.map((r) => {
            const withdrawn = r.status === "WITHDRAWN";
            const body = (
              <>
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-base font-semibold text-primary"
                >
                  {withdrawn ? "-" : initial(r.name)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold">
                      {withdrawn ? "Ứng viên đã rút hồ sơ" : r.name || "Ứng viên (chưa có tên trên hồ sơ)"}
                    </span>
                    {r.status === "SUBMITTED" ? (
                      <span className="shrink-0 rounded-full bg-brand-blue/15 px-2 py-0.5 text-xs font-semibold text-brand-blue">
                        Mới
                      </span>
                    ) : null}
                  </span>
                  <span className="truncate text-sm text-muted-foreground">
                    {r.code ? `Mã ${r.code} · ` : ""}
                    {withdrawn
                      ? `${r.postingTitle ? `${r.postingTitle} · ` : ""}Rút ${r.statusAt}`
                      : `${r.postingTitle ? `${r.postingTitle} · ` : ""}${r.cvTitle} · Nộp ${r.submittedAt}`}
                  </span>
                  {r.status === "INTERVIEW" && (r.interviewAtLabel || r.interviewRound) ? (
                    <span className="text-sm font-medium">
                      {[
                        r.interviewRound ? `Vòng ${r.interviewRound}` : "",
                        r.interviewAtLabel ? `Hẹn lúc ${r.interviewAtLabel.replace(" · ", " ngày ")}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <ToneBadge tone={r.tone}>{APPLICATION_STATUS_LABELS[r.status]}</ToneBadge>
                  {r.referred ? <ToneBadge tone="info">Qua cộng tác viên</ToneBadge> : null}
                </span>
              </>
            );
            return (
              <li key={r.id}>
                {withdrawn ? (
                  <div className="flex w-full items-center gap-4 px-4 py-3.5 opacity-70 sm:px-5">{body}</div>
                ) : (
                  <button
                    type="button"
                    data-row={r.id}
                    onClick={() => open(r)}
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-5"
                  >
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {view === "board" ? null : <Pager view={paged} onChange={setPage} targetRef={listRef} />}

      <ResponsiveDialog
        open={selectedId !== null}
        onOpenChange={(o) => !o && close()}
        scrollBody
        className="sm:max-w-2xl"
        title={row ? <span className="break-words">{row.name || "Hồ sơ ứng viên"}</span> : "Hồ sơ ứng viên"}
        description={
          row ? (
            <span className="wrap-anywhere">
              {row.code ? `Mã ${row.code} · ` : ""}
              {row.postingTitle ? `${row.postingTitle} · ` : ""}
              {row.cvTitle} · Nộp {row.submittedAt}
            </span>
          ) : undefined
        }
        footer={
          <>
            <Button variant="outline" size="lg" onClick={close} disabled={pending}>
              Đóng
            </Button>
            <Button variant="brand" size="lg" onClick={save} disabled={pending || !changed}>
              {pending ? "Đang lưu..." : "Lưu trạng thái"}
            </Button>
          </>
        }
      >
        {row ? (
          <div className="flex flex-col gap-5">
            {row.referred ? (
              <p role="note" className="rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
                Hồ sơ này do một cộng tác viên giới thiệu cho tin đang tuyển hộ. Nhận người này thì phát sinh phí tuyển
                hộ đã thoả thuận với sharejob.vn.
              </p>
            ) : null}
            {row.pitch ? (
              <section className="flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold">Nhận xét của người giới thiệu</h3>
                <p className="rounded-xl border bg-card px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-line">
                  {row.pitch}
                </p>
                <p className="text-xs text-muted-foreground">
                  Cộng tác viên viết, ứng viên đã đọc và đồng ý cho bạn xem. sharejob.vn không xác minh nội dung này.
                </p>
              </section>
            ) : null}
            <div className="flex flex-col gap-2 rounded-2xl border bg-muted/30 p-4">
              <p className="text-sm font-semibold">CV đã nộp</p>
              {row.fromUpload ? (
                <p role="note" className="text-sm text-muted-foreground">
                  Đây là tệp ứng viên tự tải lên, không phải CV tạo trên sharejob.vn. Hệ thống không quét virus: mở bằng
                  trình đọc PDF đã cập nhật và cẩn thận với đường dẫn trong tệp.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/ung-tuyen/${row.id}/pdf?xem=1`} target="_blank" rel="noopener" onClick={refreshSoon}>
                    <Icon icon={FileViewIcon} /> Xem CV
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/ung-tuyen/${row.id}/pdf`} onClick={refreshSoon}>
                    <Icon icon={Download04Icon} /> Tải CV
                  </a>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Đã xem {row.views} lần, đã tải {row.downloads} lần
                {row.viewedAt ? ` · Mở lần đầu ${row.viewedAt}` : ""}. Mỗi lần mở xem hoặc tải đều được ghi lại; ứng
                viên thấy thời điểm mở lần đầu và số lần tải.
              </p>
            </div>

            {row.message ? (
              <section className="flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold">Lời nhắn của ứng viên</h3>
                <p className="rounded-xl border bg-card px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-line">
                  {row.message}
                </p>
              </section>
            ) : null}

            {row.screening?.length ? (
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Câu trả lời sàng lọc</h3>
                <dl className="flex flex-col gap-2.5 rounded-xl border bg-card px-4 py-3 text-sm">
                  {row.screening.map((s, i) => (
                    <div key={i} className="flex flex-col gap-0.5">
                      <dt className="font-medium break-words">{s.question}</dt>
                      <dd className="leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                        {s.answer}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}

            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">Trạng thái hồ sơ</h3>
              <RadioGroup
                value={status}
                onValueChange={(v) => {
                  setStatus(v as ApplicationStatusKey);
                  setErrors({});
                }}
                aria-label="Trạng thái hồ sơ"
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {EMPLOYER_STATUSES.map((s) => (
                  <label
                    key={s}
                    htmlFor={`st-${s}`}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm",
                      status === s && "border-primary/40 bg-primary/5",
                    )}
                  >
                    <RadioGroupItem id={`st-${s}`} value={s} />
                    {APPLICATION_STATUS_LABELS[s]}
                  </label>
                ))}
              </RadioGroup>
              {status === "INTERVIEW" ? (
                <div className="grid gap-3 rounded-xl border bg-card p-3.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <span id="interview-round-label" className="text-sm font-medium">
                      Vòng phỏng vấn (không bắt buộc)
                    </span>
                    <RadioGroup
                      value={round || NO_ROUND}
                      onValueChange={(v) => {
                        setRound(v === NO_ROUND ? "" : v);
                        setErrors({});
                      }}
                      aria-labelledby="interview-round-label"
                      className="flex flex-wrap gap-2"
                    >
                      {[NO_ROUND, ...ROUNDS].map((n) => (
                        <label
                          key={n}
                          htmlFor={`round-${n}`}
                          className={cn(
                            "flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm",
                            (round || NO_ROUND) === n && "border-primary/40 bg-primary/5",
                          )}
                        >
                          <RadioGroupItem id={`round-${n}`} value={n} />{" "}
                          {n === NO_ROUND ? "Chưa ghi vòng" : `Vòng ${n}`}
                        </label>
                      ))}
                    </RadioGroup>
                    <p className="text-xs text-muted-foreground">
                      Qua vòng mới thì chọn vòng tiếp theo và đặt giờ mới. Ứng viên và người giới thiệu (nếu có) thấy
                      vòng và giờ hẹn.
                    </p>
                  </div>
                  <TextField
                    id="interview-at"
                    label="Giờ hẹn (giờ Việt Nam, GMT+7)"
                    hint={`Không bắt buộc. Đặt trong ${INTERVIEW_MAX_DAYS_AHEAD} ngày tới.`}
                    type="datetime-local"
                    value={interviewAt}
                    error={errors.interviewAt}
                    onChange={(e) => {
                      setInterviewAt(e.target.value);
                      setErrors({});
                    }}
                  />
                  <TextField
                    id="interview-place"
                    label="Địa điểm (không bắt buộc)"
                    hint="Ví dụ: Văn phòng tầng 5, 12 Nguyễn Huệ, hoặc Phỏng vấn trực tuyến. Không ghi đường dẫn hay số giấy tờ."
                    maxLength={INTERVIEW_PLACE_MAX}
                    value={interviewPlace}
                    error={errors.interviewPlace}
                    onChange={(e) => {
                      setInterviewPlace(e.target.value);
                      setErrors({});
                    }}
                  />
                  <div className="flex flex-col gap-1.5 sm:col-span-2" aria-live="polite">
                    {interviewPreview ? (
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span>
                          Ứng viên sẽ thấy: <strong className="font-semibold">{interviewPreview}</strong> (giờ Việt Nam)
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setInterviewAt("");
                            setErrors({});
                          }}
                        >
                          Xoá giờ hẹn
                        </Button>
                      </p>
                    ) : null}
                    <p role="note" className="text-xs text-muted-foreground">
                      Ứng viên thấy lịch trong tài khoản và nhận email nhắc trước giờ hẹn (email không kèm địa điểm).
                      Hãy nhập theo giờ Việt Nam dù máy bạn đang ở múi giờ khác.
                    </p>
                  </div>
                </div>
              ) : null}
              {status === "REJECTED" && reasons.length ? (
                <div className="flex flex-col gap-2.5 rounded-xl border bg-card p-3.5">
                  <h4 id="reject-reason-title" className="text-sm font-medium">
                    Lý do chưa phù hợp (ứng viên đọc được)
                  </h4>
                  <RadioGroup
                    value={rejectReason}
                    onValueChange={(v) => {
                      setRejectReason(v);
                      setErrors({});
                    }}
                    aria-labelledby="reject-reason-title"
                    aria-describedby={errors.rejectReason ? "reject-reason-error" : undefined}
                    className="gap-2"
                  >
                    {reasons.map((reason, i) => (
                      <label key={reason} htmlFor={`reject-reason-${i}`} className="flex cursor-pointer gap-3 text-sm">
                        <RadioGroupItem id={`reject-reason-${i}`} value={reason} className="mt-0.5" />
                        <span className="min-w-0 break-words">{reason}</span>
                      </label>
                    ))}
                  </RadioGroup>
                  {errors.rejectReason ? (
                    <p id="reject-reason-error" role="alert" className="text-xs text-destructive">
                      {errors.rejectReason}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {offering ? (
                <div className="grid gap-3 rounded-xl border bg-card p-3.5 sm:grid-cols-2">
                  <TextField
                    id="offer-salary"
                    label="Lương đề nghị (triệu/tháng)"
                    hint="Không bắt buộc. Ví dụ 15 hoặc 18,5. Ứng viên đọc được."
                    inputMode="decimal"
                    value={offerSalary}
                    error={errors.offerSalary}
                    onChange={(e) => {
                      setOfferSalary(e.target.value);
                      setErrors({});
                    }}
                  />
                  <TextField
                    id="offer-start"
                    label="Ngày đi làm"
                    hint="Không bắt buộc."
                    type="date"
                    value={offerStartDate}
                    error={errors.offerStartDate}
                    onChange={(e) => {
                      setOfferStartDate(e.target.value);
                      setErrors({});
                    }}
                  />
                  <p role="note" className="text-xs text-muted-foreground sm:col-span-2">
                    Ghi để hai bên cùng theo dõi, không thay cho thư mời hay hợp đồng lao động. Email báo ứng viên không
                    kèm mức lương.
                  </p>
                </div>
              ) : null}
              {willClearOffer ? (
                <p role="note" className="text-xs text-muted-foreground">
                  Lương đề nghị và ngày đi làm đã ghi sẽ bị xoá khi bạn đổi sang trạng thái này.
                </p>
              ) : null}
              {willClearSchedule ? (
                <p role="note" className="text-xs text-muted-foreground">
                  Lịch phỏng vấn hiện tại sẽ bị xoá khi bạn đổi sang trạng thái này.
                </p>
              ) : null}
              <TextAreaField
                id="status-note"
                label="Ghi chú gửi ứng viên (không bắt buộc)"
                hint="Ứng viên đọc được ghi chú này trong tài khoản. Nên ghi email liên hệ nếu cần ứng viên báo đổi lịch. Không ghi đường dẫn, số giấy tờ hay yêu cầu đóng tiền."
                rows={3}
                maxLength={STATUS_NOTE_MAX}
                value={note}
                error={errors.note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setErrors({});
                }}
              />
              <p role="note" className="flex gap-2 text-xs text-muted-foreground">
                <Icon icon={InformationCircleIcon} size={16} className="mt-0.5 shrink-0" />
                Khi bạn đổi trạng thái sang rút gọn, phỏng vấn, đề nghị, nhận việc hoặc chưa phù hợp, ứng viên nhận
                email thông báo (không kèm ghi chú).
              </p>
            </section>
          </div>
        ) : null}
      </ResponsiveDialog>
    </>
  );
}
