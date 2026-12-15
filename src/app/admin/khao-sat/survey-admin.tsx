"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  ClipboardIcon,
  Delete02Icon,
  Edit02Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { EmptyState, KpiCard, KpiGrid, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { ACCOUNT_ROLES, ROLE_INFO, type AccountRole } from "@/lib/account-role";
import { formatNumber } from "@/lib/format";
import { SURVEY_KIND_LABELS, SURVEY_LIMITS, SURVEY_SOURCE_LABELS, type SurveyQuestionView } from "@/lib/survey";
import { cn } from "@/lib/utils";
import { deleteSurveyQuestion, moveSurveyQuestion } from "@/server/admin/surveys";
import { ToneBadge } from "../_components/ui";
import { useAction } from "../_components/client";
import { QuestionEditor } from "./question-editor";

export type AdminQuestion = SurveyQuestionView & { enabled: boolean };
/** Số null = ít hơn ngưỡng tối thiểu nên máy chủ đã ẩn (Admin › Cài đặt › Khảo sát). */
type Tally = {
  answered: number | null;
  rows: Array<{ value: string; label: string; count: number | null; removed: boolean }>;
};

export type SurveyAdminResults = {
  completed: number | null;
  skipped: number | null;
  members: number;
  minGroupSize: number;
  /** Cả vai trò chưa đủ số người trả lời */
  hidden: boolean;
  truncated: boolean;
  tallies: Array<Tally & { key: string }>;
};

function Bars({
  tally,
  kind,
  noAnswers,
  minGroupSize,
  name,
}: {
  /** Tên ngắn của câu hỏi, để trình đọc màn hình phân biệt các danh sách kết quả */
  name: string;
  tally: Tally | undefined;
  kind: AdminQuestion["kind"];
  noAnswers: boolean;
  minGroupSize: number;
}) {
  if (kind === "URL")
    return <p className="text-sm text-muted-foreground">Đường dẫn lưu mã hoá, không đưa vào thống kê.</p>;
  if (noAnswers || (tally && tally.answered === 0))
    return <p className="text-sm text-muted-foreground">Chưa có câu trả lời.</p>;
  if (!tally || tally.answered === null)
    return <p className="text-sm text-muted-foreground">Số liệu được ẩn: chưa đủ {minGroupSize} người trả lời.</p>;
  const answered = tally.answered;
  const top = Math.max(...tally.rows.map((r) => r.count ?? 0), 1);
  return (
    <ul className="flex flex-col gap-2" aria-label={`Kết quả theo đáp án của ${name}`}>
      {tally.rows.map((r) => {
        const pct = r.count === null ? null : Math.round((r.count / answered) * 100);
        return (
          <li key={r.value} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
            <span className="min-w-0 break-words">
              {r.label}
              {r.removed ? <span className="text-muted-foreground"> (đáp án đã gỡ)</span> : null}
            </span>
            <span className="font-mono text-xs text-muted-foreground tabular">
              {r.count === null ? `ít hơn ${minGroupSize}` : `${formatNumber(r.count)} · ${pct}%`}
            </span>
            <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className="block h-full rounded-full bg-primary/70"
                style={{ width: `${r.count === null ? 0 : Math.max(2, Math.round((r.count / top) * 100))}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Admin › Khảo sát: câu hỏi và kết quả tổng hợp theo vai trò. Không có AI, không hiển thị câu trả lời của từng người. */
export function SurveyAdminView({
  role,
  questions,
  results,
  canManage,
}: {
  role: AccountRole;
  questions: AdminQuestion[];
  results: SurveyAdminResults;
  canManage: boolean;
}) {
  const { pending, run } = useAction();
  const [editing, setEditing] = React.useState<AdminQuestion | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<AdminQuestion | null>(null);
  const tallyOf = (key: string) => results.tallies.find((t) => t.key === key);
  const rate =
    results.completed !== null && results.members
      ? Math.min(100, Math.round((results.completed / results.members) * 100))
      : null;
  const small = `ít hơn ${results.minGroupSize}`;
  const atLimit = questions.length >= SURVEY_LIMITS.questionsPerRole;

  return (
    <>
      <PageHeader
        title="Khảo sát"
        description="Câu hỏi hiện cho người dùng sau khi chọn vai trò, kèm kết quả tổng hợp."
        action={
          canManage ? (
            <Button
              variant="brand"
              size="lg"
              onClick={() => setEditing("new")}
              disabled={atLimit}
              title={atLimit ? `Mỗi vai trò tối đa ${SURVEY_LIMITS.questionsPerRole} câu hỏi` : undefined}
            >
              <Icon icon={PlusSignIcon} /> Thêm câu hỏi
            </Button>
          ) : null
        }
      />
      {atLimit && canManage ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Vai trò này đã đủ {SURVEY_LIMITS.questionsPerRole} câu hỏi. Bạn xoá hoặc tắt bớt một câu để thêm câu mới.
        </p>
      ) : null}

      <nav aria-label="Vai trò" className="flex flex-wrap gap-2">
        {ACCOUNT_ROLES.map((r) => (
          <Link
            key={r}
            href={`/admin/khao-sat?vai-tro=${ROLE_INFO[r].slug}`}
            aria-current={r === role ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center rounded-4xl border px-4 text-sm font-medium transition-colors max-md:h-10",
              r === role ? "border-primary/40 bg-primary/10 text-primary" : "hover:bg-muted",
            )}
          >
            {ROLE_INFO[r].label}
          </Link>
        ))}
      </nav>

      <KpiGrid>
        <KpiCard label="Đã trả lời" value={results.completed === null ? small : formatNumber(results.completed)} />
        <KpiCard label="Để sau" value={results.skipped === null ? small : formatNumber(results.skipped)} />
        <KpiCard label={`Tài khoản ${ROLE_INFO[role].label.toLowerCase()}`} value={formatNumber(results.members)} />
        <KpiCard
          label="Tỉ lệ trả lời"
          value={rate === null ? "-" : `${rate}%`}
          hint={results.members ? undefined : "Chưa có tài khoản"}
        />
      </KpiGrid>

      {results.hidden && results.completed !== 0 ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Số liệu từng câu được ẩn cho tới khi có ít nhất {results.minGroupSize} người trả lời, để không suy ra được câu
          trả lời của từng người. Đổi ngưỡng ở Cài đặt › Khảo sát.
        </p>
      ) : null}

      {results.truncated ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Có nhiều câu trả lời hơn mức hệ thống đọc một lần, kết quả bên dưới tính trên phần mới nhất.
        </p>
      ) : null}

      <Panel
        title={`Câu hỏi của ${ROLE_INFO[role].label.toLowerCase()}`}
        description={`${questions.length}/${SURVEY_LIMITS.questionsPerRole} câu. Câu bị tắt không hiện cho người dùng. Câu trả lời kiểu chọn đáp án vẫn giữ để thống kê, còn đường dẫn thì bị xoá. Xoá câu hỏi sẽ xoá luôn câu trả lời của câu đó.`}
      >
        {questions.length ? (
          <ol className="flex flex-col gap-3">
            {questions.map((q, i) => (
              <li key={q.id} className={cn("flex flex-col gap-3 rounded-2xl border p-4", !q.enabled && "bg-muted/30")}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5">
                    <h3 className="text-[15px] leading-snug font-semibold break-words">
                      <span className="mr-1.5 text-muted-foreground tabular">{i + 1}.</span>
                      {q.label}
                    </h3>
                    {q.hint ? <p className="text-sm text-muted-foreground">{q.hint}</p> : null}
                    <div className="flex flex-wrap gap-1.5">
                      <ToneBadge>{SURVEY_KIND_LABELS[q.kind]}</ToneBadge>
                      {q.required ? <ToneBadge tone="brand">Bắt buộc</ToneBadge> : null}
                      {q.kind === "MULTI" && q.maxSelect ? <ToneBadge>Tối đa {q.maxSelect}</ToneBadge> : null}
                      {q.source !== "CUSTOM" ? (
                        <ToneBadge tone="info">{SURVEY_SOURCE_LABELS[q.source]}</ToneBadge>
                      ) : null}
                      {!q.enabled ? <ToneBadge tone="warning">Đang tắt</ToneBadge> : null}
                    </div>
                  </div>
                  {canManage ? (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Đưa câu ${i + 1} lên trên`}
                        disabled={pending || i === 0}
                        onClick={() =>
                          run(() => moveSurveyQuestion({ id: q.id, direction: "up" }), { success: "Đã đổi thứ tự." })
                        }
                      >
                        <Icon icon={ArrowUp01Icon} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Đưa câu ${i + 1} xuống dưới`}
                        disabled={pending || i === questions.length - 1}
                        onClick={() =>
                          run(() => moveSurveyQuestion({ id: q.id, direction: "down" }), { success: "Đã đổi thứ tự." })
                        }
                      >
                        <Icon icon={ArrowDown01Icon} />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setEditing(q)}>
                        <Icon icon={Edit02Icon} /> Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Xoá câu ${i + 1}`}
                        disabled={pending}
                        onClick={() => setDeleting(q)}
                      >
                        <Icon icon={Delete02Icon} />
                      </Button>
                    </div>
                  ) : null}
                </div>
                <Bars
                  name={`câu ${i + 1}`}
                  tally={tallyOf(q.key)}
                  kind={q.kind}
                  noAnswers={results.completed === 0}
                  minGroupSize={results.minGroupSize}
                />
                {q.kind !== "URL" && tallyOf(q.key)?.answered ? (
                  <p className="text-xs text-muted-foreground">
                    {formatNumber(tallyOf(q.key)!.answered!)} người trả lời câu này.
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState
            icon={ClipboardIcon}
            title="Chưa có câu hỏi nào"
            description={`Vai trò ${ROLE_INFO[role].label.toLowerCase()} chưa có khảo sát, người dùng sẽ không thấy bước này.`}
            action={
              canManage ? (
                <Button variant="outline" size="lg" onClick={() => setEditing("new")}>
                  Thêm câu hỏi đầu tiên
                </Button>
              ) : undefined
            }
          />
        )}
      </Panel>

      <QuestionEditor role={role} question={editing} onClose={() => setEditing(null)} />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title="Xoá câu hỏi này?"
        description="Câu hỏi và toàn bộ câu trả lời của câu này bị xoá, không khôi phục được. Muốn giữ số liệu thì tắt câu hỏi thay vì xoá."
        confirmLabel="Xoá câu hỏi"
        destructive
        onConfirm={async () => {
          if (!deleting) return false;
          const r = await run(() => deleteSurveyQuestion({ id: deleting.id }));
          if (r.ok) setDeleting(null);
          return r.ok;
        }}
      />
    </>
  );
}
