"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Tick02Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@/components/icon";
import { previewTemplateAction, saveTemplateAction, type TemplateDraft } from "@/server/cv/template-admin";
import { CvFrame } from "@/app/app/_components/cv-frame";

const VARIABLES = `Dữ liệu trong template (Handlebars, tự escape):
profile.fullName · profile.targetTitle · profile.avatar · showPhoto
headline · summary · contacts[] · links[] · labels.contact · labels.gpa
sections[] { key, title, items[] }  - chỉ gồm mục có dữ liệu, theo thứ tự AI đề xuất
mainSections[] / sideSections[]       - chia sẵn cho mẫu 2 cột
experience[] { title, company, period, location, bullets[] }
projects[] { name, role, link, bullets[] } · activities[] { name, role, bullets[] }
education[] { school, major, degree, period, gpa, honors }
skills[] { title, items[] } · languages[] { name, level } · certificates[] { name, issuer, year }
Helper: eq, or, and, join, initials
CSS biến: --accent, --accent-soft, --accent-mid, --font-heading, --font-body, --density
Class body: header-classic|band|minimal, density-compact|normal|airy`;

export function TemplateEditor({ id, initial }: { id: string | null; initial: TemplateDraft }) {
  const router = useRouter();
  const [d, setD] = React.useState<TemplateDraft>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [html, setHtml] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const set = <K extends keyof TemplateDraft>(k: K, v: TemplateDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  async function preview() {
    const r = await previewTemplateAction(d);
    if (r.ok) {
      setHtml(r.data.html);
      setErrors({});
    } else {
      setErrors(r.fieldErrors ?? {});
      toast.error(r.error);
    }
  }

  React.useEffect(() => {
    void preview();
    // chỉ xem trước lần đầu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    setPending(true);
    const r = await saveTemplateAction({ ...d, id });
    setPending(false);
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      return void toast.error(r.error);
    }
    toast.success("Đã lưu mẫu CV.");
    if (!id) router.replace(`/admin/mau-cv/${r.data.id}`);
    else router.refresh();
    void preview();
  }

  const err = (k: string) => errors[k];

  return (
    <>
      <PageHeader
        title={id ? `Sửa mẫu: ${initial.name}` : "Thêm mẫu CV"}
        description="Chỉnh HTML/CSS, giới hạn nội dung và bảng màu. Xem trước bằng hồ sơ mẫu giả."
        more={
          <Button variant="outline" size="lg" onClick={preview}>
            <Icon icon={ViewIcon} /> Xem trước
          </Button>
        }
        action={
          <Button variant="brand" size="lg" onClick={save} disabled={pending}>
            <Icon icon={Tick02Icon} /> {pending ? "Đang lưu..." : "Lưu mẫu"}
          </Button>
        }
      />
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Thông tin">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="t-name">Tên mẫu</Label>
                <Input
                  id="t-name"
                  value={d.name}
                  onChange={(e) => set("name", e.target.value)}
                  aria-invalid={Boolean(err("name")) || undefined}
                />
                {err("name") ? <p className="text-xs text-destructive">{err("name")}</p> : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="t-slug">Slug</Label>
                <Input
                  id="t-slug"
                  className="font-mono"
                  value={d.slug}
                  onChange={(e) => set("slug", e.target.value)}
                  aria-invalid={Boolean(err("slug")) || undefined}
                />
                {err("slug") ? (
                  <p className="text-xs text-destructive">{err("slug")}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">AI dùng slug để gợi ý mẫu.</p>
                )}
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="t-desc">Mô tả (gửi kèm cho AI khi gợi ý mẫu)</Label>
                <Input id="t-desc" value={d.description ?? ""} onChange={(e) => set("description", e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="t-order">Thứ tự</Label>
                <Input
                  id="t-order"
                  inputMode="numeric"
                  className="font-mono"
                  value={String(d.order ?? 0)}
                  onChange={(e) => set("order", Number(e.target.value.replace(/\D/g, "") || 0))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="t-accent">Màu đại diện</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Chọn màu"
                    value={d.previewAccent}
                    onChange={(e) => set("previewAccent", e.target.value)}
                    className="size-10 rounded-xl border"
                  />
                  <Input
                    id="t-accent"
                    className="font-mono"
                    value={d.previewAccent}
                    onChange={(e) => set("previewAccent", e.target.value)}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={d.isActive ?? true} onCheckedChange={(v) => set("isActive", v)} /> Hiển thị cho ứng
                viên
              </label>
            </div>
          </Panel>
          <Panel
            title="Manifest (mục hỗ trợ & giới hạn)"
            description="JSON: columns, sections[{key,maxItems,maxBullets}], summaryMaxChars, supportsPhoto, atsFriendly."
          >
            <Textarea
              className="min-h-56 font-mono text-[13px]"
              spellCheck={false}
              aria-label="Manifest JSON"
              value={d.manifest}
              onChange={(e) => set("manifest", e.target.value)}
              aria-invalid={Boolean(err("manifest")) || undefined}
            />
            {err("manifest") ? <p className="mt-2 text-xs text-destructive">{err("manifest")}</p> : null}
          </Panel>
          <Panel
            title="Design tokens"
            description="JSON: palette (màu tương phản ≥ 4.5:1), defaultAccent, fonts, defaultFont, densities, headerStyles."
          >
            <Textarea
              className="min-h-44 font-mono text-[13px]"
              spellCheck={false}
              aria-label="Design tokens JSON"
              value={d.designTokens}
              onChange={(e) => set("designTokens", e.target.value)}
            />
            {err("designTokens") ? <p className="mt-2 text-xs text-destructive">{err("designTokens")}</p> : null}
          </Panel>
          <Panel title="HTML (Handlebars)" description="Không dùng script, iframe, thuộc tính on*. Không dùng {{{ }}}.">
            <Textarea
              className="min-h-80 font-mono text-[12px]"
              spellCheck={false}
              aria-label="HTML template"
              value={d.html}
              onChange={(e) => set("html", e.target.value)}
            />
            {err("html") ? <p className="mt-2 text-xs text-destructive">{err("html")}</p> : null}
            <pre className="mt-3 overflow-x-auto rounded-xl bg-muted p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {VARIABLES}
            </pre>
          </Panel>
          <Panel title="CSS" description="Không tải tài nguyên ngoài. Dùng @page cho khổ A4.">
            <Textarea
              className="min-h-64 font-mono text-[12px]"
              spellCheck={false}
              aria-label="CSS"
              value={d.css ?? ""}
              onChange={(e) => set("css", e.target.value)}
            />
            {err("css") ? <p className="mt-2 text-xs text-destructive">{err("css")}</p> : null}
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-3 2xl:sticky 2xl:top-24 2xl:self-start">
          <Panel
            title="Xem trước"
            description="Hồ sơ mẫu giả - không phải dữ liệu thật."
            bodyClassName="bg-muted/50 p-3 rounded-b-2xl"
          >
            {html ? (
              <div className="overflow-hidden rounded-lg shadow-md">
                <CvFrame html={html} />
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">Bấm “Xem trước” để hiển thị.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
