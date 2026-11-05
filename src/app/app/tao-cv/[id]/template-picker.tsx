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
};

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
  const [showAll, setShowAll] = React.useState(false);
  const tpl = templates.find((t) => t.id === tplId) ?? templates[0];
  const palette = React.useMemo(() => {
    const list = [...(tpl?.palette ?? [])].map((c) => c.toLowerCase());
    if (aiAccent && !list.includes(aiAccent.toLowerCase())) list.unshift(aiAccent.toLowerCase());
    return list;
  }, [tpl, aiAccent]);
  React.useEffect(() => {
    if (!palette.includes(accent.toLowerCase())) setAccent(palette[0]);
  }, [palette, accent]);

  const suggestedCount = templates.filter((t) => t.suggested).length;
  const visible = showAll || suggestedCount === 0 ? templates : templates.filter((t) => t.suggested || t.id === tplId);

  return (
    <section className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Chọn mẫu CV</h2>
          <p className="text-sm text-muted-foreground">Mẫu có nhãn “Gợi ý” hợp với JD này.</p>
        </div>
        {suggestedCount > 0 && suggestedCount < templates.length ? (
          <div role="tablist" className="flex rounded-4xl bg-muted p-1">
            <button
              role="tab"
              aria-selected={!showAll}
              onClick={() => setShowAll(false)}
              className={cn("h-8 rounded-4xl px-4 text-sm font-medium", !showAll && "bg-background shadow-sm")}
            >
              Gợi ý
            </button>
            <button
              role="tab"
              aria-selected={showAll}
              onClick={() => setShowAll(true)}
              className={cn("h-8 rounded-4xl px-4 text-sm font-medium", showAll && "bg-background shadow-sm")}
            >
              Tất cả · {templates.length}
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-4" role="radiogroup" aria-label="Mẫu CV">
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
              {t.description ? <span className="px-0.5 text-xs text-muted-foreground">{t.description}</span> : null}
            </button>
          );
        })}
      </div>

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
