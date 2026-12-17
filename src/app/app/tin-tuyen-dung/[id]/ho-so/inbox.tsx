"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download04Icon, FileViewIcon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { TextAreaField, TextField, useAction } from "@/app/admin/_components/client";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  APPLICATION_STATUS_LABELS,
  EMPLOYER_STATUSES,
  STATUS_NOTE_MAX,
  type ApplicationStatusKey,
} from "@/lib/job-application";
import { formatDateTime } from "@/lib/format";
import { INTERVIEW_MAX_DAYS_AHEAD, INTERVIEW_PLACE_MAX, parseInterviewLocal } from "@/lib/interview";
import { cn } from "@/lib/utils";
import { updateApplicationStatusAction } from "@/server/jobapply/employer-actions";

/** Dữ liệu thuần của một hồ sơ trên hộp thư (đã định dạng ngày giờ ở máy chủ). */
export type InboxRow = {
  id: string;
  status: ApplicationStatusKey;
  tone: Tone;
  /** Họ tên ghi trên CV; rỗng = chưa có (hồ sơ nộp trước khi hệ thống lưu tên) */
  name: string;
  cvTitle: string;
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
};

const initial = (name: string) => (name.trim().charAt(0) || "?").toLocaleUpperCase("vi-VN");

/**
 * Danh sách hồ sơ của một tin; bấm một hồ sơ mở hộp chi tiết: xem hoặc tải CV (mỗi lần đều được ghi lại), đổi trạng thái
 * và ghi chú gửi ứng viên. Hồ sơ đã rút chỉ còn dòng trạng thái, không mở được.
 */
export function Inbox({ rows }: { rows: InboxRow[] }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<ApplicationStatusKey>("VIEWED");
  const [note, setNote] = React.useState("");
  const [interviewAt, setInterviewAt] = React.useState("");
  const [interviewPlace, setInterviewPlace] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const lastRow = React.useRef<InboxRow | null>(null);
  const found = rows.find((r) => r.id === selectedId) ?? null;
  if (found) lastRow.current = found;
  const row = found ?? lastRow.current;

  function open(r: InboxRow) {
    setSelectedId(r.id);
    // "Đã nộp" là trạng thái hệ thống: hồ sơ mới mở ra thì đề xuất "Đã xem"
    setStatus(r.status === "SUBMITTED" || r.status === "WITHDRAWN" ? "VIEWED" : r.status);
    setNote(r.statusNote);
    setInterviewAt(r.interviewAt);
    setInterviewPlace(r.interviewPlace);
    setErrors({});
  }

  function close() {
    if (pending) return;
    setSelectedId(null);
  }

  // Lịch phỏng vấn chỉ tính khi trạng thái là "Mời phỏng vấn"
  const scheduleChanged =
    status === "INTERVIEW" && (row?.interviewAt !== interviewAt || row?.interviewPlace !== interviewPlace.trim());
  const changed = row !== null && (row.status !== status || row.statusNote !== note.trim() || scheduleChanged);

  async function save() {
    if (!row) return;
    const r = await run(() =>
      updateApplicationStatusAction({
        id: row.id,
        status,
        note,
        interviewAt: status === "INTERVIEW" ? interviewAt : "",
        interviewPlace: status === "INTERVIEW" ? interviewPlace : "",
      }),
    );
    if (r.ok) setSelectedId(null);
    else {
      const fe = r.fieldErrors ?? {};
      setErrors(fe);
      // Đưa con trỏ tới ô lỗi đầu tiên (nút Lưu nằm ở chân hộp, ô lỗi có thể đang ngoài vùng nhìn thấy)
      const first = fe.interviewAt
        ? "interview-at"
        : fe.interviewPlace
          ? "interview-place"
          : fe.note
            ? "status-note"
            : null;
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

  return (
    <>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {rows.map((r) => {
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
                  {withdrawn
                    ? `${r.postingTitle ? `${r.postingTitle} · ` : ""}Rút ${r.statusAt}`
                    : `${r.postingTitle ? `${r.postingTitle} · ` : ""}${r.cvTitle} · Nộp ${r.submittedAt}`}
                </span>
                {r.status === "INTERVIEW" && r.interviewAtLabel ? (
                  <span className="text-sm font-medium">Hẹn lúc {r.interviewAtLabel.replace(" · ", " ngày ")}</span>
                ) : null}
              </span>
              <ToneBadge tone={r.tone}>{APPLICATION_STATUS_LABELS[r.status]}</ToneBadge>
            </>
          );
          return (
            <li key={r.id}>
              {withdrawn ? (
                <div className="flex w-full items-center gap-4 px-4 py-3.5 opacity-70 sm:px-5">{body}</div>
              ) : (
                <button
                  type="button"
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

      <ResponsiveDialog
        open={selectedId !== null}
        onOpenChange={(o) => !o && close()}
        scrollBody
        className="sm:max-w-2xl"
        title={row ? <span className="break-words">{row.name || "Hồ sơ ứng viên"}</span> : "Hồ sơ ứng viên"}
        description={
          row ? `${row.postingTitle ? `${row.postingTitle} · ` : ""}${row.cvTitle} · Nộp ${row.submittedAt}` : undefined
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
            <div className="flex flex-col gap-2 rounded-2xl border bg-muted/30 p-4">
              <p className="text-sm font-semibold">CV đã nộp</p>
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
