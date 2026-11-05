"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Delete02Icon, FileEditIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Icon } from "@/components/icon";
import { Markdown } from "@/components/markdown";
import { PageHeader } from "@/components/page";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { createLegalDraft, deleteLegalDraft, previewLegal, publishLegal, saveLegalDraft } from "@/server/admin/legal";
import { TextAreaField, TextField, useAction } from "../_components/client";

export function NewDraftButton({ type }: { type: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={async () => {
        const r = await run(() => createLegalDraft({ type }), { success: "Đã tạo bản nháp.", refresh: false });
        if (r.ok) router.push(`/admin/chinh-sach/${r.data.id}`);
      }}
    >
      <Icon icon={FileEditIcon} /> Tạo bản nháp
    </Button>
  );
}

type Doc = {
  id: string;
  type: string;
  typeTitle: string;
  version: string;
  title: string;
  content: string;
  summary: string;
  material: boolean;
  effectiveAt: string;
};

export function LegalEditor({ doc }: { doc: Doc }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [form, setForm] = React.useState(doc);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [tab, setTab] = React.useState<"edit" | "preview">("edit");
  const [preview, setPreview] = React.useState<string | null>(null);
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(doc);

  const save = async () => {
    const r = await run(() =>
      saveLegalDraft({ ...form, summary: form.summary || null, effectiveAt: form.effectiveAt || null }),
    );
    if (!r.ok) setErrors(r.fieldErrors ?? {});
    else setErrors({});
    return r.ok;
  };

  React.useEffect(() => {
    if (tab !== "preview") return;
    setPreview(null);
    previewLegal({ content: form.content, version: form.version, effectiveAt: form.effectiveAt || null }).then((r) =>
      setPreview(r.ok ? r.data : form.content),
    );
  }, [tab, form.content, form.version, form.effectiveAt]);

  return (
    <>
      <PageHeader
        title={`${doc.typeTitle} · bản nháp ${form.version}`}
        description="Sửa nội dung markdown, xem trước rồi công bố."
        more={
          <MoreMenu
            items={[{ label: "Xoá bản nháp", icon: Delete02Icon, destructive: true, onSelect: () => setDelOpen(true) }]}
          />
        }
        action={
          <Button
            variant="brand"
            size="lg"
            disabled={pending}
            onClick={async () => {
              if (dirty && !(await save())) return;
              setPublishOpen(true);
            }}
          >
            Công bố phiên bản
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        <section className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-5">
          <div role="tablist" className="flex w-fit gap-1 rounded-4xl bg-muted p-1">
            {(["edit", "preview"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`rounded-4xl px-4 py-1.5 text-sm font-medium ${tab === t ? "bg-background shadow-sm" : "text-muted-foreground"}`}
              >
                {t === "edit" ? "Soạn thảo" : "Xem trước"}
              </button>
            ))}
          </div>
          {tab === "edit" ? (
            <>
              <Label htmlFor="legal-content" className="sr-only">
                Nội dung
              </Label>
              <Textarea
                id="legal-content"
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                className="min-h-[60svh] resize-y font-mono text-[13px] leading-6"
                aria-invalid={errors.content ? true : undefined}
              />
              {errors.content ? <p className="text-xs text-destructive">{errors.content}</p> : null}
              <p className="text-xs text-muted-foreground">
                Hỗ trợ markdown và bảng. Biến: {"{{doc.version}}"}, {"{{doc.effectiveAt}}"}, {"{{company.name}}"},{" "}
                {"{{company.dpoEmail}}"}, {"{{site.url}}"}, {"{{retention.backupDays}}"}...
              </p>
            </>
          ) : preview === null ? (
            <p className="text-sm text-muted-foreground">Đang dựng bản xem trước...</p>
          ) : (
            <div className="rounded-xl border p-5">
              <Markdown content={preview} />
            </div>
          )}
        </section>
        <aside className="flex flex-col gap-4 rounded-2xl border bg-card p-5 xl:sticky xl:top-24 xl:self-start">
          <TextField
            id="legal-title"
            label="Tiêu đề"
            value={form.title}
            error={errors.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              id="legal-version"
              label="Phiên bản"
              value={form.version}
              error={errors.version}
              className="font-mono"
              onChange={(e) => setForm({ ...form, version: e.target.value })}
            />
            <TextField
              id="legal-eff"
              label="Ngày hiệu lực"
              type="date"
              value={form.effectiveAt}
              onChange={(e) => setForm({ ...form, effectiveAt: e.target.value })}
            />
          </div>
          <label
            htmlFor="legal-material"
            className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm"
          >
            <Checkbox
              id="legal-material"
              checked={form.material}
              onCheckedChange={(v) => setForm({ ...form, material: v === true })}
              className="mt-0.5"
            />
            <span>
              <span className="font-semibold">Thay đổi trọng yếu</span>
              <br />
              <span className="text-muted-foreground">
                Người dùng phải đồng ý lại khi đăng nhập và nhận email thông báo.
              </span>
            </span>
          </label>
          <TextAreaField
            id="legal-summary"
            label="Tóm tắt thay đổi"
            hint="Hiển thị cho người dùng khi đồng ý lại."
            error={errors.summary}
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
          />
          <Button variant="outline" size="lg" disabled={pending || !dirty} onClick={save}>
            {dirty ? "Lưu bản nháp" : "Đã lưu"}
          </Button>
        </aside>
      </div>
      <ConfirmDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        destructive={false}
        title={`Công bố ${doc.typeTitle} phiên bản ${form.version}?`}
        description={
          form.material
            ? "Đây là thay đổi trọng yếu: mọi người dùng phải đồng ý lại ở lần đăng nhập tới và sẽ nhận email thông báo. Nên công bố trước ngày hiệu lực ít nhất 7 ngày."
            : "Phiên bản hiện hành sẽ chuyển sang lưu trữ. Người dùng không cần đồng ý lại."
        }
        confirmLabel="Công bố"
        onConfirm={async () => {
          const r = await run(() => publishLegal({ id: doc.id }), { refresh: false });
          if (r.ok) router.replace("/admin/chinh-sach");
          return r.ok;
        }}
      />
      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title="Xoá bản nháp này?"
        confirmLabel="Xoá bản nháp"
        onConfirm={async () => {
          const r = await run(() => deleteLegalDraft({ id: doc.id }), { refresh: false });
          if (r.ok) router.replace("/admin/chinh-sach");
          return r.ok;
        }}
      />
    </>
  );
}
