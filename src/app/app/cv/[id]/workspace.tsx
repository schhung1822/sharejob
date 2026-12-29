"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Alert02Icon,
  Download01Icon,
  Edit02Icon,
  PaintBoardIcon,
  RefreshIcon,
  SparklesIcon,
  Comment01Icon,
  Delete02Icon,
  TextIcon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/page";
import { ConfirmDialog, MoreMenu, ResponsiveDialog, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Icon } from "@/components/icon";
import {
  deleteCvAction,
  previewHtmlAction,
  reportContentAction,
  resetCvContentAction,
  updateCvSettingsAction,
} from "@/server/cv/actions";
import type { CvContent, CvDesignState, MatchReport } from "@/server/cv/types";
import type { ApplyOffer } from "@/server/jobapply/offer";
import { cn } from "@/lib/utils";
import { CvFrame } from "../../_components/cv-frame";
import { MatchReportCard } from "../../_components/match-report";
import { ContentEditor } from "./content-editor";

const FONT_LABELS: Record<string, string> = {
  inter: "Inter",
  "be-vietnam-pro": "Be Vietnam Pro",
  roboto: "Roboto",
  merriweather: "Merriweather (tiêu đề serif)",
  playfair: "Playfair Display (tiêu đề serif thanh lịch)",
  jakarta: "Plus Jakarta Sans",
};
const DENSITY_LABELS: Record<string, string> = { compact: "Gọn", normal: "Vừa", airy: "Thoáng" };
const HEADER_LABELS: Record<string, string> = { classic: "Cổ điển", band: "Dải màu", minimal: "Tối giản" };

type Options = {
  palette: string[];
  aiAccent: string | null;
  fonts: string[];
  densities: string[];
  headerStyles: string[];
  supportsPhoto: boolean;
};

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  labels,
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (v: T) => void;
  labels: Record<string, string>;
}) {
  if (options.length < 2) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-4xl bg-muted p-1">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(o)}
            className={cn(
              "h-8 flex-1 rounded-4xl px-3 text-[13px] font-medium whitespace-nowrap",
              value === o ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {labels[o] ?? o}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CvWorkspace({
  cvId,
  title,
  initialHtml,
  content,
  hasOverrides,
  summaryIndex: initialSummary,
  design: initialDesign,
  options,
  templateName,
  report,
  offer,
}: {
  cvId: string;
  title: string;
  initialHtml: string;
  content: CvContent;
  hasOverrides: boolean;
  summaryIndex: number;
  design: CvDesignState;
  options: Options;
  templateName: string;
  report: MatchReport | null;
  /** CV tạo theo một tin còn nhận hồ sơ (hoặc đã nộp); null = không liên kết hoặc tin đã đóng */
  offer: ApplyOffer | null;
}) {
  const router = useRouter();
  const [html, setHtml] = React.useState(initialHtml);
  const [vars, setVars] = React.useState(false);
  const [summaryIndex, setSummaryIndex] = React.useState(initialSummary);
  const [design, setDesign] = React.useState(initialDesign);
  const [loading, setLoading] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState("");
  const [newTitle, setNewTitle] = React.useState(title);
  const reqId = React.useRef(0);

  React.useEffect(() => setHtml(initialHtml), [initialHtml]);

  const refresh = React.useCallback(
    async (next: { variables?: boolean; summaryIndex?: number; design?: CvDesignState }) => {
      const id = ++reqId.current;
      setLoading(true);
      const r = await previewHtmlAction({
        cvId,
        variables: next.variables ?? vars,
        summaryIndex: next.summaryIndex ?? summaryIndex,
        design: next.design ?? design,
      });
      if (id !== reqId.current) return;
      setLoading(false);
      if (r.ok) setHtml(r.data.html);
      else toast.error(r.error);
    },
    [cvId, vars, summaryIndex, design],
  );

  async function saveSettings(patch: { summaryIndex?: number; design?: Partial<CvDesignState> }) {
    const r = await updateCvSettingsAction({ cvId, ...patch });
    if (!r.ok) toast.error(r.error);
  }

  function changeDesign(patch: Partial<CvDesignState>) {
    const next = { ...design, ...patch };
    setDesign(next);
    void refresh({ design: next });
    void saveSettings({ design: patch });
  }

  const summaries = content.summaries;

  return (
    <>
      <PageHeader
        title={title}
        description="Bạn kiểm tra kỹ nội dung trước khi tải về và nộp."
        more={
          <MoreMenu
            items={[
              { label: "Đổi tên CV", icon: TextIcon, onSelect: () => setRenameOpen(true) },
              { label: "Đổi mẫu", icon: PaintBoardIcon, onSelect: () => router.push(`/app/tao-cv/${cvId}?buoc=2`) },
              {
                label: "Tạo lại từ hồ sơ mới nhất",
                icon: RefreshIcon,
                onSelect: () => router.push(`/app/tao-cv/${cvId}?buoc=3`),
              },
              { label: "Báo lỗi nội dung", icon: Comment01Icon, onSelect: () => setReportOpen(true) },
              "separator",
              { label: "Xoá CV", icon: Delete02Icon, destructive: true, onSelect: () => setDeleteOpen(true) },
            ]}
          />
        }
        action={
          <>
            <Button asChild variant={offer?.state === "open" ? "outline" : "brand"} size="lg">
              <a href={`/api/cv/${cvId}/pdf`} download>
                <Icon icon={Download01Icon} /> Tải PDF
              </a>
            </Button>
            {offer?.state === "open" ? (
              <Button asChild variant="brand" size="lg">
                <Link href={`/app/ung-tuyen/${offer.slug}?cv=${cvId}`}>
                  <Icon icon={SentIcon} /> Ứng tuyển việc này
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {offer ? (
        <p role="note" className="rounded-2xl border bg-card px-4 py-3 text-sm">
          CV này tạo theo tin{" "}
          <Link
            href={`/viec-lam/${offer.slug}`}
            prefetch={false}
            className="font-semibold text-primary hover:underline"
          >
            {offer.title}
          </Link>{" "}
          · {offer.company}.
          {offer.state === "applied" ? (
            <>
              {" "}
              Bạn đã nộp hồ sơ cho tin này.{" "}
              <Link href="/app/ung-tuyen" className="font-semibold text-primary hover:underline">
                Xem hồ sơ đã nộp
              </Link>
            </>
          ) : (
            " Đọc kỹ lại CV rồi hãy nộp."
          )}
        </p>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-muted/50 p-3 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2">
              <Switch
                id="vars"
                checked={vars}
                onCheckedChange={(v) => {
                  setVars(v);
                  void refresh({ variables: v });
                }}
              />
              <Label htmlFor="vars" className="flex flex-col items-start gap-0">
                Hiện biến dữ liệu
                <span className="text-xs font-normal text-muted-foreground">Xem phần nào lấy từ hồ sơ của bạn</span>
              </Label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {loading ? <span className="text-xs text-muted-foreground">Đang cập nhật...</span> : null}
              <Badge className="bg-primary/10 text-primary">
                <Icon icon={SparklesIcon} size={12} /> Được hỗ trợ bởi AI
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-card xl:hidden"
                onClick={() => setEditOpen(true)}
              >
                <Icon icon={Edit02Icon} /> Sửa nội dung
              </Button>
            </div>
          </div>
          <div
            className={cn(
              "mx-auto w-full max-w-[52rem] overflow-hidden rounded-lg shadow-[0_2px_6px_rgba(0,0,0,.06),0_18px_40px_rgba(40,20,15,.12)] transition-opacity",
              loading && "opacity-70",
            )}
          >
            <CvFrame html={html} />
          </div>
        </section>

        <aside className="flex flex-col gap-5">
          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Câu tóm tắt</h2>
              <Badge className="bg-primary/10 text-primary">
                <Icon icon={SparklesIcon} size={12} /> AI
              </Badge>
            </div>
            {summaries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Hồ sơ chưa đủ dữ liệu để tạo câu tóm tắt. Bạn có thể tự viết trong “Sửa nội dung”.
              </p>
            ) : (
              <div role="radiogroup" aria-label="Phương án tóm tắt" className="flex flex-col gap-2">
                {summaries.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={summaryIndex === i}
                    onClick={() => {
                      setSummaryIndex(i);
                      void refresh({ summaryIndex: i });
                      void saveSettings({ summaryIndex: i });
                    }}
                    className={cn(
                      "flex flex-col gap-1 rounded-2xl border p-3 text-left text-[13px] leading-relaxed",
                      summaryIndex === i ? "border-primary bg-primary/5 ring-2 ring-primary/15" : "hover:bg-muted",
                    )}
                  >
                    <span className="text-xs font-semibold text-muted-foreground">Phương án {i + 1}</span>
                    <span className={cn(vars && "font-mono text-[12px]")}>
                      {vars ? (content.summaryTpls[i] ?? s) : s}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              AI chỉ viết câu khung. Số năm, lĩnh vực và kỹ năng được điền từ hồ sơ của bạn.
            </p>
          </section>

          <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Thiết kế</h2>
              <span className="text-xs text-muted-foreground">Mẫu {templateName}</span>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Màu chủ đạo</span>
              <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Màu chủ đạo">
                {options.palette.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={design.accentColor === c}
                    aria-label={`Màu ${c}${c === options.aiAccent ? " (AI gợi ý)" : ""}`}
                    onClick={() => changeDesign({ accentColor: c })}
                    className="size-8 rounded-full"
                    style={{
                      background: c,
                      boxShadow:
                        design.accentColor === c
                          ? `0 0 0 3px var(--card), 0 0 0 5px ${c}`
                          : "0 0 0 1px rgba(0,0,0,.08)",
                    }}
                  />
                ))}
              </div>
            </div>
            {options.fonts.length > 1 ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="font">Phông chữ</Label>
                <select
                  id="font"
                  className="h-10 rounded-xl border border-input bg-input/30 px-3 text-sm"
                  value={design.fontPairing}
                  onChange={(e) => changeDesign({ fontPairing: e.target.value as CvDesignState["fontPairing"] })}
                >
                  {options.fonts.map((f) => (
                    <option key={f} value={f}>
                      {FONT_LABELS[f] ?? f}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <Segmented
              label="Mật độ"
              value={design.density}
              options={options.densities as CvDesignState["density"][]}
              labels={DENSITY_LABELS}
              onChange={(d) => changeDesign({ density: d })}
            />
            <Segmented
              label="Đầu trang"
              value={design.headerStyle}
              options={options.headerStyles as CvDesignState["headerStyle"][]}
              labels={HEADER_LABELS}
              onChange={(h) => changeDesign({ headerStyle: h })}
            />
            {options.supportsPhoto ? (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="photo">Hiện ảnh đại diện</Label>
                <Switch id="photo" checked={design.showPhoto} onCheckedChange={(v) => changeDesign({ showPhoto: v })} />
              </div>
            ) : null}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">Nội dung</h2>
            <p className="text-sm text-muted-foreground">
              Sửa trực tiếp câu chữ trên CV. Chỉnh sửa chỉ lưu vào CV này và không gửi tới AI.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Icon icon={Edit02Icon} /> Sửa nội dung
              </Button>
              {hasOverrides ? (
                <Button variant="ghost" onClick={() => setResetOpen(true)}>
                  <Icon icon={RefreshIcon} /> Khôi phục bản gốc
                </Button>
              ) : null}
            </div>
          </section>

          {report ? <MatchReportCard report={report} compact /> : null}

          <section className="flex gap-3 rounded-2xl bg-warning/12 p-4 text-[13px] leading-relaxed text-warning-foreground">
            <Icon icon={Alert02Icon} className="mt-0.5" />
            <span>
              Bạn là người quyết định cuối cùng. Kiểm tra lại toàn bộ CV trước khi nộp.{" "}
              <button
                type="button"
                className="font-semibold underline underline-offset-4"
                onClick={() => setReportOpen(true)}
              >
                Báo lỗi nội dung
              </button>
            </span>
          </section>
        </aside>
      </div>

      <ContentEditor
        open={editOpen}
        onOpenChange={setEditOpen}
        cvId={cvId}
        content={content}
        summaryIndex={summaryIndex}
        onSaved={() => {
          router.refresh();
          void refresh({});
        }}
      />

      <ResponsiveDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        title="Báo lỗi nội dung"
        description="Cho chúng tôi biết phần nào AI gợi ý chưa đúng hoặc chưa phù hợp."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setReportOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={feedback.trim().length < 5}
              onClick={async () => {
                const r = await reportContentAction({ cvId, message: feedback });
                if (toastResult(r)) {
                  setFeedback("");
                  setReportOpen(false);
                }
              }}
            >
              Gửi phản hồi
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 pb-2">
          <Label htmlFor="fb">Mô tả vấn đề</Label>
          <Textarea
            id="fb"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            maxLength={1000}
            className="min-h-28"
            placeholder="Ví dụ: câu tóm tắt chưa đúng lĩnh vực của tôi..."
          />
          <p className="text-xs text-muted-foreground">Không cần ghi thông tin cá nhân vào phản hồi.</p>
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title="Đổi tên CV"
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setRenameOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={!newTitle.trim()}
              onClick={async () => {
                const r = await updateCvSettingsAction({ cvId, title: newTitle });
                if (toastResult(r)) {
                  setRenameOpen(false);
                  router.refresh();
                }
              }}
            >
              Lưu tên
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 pb-2">
          <Label htmlFor="cv-title">Tên CV</Label>
          <Input id="cv-title" value={newTitle} maxLength={140} onChange={(e) => setNewTitle(e.target.value)} />
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Khôi phục nội dung gốc?"
        description="Các chỉnh sửa tay của bạn trên CV này sẽ bị bỏ."
        confirmLabel="Khôi phục"
        destructive={false}
        onConfirm={async () => {
          const r = await resetCvContentAction(cvId);
          if (!toastResult(r)) return false;
          router.refresh();
          void refresh({});
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Xoá CV này?"
        description="CV và JD đi kèm sẽ bị xoá vĩnh viễn. Hồ sơ của bạn không bị ảnh hưởng."
        confirmLabel="Xoá CV"
        onConfirm={async () => {
          const r = await deleteCvAction(cvId);
          if (!toastResult(r)) return false;
          router.push("/app/cv");
          router.refresh();
        }}
      />
      <p className="px-1 text-xs text-muted-foreground">
        Gặp vấn đề? Xem{" "}
        <Link href="/chinh-sach-ai" className="text-primary">
          Thông báo sử dụng AI
        </Link>
        .
      </p>
    </>
  );
}
