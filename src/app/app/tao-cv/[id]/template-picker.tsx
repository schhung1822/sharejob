"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight01Icon, SparklesIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/icon";
import { chooseTemplateAction } from "@/server/cv/actions";
import { cn } from "@/lib/utils";
import { CvFrame, recolorHtml } from "../../_components/cv-frame";

export type PickerTemplate = {
  id: string;
  name: string;
  description: string | null;
  html: string;
  palette: string[];
  suggested: boolean;
  category: "vietnam" | "international" | "industry";
  region: string;
  standardNote: string;
  atsFriendly: boolean;
  hasPhoto: boolean;
};

type Filter = "suggested" | "all" | "international" | "vietnam" | "industry";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "suggested", label: "Gợi ý" },
  { id: "all", label: "Tất cả" },
  { id: "international", label: "Quốc tế" },
  { id: "vietnam", label: "Việt Nam" },
  { id: "industry", label: "Theo ngành" },
];

export function TemplatePicker({
  cvId,
  templates,
  initialTemplateId,
  initialAccent,
  aiAccent,
  aiRationale,
  nextLabel,
}: {
  cvId: string;
  templates: PickerTemplate[];
  initialTemplateId: string | null;
  initialAccent: string;
  aiAccent: string | null;
  aiRationale: string;
  nextLabel: string;
}) {
  const router = useRouter();
  const [tplId, setTplId] = React.useState(initialTemplateId ?? templates[0]?.id ?? "");
  const [accent, setAccent] = React.useState(initialAccent);
  const [pending, setPending] = React.useState(false);
  const suggestedCountInit = templates.filter((t) => t.suggested).length;
  const [filter, setFilter] = React.useState<Filter>(suggestedCountInit > 0 ? "suggested" : "all");
  const tpl = templates.find((t) => t.id === tplId) ?? templates[0];
  const palette = React.useMemo(() => {
    const list = [...(tpl?.palette ?? [])].map((c) => c.toLowerCase());
    if (aiAccent && !list.includes(aiAccent.toLowerCase())) list.unshift(aiAccent.toLowerCase());
    return list;
  }, [tpl, aiAccent]);
  React.useEffect(() => {
    if (!palette.includes(accent.toLowerCase())) setAccent(palette[0]);
  }, [palette, accent]);

  const counts: Record<Filter, number> = {
    suggested: templates.filter((t) => t.suggested).length,
    all: templates.length,
    international: templates.filter((t) => t.category === "international").length,
    vietnam: templates.filter((t) => t.category === "vietnam").length,
    industry: templates.filter((t) => t.category === "industry").length,
  };
  const visible = templates.filter((t) =>
    filter === "all" ? true : filter === "suggested" ? t.suggested || t.id === tplId : t.category === filter,
  );

  return (
    <section className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Chọn mẫu CV</h2>
          <p className="text-sm text-muted-foreground">{templates.length} mẫu · gồm chuẩn quốc tế và theo ngành. Nhãn “Gợi ý” hợp với JD này.</p>
        </div>
        <div role="tablist" aria-label="Nhóm mẫu" className="flex flex-wrap gap-1 rounded-4xl bg-muted p-1">
          {FILTERS.filter((f) => counts[f.id] > 0).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "h-8 rounded-4xl px-3.5 text-sm font-medium text-muted-foreground transition-colors",
                filter === f.id && "bg-background text-foreground shadow-sm",
              )}
            >
              {f.label} <span className="font-mono text-xs tabular opacity-70">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 2xl:grid-cols-4" role="radiogroup" aria-label="Mẫu CV">
        {visible.map((t) => {
          const sel = t.id === tplId;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={sel}
              onClick={() => setTplId(t.id)}
              className={cn(
                "flex flex-col gap-2 rounded-2xl border-2 p-2.5 text-left transition-colors",
                sel ? "border-primary bg-primary/5 ring-4 ring-primary/10" : "border-border hover:border-primary/40",
              )}
            >
              <div className="overflow-hidden rounded-xl border bg-white">
                <CvFrame
                  html={recolorHtml(t.html, sel ? accent : palette.includes(accent) ? accent : t.palette[0])}
                  fit="page"
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="font-semibold">{t.name}</span>
                {sel ? (
                  <Icon icon={Tick02Icon} className="text-primary" />
                ) : t.suggested ? (
                  <Badge className="bg-primary/10 text-primary">Gợi ý</Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1 px-0.5">
                {t.category !== "vietnam" || t.region !== "VN" ? (
                  <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px]">
                    {t.region}
                  </Badge>
                ) : null}
                {t.atsFriendly ? (
                  <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                    ATS
                  </Badge>
                ) : null}
                {t.hasPhoto ? (
                  <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                    Có ảnh
                  </Badge>
                ) : null}
              </div>
              {t.description ? <span className="px-0.5 text-xs text-muted-foreground">{t.description}</span> : null}
            </button>
          );
        })}
      </div>

      {tpl?.standardNote ? (
        <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{tpl.name}:</span> {tpl.standardNote}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Màu chủ đạo của CV</h3>
          {aiAccent ? (
            <Badge className="bg-primary/10 text-primary">
              <Icon icon={SparklesIcon} size={12} /> AI gợi ý
            </Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Màu chủ đạo">
          {palette.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={accent === c}
              aria-label={`Màu ${c}${c === aiAccent?.toLowerCase() ? " (AI gợi ý)" : ""}`}
              onClick={() => setAccent(c)}
              className="size-9 rounded-full transition-shadow"
              style={{
                background: c,
                boxShadow: accent === c ? `0 0 0 3px var(--card), 0 0 0 5px ${c}` : "0 0 0 1px rgba(0,0,0,.08)",
              }}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {aiRationale ? `${aiRationale} · ` : ""}Chỉ hiện màu đủ tương phản để CV dễ đọc khi in và qua hệ thống ATS.
        </p>
      </div>

      <Button
        variant="brand"
        size="lg"
        className="h-11 self-end px-6"
        disabled={pending || !tpl}
        onClick={async () => {
          setPending(true);
          const r = await chooseTemplateAction({ cvId, templateId: tplId, accentColor: accent });
          if (r.ok) {
            router.push(`/app/tao-cv/${cvId}?buoc=3`);
            router.refresh();
          } else {
            toast.error(r.error);
            setPending(false);
          }
        }}
      >
        {pending ? "Đang lưu..." : nextLabel} <Icon icon={ArrowRight01Icon} />
      </Button>
    </section>
  );
}
