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
import { SURVEY_LIMITS, validateAnswers, type SurveyQuestionView } from "@/lib/survey";
import { cn, foldVi } from "@/lib/utils";
import { skipSurveyAction, submitSurveyAction } from "@/server/survey/actions";

type Answers = Record<string, string | string[]>;

/** Từ ngần này đáp án trở lên thì MULTI có ô tìm và danh sách cuộn. */
const SEARCH_FROM = 12;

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
  const cls = "text-base leading-snug font-semibold";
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
  describedBy,
  onChange,
}: {
  q: SurveyQuestionView;
  value: string;
  invalid: boolean;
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
      className="grid gap-2 sm:grid-cols-2"
    >
      {q.options.map((o) => (
        <label
          key={o.value}
          htmlFor={`q-${q.key}-${o.value}`}
          className={cn(
            "flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2.5 text-sm transition-colors hover:bg-muted/50",
            value === o.value && "border-primary/50 bg-primary/5",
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
  describedBy,
  onChange,
}: {
  q: SurveyQuestionView;
  value: string[];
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
      className="flex flex-col gap-2.5"
      role="group"
      aria-labelledby={`q-${q.key}-label`}
      aria-describedby={describedBy}
    >
      <p aria-live="polite" className="text-xs text-muted-foreground">
        Đã chọn {value.length}/{max}
        {atMax ? ". Bạn đã chọn đủ, bỏ một mục để chọn mục khác." : ""}
      </p>
      {value.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Đã chọn">
          {value.map((v) => (
            <li key={v}>
              <button
                type="button"
                onClick={() => toggle(v, false)}
                aria-label={`Bỏ chọn ${labelOf(v)}`}
                className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-4xl bg-primary/10 pr-2 pl-3 text-sm font-medium text-primary hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-md:h-10"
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
          "grid gap-2 sm:grid-cols-2",
          big && "max-h-64 overflow-y-auto rounded-2xl border p-2 sm:grid-cols-2",
        )}
      >
        {shown.map((o) => {
          const checked = value.includes(o.value);
          const disabled = !checked && atMax;
          return (
            <li key={o.value}>
              <label
                htmlFor={`q-${q.key}-${o.value}`}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-2xl border px-4 py-2.5 text-sm transition-colors",
                  disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-muted/50",
                  checked && "border-primary/50 bg-primary/5",
                  big && "border-transparent",
                  big && checked && "border-primary/30",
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
          <li role="status" className="px-2 py-3 text-sm text-muted-foreground">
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
    const r = await run(() => skipSurveyAction({ role, firstTime }), {
      refresh: false,
      success: "Bạn có thể trả lời sau.",
    });
    if (r.ok) {
      router.push(r.data.redirectTo);
      router.refresh();
    }
  }

  const answeredCount = questions.filter((q) => {
    const v = answers[q.key];
    return Array.isArray(v) ? v.length > 0 : Boolean(v?.trim());
  }).length;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-5">
      <section
        aria-labelledby="survey-notice"
        className="flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary/5 p-5"
      >
        <h2 id="survey-notice" className="flex items-center gap-2 text-base font-semibold">
          <Icon icon={InformationCircleIcon} size={20} className="text-primary" /> Câu trả lời của bạn dùng để làm gì
        </h2>
        <p className="text-sm leading-relaxed">{notice}</p>
        <p className="text-sm text-muted-foreground">
          Chi tiết xem ở{" "}
          <Link href="/bao-mat" target="_blank" className="font-medium text-primary hover:underline">
            Chính sách bảo mật
          </Link>
          .
        </p>
      </section>

      {!canAnswer ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Bạn đang xem thử với tư cách quản trị viên. Tài khoản chưa có vai trò này nên không lưu được câu trả lời.
        </p>
      ) : prefilled ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Một số câu được điền sẵn từ hồ sơ CV của bạn. Bạn sửa lại nếu chưa đúng.
        </p>
      ) : null}

      <fieldset disabled={!canAnswer} className="m-0 min-w-0 border-0 p-0">
        <legend className="sr-only">Các câu hỏi khảo sát</legend>
        <ol className="flex flex-col gap-4">
          {questions.map((q, i) => {
            const error = errors[q.key];
            const hintId = q.hint ? `q-${q.key}-hint` : undefined;
            const errorId = error ? `q-${q.key}-error` : undefined;
            const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
            const value = answers[q.key];
            return (
              <li key={q.key} className="rounded-2xl border bg-card p-5 md:p-6">
                {/* tabIndex=-1: nhận focus khi có lỗi để người đọc màn hình nghe được thông báo lỗi */}
                <div id={`q-${q.key}`} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-3 outline-none">
                  <div className="flex flex-col gap-1">
                    <QuestionLabel q={q} index={i} />
                    {q.hint ? (
                      <p id={hintId} className="text-sm text-muted-foreground">
                        {q.hint}
                      </p>
                    ) : null}
                  </div>
                  {q.kind === "SINGLE" ? (
                    <SingleChoice
                      q={q}
                      value={typeof value === "string" ? value : ""}
                      invalid={Boolean(error)}
                      describedBy={describedBy}
                      onChange={(v) => set(q.key, v)}
                    />
                  ) : q.kind === "MULTI" ? (
                    <MultiChoice
                      q={q}
                      value={Array.isArray(value) ? value : []}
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
      </fieldset>

      {canAnswer ? (
        <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6">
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
                <Icon icon={Tick02Icon} /> {pending ? "Đang lưu..." : completed ? "Lưu thay đổi" : "Lưu câu trả lời"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
