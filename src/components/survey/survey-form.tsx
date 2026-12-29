"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Cancel01Icon, InformationCircleIcon, Search01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useAction } from "@/app/admin/_components/client";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ROLE_INFO, type AccountRole } from "@/lib/account-role";
import { SURVEY_LIMITS, SURVEY_NOTICE_TITLE, validateAnswers, type SurveyQuestionView } from "@/lib/survey";
import { cn, foldVi } from "@/lib/utils";
import { skipSurveyAction, submitSurveyAction } from "@/server/survey/actions";

type Answers = Record<string, string | string[]>;

/** Từ ngần này đáp án trở lên thì MULTI có ô tìm và danh sách cuộn. */
const SEARCH_FROM = 12;

/**
 * Đáp án dạng chip gọn, xếp hàng ngang và tự xuống dòng. Vẫn giữ ô tròn / ô vuông của Radix bên trong để phân biệt câu
 * chọn một với câu chọn nhiều và để bàn phím, trình đọc màn hình dùng như cũ. Không đổi độ đậm chữ khi chọn (chip đổi
 * bề ngang sẽ làm cả hàng nhảy). `relative`: ô ẩn của Radix (position absolute) phải bám vào chip, nếu không nó thoát khỏi
 * vùng cuộn của danh sách dài và kéo dài cả trang. `group/field-label` tắt vòng focus của ô bên trong, chip tự vẽ vòng.
 */
/** Chip không bấm được: đã chọn đủ số lượng, hoặc quản trị viên đang xem thử. */
const CHIP_OFF = "cursor-not-allowed opacity-55";
const CHIP =
  "group/field-label relative inline-flex min-h-9 max-w-full items-center gap-2 rounded-4xl border bg-background px-3.5 py-1.5 text-sm transition-colors has-[:focus-visible]:border-ring has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 max-md:min-h-10";
const CHIP_ON = "border-primary/50 bg-primary/10 text-primary";

function Required() {
  return (
    <>
      <span aria-hidden className="ml-0.5 text-destructive">
        *
      </span>
      <span className="sr-only"> (bắt buộc)</span>
    </>
  );
}

/** Câu chọn đáp án gắn nhãn bằng aria-labelledby; chỉ ô nhập đường dẫn mới có <label> thật. */
function QuestionLabel({ q, index }: { q: SurveyQuestionView; index: number }) {
  const cls = "block text-[15px] leading-snug font-semibold";
  const content = (
    <>
      <span className="mr-1.5 text-muted-foreground tabular-nums">{index + 1}.</span>
      {q.label}
      {q.required ? <Required /> : null}
    </>
  );
  return q.kind === "URL" ? (
    <Label id={`q-${q.key}-label`} htmlFor={`q-${q.key}-input`} className={cls}>
      {content}
    </Label>
  ) : (
    <p id={`q-${q.key}-label`} className={cls}>
      {content}
    </p>
  );
}

function SingleChoice({
  q,
  value,
  invalid,
  locked,
  describedBy,
  onChange,
}: {
  q: SurveyQuestionView;
  value: string;
  invalid: boolean;
  /** Đang xem thử, không trả lời được */
  locked: boolean;
  describedBy?: string;
  onChange: (v: string) => void;
}) {
  return (
    <RadioGroup
      value={value}
      onValueChange={onChange}
      aria-labelledby={`q-${q.key}-label`}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      className="flex flex-wrap gap-2"
    >
      {q.options.map((o) => (
        <label
          key={o.value}
          htmlFor={`q-${q.key}-${o.value}`}
          className={cn(
            CHIP,
            locked ? CHIP_OFF : "cursor-pointer",
            value === o.value ? CHIP_ON : !locked && "hover:bg-muted/60",
          )}
        >
          <RadioGroupItem id={`q-${q.key}-${o.value}`} value={o.value} />
          <span className="min-w-0 break-words">{o.label}</span>
        </label>
      ))}
    </RadioGroup>
  );
}

function MultiChoice({
  q,
  value,
  locked,
  describedBy,
  onChange,
}: {
  q: SurveyQuestionView;
  value: string[];
  locked: boolean;
  describedBy?: string;
  onChange: (v: string[]) => void;
}) {
  const max = Math.min(q.maxSelect ?? SURVEY_LIMITS.selectMax, SURVEY_LIMITS.selectMax);
  const [search, setSearch] = React.useState("");
  const big = q.options.length > SEARCH_FROM;
  const needle = foldVi(search.trim());
  const shown = needle ? q.options.filter((o) => foldVi(o.label).includes(needle)) : q.options;
  const atMax = value.length >= max;
  const toggle = (v: string, on: boolean) => onChange(on ? [...value, v] : value.filter((x) => x !== v));
  const labelOf = (v: string) => q.options.find((o) => o.value === v)?.label ?? v;

  return (
    <div
      className="flex flex-col gap-2"
      role="group"
      aria-labelledby={`q-${q.key}-label`}
      aria-describedby={describedBy}
    >
      <p aria-live="polite" className="text-xs text-muted-foreground">
        Đã chọn {value.length}/{max}
        {atMax ? ". Bạn đã chọn đủ, bỏ một mục để chọn mục khác." : ""}
      </p>
      {big && value.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Đã chọn">
          {value.map((v) => (
            <li key={v}>
              <button
                type="button"
                onClick={() => toggle(v, false)}
                aria-label={`Bỏ chọn ${labelOf(v)}`}
                className="inline-flex h-7 max-w-full items-center gap-1 rounded-4xl bg-primary/10 pr-1.5 pl-2.5 text-xs font-medium text-primary hover:ring-1 hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-md:h-10 max-md:text-sm"
              >
                <span className="truncate">{labelOf(v)}</span>
                <Icon icon={Cancel01Icon} size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {big ? (
        <div className="relative">
          <Icon
            icon={Search01Icon}
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              // Enter trong ô tìm chỉ để lọc, không gửi cả form
              if (e.key === "Enter") e.preventDefault();
            }}
            placeholder="Tìm trong danh sách..."
            aria-label={`Tìm đáp án cho câu: ${q.label}`}
            className="pl-9"
          />
        </div>
      ) : null}
      <ul
        className={cn(
          "flex flex-wrap gap-2",
          big && "scroll-slim max-h-52 overflow-y-auto rounded-xl border bg-muted/30 p-2.5",
        )}
      >
        {shown.map((o) => {
          const checked = value.includes(o.value);
          const disabled = locked || (!checked && atMax);
          return (
            <li key={o.value} className="max-w-full">
              <label
                htmlFor={`q-${q.key}-${o.value}`}
                className={cn(
                  CHIP,
                  disabled ? CHIP_OFF : "cursor-pointer",
                  checked ? CHIP_ON : !disabled && "hover:bg-muted/60",
                )}
              >
                <Checkbox
                  id={`q-${q.key}-${o.value}`}
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(v) => toggle(o.value, v === true)}
                />
                <span className="min-w-0 break-words">{o.label}</span>
              </label>
            </li>
          );
        })}
        {shown.length === 0 ? (
          <li role="status" className="w-full px-1 py-2 text-sm text-muted-foreground">
            Không có kết quả khớp.
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * Form khảo sát theo vai trò. Câu trả lời gửi lên máy chủ kiểm tra lại toàn bộ (đáp án phải có trong danh sách,
 * số lượng tối đa, đường dẫn hợp lệ); phía trình duyệt chỉ kiểm tra trước cho nhanh bằng cùng một hàm.
 */
export function SurveyForm({
  role,
  questions,
  initial,
  firstTime,
  completed,
  canAnswer,
  notice,
  prefilled,
  formVersion,
  consentNeeded,
  consentLabel,
}: {
  role: AccountRole;
  questions: SurveyQuestionView[];
  initial: Answers;
  /** Vừa chọn vai trò: xong khảo sát thì đi tiếp như luồng đăng ký */
  firstTime: boolean;
  /** Đã từng hoàn thành: đang sửa lại */
  completed: boolean;
  /** Quản trị viên xem thử khu của vai trò mình không có thì không lưu được */
  canAnswer: boolean;
  notice: string;
  /** Một số câu được điền sẵn từ hồ sơ CV */
  prefilled: boolean;
  /** Mã băm nội dung form lúc mở trang; máy chủ đối chiếu để bằng chứng đồng ý là của đúng nội dung đã hiển thị */
  formVersion: string;
  /** Chưa đồng ý (hoặc nội dung đã đổi từ lần đồng ý trước): phải tích ô đồng ý mới lưu được */
  consentNeeded: boolean;
  consentLabel: string;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [answers, setAnswers] = React.useState<Answers>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [consent, setConsent] = React.useState(false);
  // "Để sau" cũng chạy qua `run`: tách cờ để nút lưu không hiện "Đang lưu..." khi người dùng bấm bỏ qua
  const [skipping, setSkipping] = React.useState(false);
  const formRef = React.useRef<HTMLFormElement>(null);

  function set(key: string, value: string | string[]) {
    setAnswers((a) => ({ ...a, [key]: value }));
    setErrors(({ [key]: _fixed, ...rest }) => rest);
  }

  function focusFirstError(found: Record<string, string>) {
    const first = questions.find((q) => found[q.key]);
    if (!first) return;
    const box = formRef.current?.querySelector<HTMLElement>(`#q-${first.key}`);
    // Vào thẳng ô nhập / lựa chọn đầu của câu lỗi để có vòng focus; khối bao ngoài chỉ là phương án dự phòng
    (box?.querySelector<HTMLElement>('input, [role="radio"], [role="checkbox"]') ?? box)?.focus();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !canAnswer) return;
    if (consentNeeded && !consent) return;
    const local = validateAnswers(questions, answers).errors;
    if (Object.keys(local).length) {
      setErrors(local);
      requestAnimationFrame(() => focusFirstError(local));
      return;
    }
    const r = await run(
      () => submitSurveyAction({ role, answers, firstTime, consent: consentNeeded ? consent : false, formVersion }),
      { refresh: false },
    );
    if (r.ok) {
      router.push(r.data.redirectTo);
      router.refresh();
      return;
    }
    const found = r.fieldErrors ?? {};
    setErrors(found);
    requestAnimationFrame(() => focusFirstError(found));
  }

  async function skip() {
    if (pending || !canAnswer) return;
    setSkipping(true);
    const r = await run(() => skipSurveyAction({ role, firstTime }), {
      refresh: false,
      success: "Bạn có thể trả lời sau.",
    });
    if (r.ok) {
      router.push(r.data.redirectTo);
      router.refresh();
    } else setSkipping(false);
  }

  const answeredCount = questions.filter((q) => {
    const v = answers[q.key];
    return Array.isArray(v) ? v.length > 0 : Boolean(v?.trim());
  }).length;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <section aria-labelledby="survey-notice" className="flex gap-3 rounded-2xl bg-primary/5 px-4 py-3.5 md:px-5">
        <Icon icon={InformationCircleIcon} size={18} className="mt-0.5 shrink-0 text-primary" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="survey-notice" className="text-sm font-semibold">
            {SURVEY_NOTICE_TITLE}
          </h2>
          <p className="text-[13px] leading-relaxed text-pretty text-muted-foreground">
            {notice} Chi tiết xem ở{" "}
            <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
              Chính sách bảo mật
            </Link>
            .
          </p>
        </div>
      </section>

      {!canAnswer ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-2.5 text-[13px] text-muted-foreground">
          Bạn đang xem thử với tư cách quản trị viên. Tài khoản chưa có vai trò này nên không lưu được câu trả lời.
        </p>
      ) : prefilled ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-2.5 text-[13px] text-muted-foreground">
          Một số câu được điền sẵn từ hồ sơ CV của bạn. Bạn sửa lại nếu chưa đúng.
        </p>
      ) : null}

      <fieldset disabled={!canAnswer} className="m-0 min-w-0 border-0 p-0">
        <legend className="sr-only">Các câu hỏi khảo sát</legend>
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="flex items-center gap-3 border-b px-5 py-3 md:px-6">
            <div
              role="progressbar"
              aria-label="Số câu đã trả lời"
              aria-valuemin={0}
              aria-valuemax={questions.length}
              aria-valuenow={answeredCount}
              className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-brand-gradient transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
              />
            </div>
            <p className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
              {answeredCount}/{questions.length} câu
            </p>
            {/* Người muốn bỏ qua không phải cuộn hết các câu hỏi mới thấy nút */}
            {canAnswer && !completed ? (
              <Button type="button" variant="ghost" size="sm" onClick={skip} disabled={pending}>
                Để sau
              </Button>
            ) : null}
          </div>
          <ol className="flex flex-col divide-y">
            {questions.map((q, i) => {
              const error = errors[q.key];
              const hintId = q.hint ? `q-${q.key}-hint` : undefined;
              const errorId = error ? `q-${q.key}-error` : undefined;
              const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
              const value = answers[q.key];
              return (
                <li key={q.key} className="px-5 py-4 md:px-6 md:py-5">
                  {/* tabIndex=-1: nhận focus khi có lỗi để người đọc màn hình nghe được thông báo lỗi */}
                  <div id={`q-${q.key}`} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2.5 outline-none">
                    <div className="flex flex-col gap-0.5">
                      <QuestionLabel q={q} index={i} />
                      {q.hint ? (
                        <p id={hintId} className="text-[13px] text-muted-foreground">
                          {q.hint}
                        </p>
                      ) : null}
                    </div>
                    {q.kind === "SINGLE" ? (
                      <SingleChoice
                        q={q}
                        value={typeof value === "string" ? value : ""}
                        invalid={Boolean(error)}
                        locked={!canAnswer}
                        describedBy={describedBy}
                        onChange={(v) => set(q.key, v)}
                      />
                    ) : q.kind === "MULTI" ? (
                      <MultiChoice
                        q={q}
                        value={Array.isArray(value) ? value : []}
                        locked={!canAnswer}
                        describedBy={describedBy}
                        onChange={(v) => set(q.key, v)}
                      />
                    ) : (
                      <Input
                        id={`q-${q.key}-input`}
                        type="text"
                        inputMode="url"
                        autoComplete="off"
                        placeholder="linkedin.com/in/ten-ban"
                        maxLength={SURVEY_LIMITS.url}
                        value={typeof value === "string" ? value : ""}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={describedBy}
                        onChange={(e) => set(q.key, e.target.value)}
                      />
                    )}
                    {error ? (
                      <p id={errorId} role="alert" className="text-sm text-destructive">
                        {error}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </fieldset>

      {canAnswer ? (
        <div className="flex flex-col gap-3.5 rounded-2xl border bg-card px-5 py-4 md:px-6">
          {consentNeeded ? (
            <div className="flex items-start gap-3">
              <Checkbox
                id="survey-consent"
                checked={consent}
                onCheckedChange={(v) => setConsent(v === true)}
                aria-describedby="survey-notice"
                className="mt-0.5"
              />
              <Label htmlFor="survey-consent" className="text-sm leading-relaxed font-normal">
                {consentLabel}
              </Label>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Bạn đã đồng ý với nội dung này trước đó. Muốn rút lại, bạn xoá câu trả lời ở{" "}
              <Link
                href={`/app/quyen-du-lieu#khao-sat-${ROLE_INFO[role].slug}`}
                prefetch={false}
                className="font-medium text-primary hover:underline"
              >
                Quyền dữ liệu của tôi
              </Link>
              .
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Đã trả lời {answeredCount}/{questions.length} câu.
              {consentNeeded && !consent ? <span id="survey-save-hint"> Tích ô đồng ý ở trên để lưu.</span> : null}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {!completed ? (
                <Button type="button" variant="ghost" size="lg" onClick={skip} disabled={pending}>
                  Để sau
                </Button>
              ) : null}
              <Button
                type="submit"
                variant="brand"
                size="lg"
                disabled={pending || (consentNeeded && !consent)}
                aria-describedby={consentNeeded && !consent ? "survey-save-hint" : undefined}
              >
                <Icon icon={Tick02Icon} />{" "}
                {pending && !skipping ? "Đang lưu..." : completed ? "Lưu thay đổi" : "Lưu câu trả lời"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
