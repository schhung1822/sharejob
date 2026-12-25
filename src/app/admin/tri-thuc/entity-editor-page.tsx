"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft01Icon, FloppyDiskIcon, RepeatIcon } from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/page";
import { MoreMenu } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";
import { saveCriteriaAction, saveGuidelineAction, type KnowledgeSaveInput } from "@/server/knowledge/admin";
import { useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";
import { CriteriaEditor } from "./_components/criteria-editor";
import { GuidelineEditor } from "./_components/guideline-editor";
import { CompanyPublishGate } from "./_components/publish-gate";
import { UnsavedLinkGuard } from "@/components/unsaved-link-guard";
import { useUnsaved } from "./_components/use-unsaved";
import {
  toCriteriaData,
  toGuidelineData,
  type CriteriaFormValue,
  type FieldErrors,
  type GuidelineFormValue,
  type KnowledgeOptions,
} from "./_components/values";
import { SaveButtons, StatusBadge, UnpublishConfirm, VersionText, type KStatus } from "./knowledge-client";

type Meta = { id: string | null; status: KStatus | null; version: number | null; updatedLabel: string | null };

function useEntitySave<T>({
  meta,
  initial,
  basePath,
  action,
  toData,
  structureKey,
}: {
  meta: Meta;
  initial: T;
  basePath: string;
  action: (input: KnowledgeSaveInput) => Promise<ActionResult<{ id: string; warnings?: string[] }>>;
  toData: (v: T) => Record<string, unknown>;
  /** Khoá thay đổi khi sắp xếp/xoá dòng - lỗi theo chỉ số dòng bị xoá để khỏi chỉ sai chỗ. */
  structureKey: (v: T) => string;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [value, setValue] = React.useState<T>(initial);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [attested, setAttested] = React.useState(false);
  const { dirty, markSaved } = useUnsaved(value, initial);

  const structure = structureKey(value);
  const lastStructure = React.useRef(structure);
  React.useEffect(() => {
    if (lastStructure.current === structure) return;
    lastStructure.current = structure;
    setErrors((e) => (Object.keys(e).length ? {} : e));
  }, [structure]);

  const save = async (publish: boolean) => {
    const r = await run(
      () => action({ ...toData(value), id: meta.id ?? undefined, publish, attest: publish ? attested : undefined }),
      { refresh: false },
    );
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setErrors({});
    // Cảnh báo không chặn lưu (VD công ty có ngành chính khác ngành đã chọn).
    for (const w of r.data.warnings ?? []) toast.warning(w);
    markSaved(value);
    if (!meta.id) router.replace(`${basePath}/${r.data.id}`);
    else router.refresh();
  };
  return { value, setValue, errors, pending, save, dirty, attested, setAttested };
}

function EditorChrome({
  title,
  description,
  backHref,
  meta,
  dirty,
  pending,
  publishDisabled,
  onSave,
  children,
}: {
  title: string;
  description: string;
  backHref: string;
  meta: Meta;
  dirty: boolean;
  pending: boolean;
  publishDisabled?: boolean;
  onSave: (publish: boolean) => void;
  children: React.ReactNode;
}) {
  const [confirmUnpublish, setConfirmUnpublish] = React.useState(false);
  const published = meta.status === "PUBLISHED";
  const saveSecondary = () => (published ? setConfirmUnpublish(true) : onSave(false));
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        more={
          <>
            <Button asChild variant="ghost" size="lg">
              <Link prefetch={false} href={backHref}>
                <Icon icon={ArrowLeft01Icon} /> Về danh sách
              </Link>
            </Button>
            <MoreMenu
              items={[
                {
                  label: published ? "Lưu, gỡ xuất bản" : "Lưu bản nháp",
                  icon: published ? RepeatIcon : FloppyDiskIcon,
                  onSelect: saveSecondary,
                  disabled: pending,
                },
              ]}
            />
          </>
        }
        action={
          <SaveButtons
            pending={pending}
            status={meta.status}
            publishDisabled={publishDisabled}
            onSave={onSave}
            hideSecondary
          />
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {meta.status ? <StatusBadge status={meta.status} /> : <ToneBadge>Chưa lưu</ToneBadge>}
          {meta.version ? <VersionText version={meta.version} /> : null}
          {meta.updatedLabel ? <span>· cập nhật {meta.updatedLabel}</span> : null}
          {dirty ? <ToneBadge tone="warning">Có thay đổi chưa lưu</ToneBadge> : null}
        </div>
      </PageHeader>
      {children}
      <div
        data-bottom-bar=""
        className={cn(
          "glass sticky bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-10 flex flex-wrap items-center justify-end gap-2 rounded-4xl p-2 md:bottom-4",
          !dirty && "md:hidden",
        )}
      >
        {dirty ? (
          <ToneBadge tone="warning" className="mr-auto ml-2">
            Có thay đổi chưa lưu
          </ToneBadge>
        ) : null}
        <SaveButtons pending={pending} status={meta.status} publishDisabled={publishDisabled} onSave={onSave} />
      </div>
      <UnpublishConfirm open={confirmUnpublish} onOpenChange={setConfirmUnpublish} onConfirm={() => onSave(false)} />
      <UnsavedLinkGuard dirty={dirty} />
    </>
  );
}

export function CriteriaEditorPage({
  meta,
  initial,
  options,
  canPublishCompany,
}: {
  meta: Meta;
  initial: CriteriaFormValue;
  options: KnowledgeOptions;
  /** Quyền `knowledge.publishCompany` (tiêu chí có gắn công ty). */
  canPublishCompany: boolean;
}) {
  const s = useEntitySave({
    meta,
    initial,
    basePath: "/admin/tri-thuc/tieu-chi",
    action: saveCriteriaAction,
    toData: toCriteriaData,
    structureKey: (v) => v.items.map((i) => i.uid).join(","),
  });
  // Gắn công ty → xuất bản cần quyền + ô xác nhận nội dung về công ty.
  const companyScope = Boolean(s.value.companyId);
  return (
    <EditorChrome
      title={meta.id ? "Sửa bộ tiêu chí" : "Thêm bộ tiêu chí"}
      description="Mỗi tiêu chí có loại, số sao (mức quan trọng) và cách thể hiện trên CV."
      backHref="/admin/tri-thuc?tab=tieu-chi"
      meta={meta}
      dirty={s.dirty}
      pending={s.pending}
      publishDisabled={companyScope && (!canPublishCompany || !s.attested)}
      onSave={s.save}
    >
      <CriteriaEditor value={s.value} onChange={s.setValue} options={options} errors={s.errors} />
      {companyScope ? (
        <CompanyPublishGate
          id="criteria-attest"
          canPublish={canPublishCompany}
          attested={s.attested}
          onAttestedChange={s.setAttested}
          error={s.errors.attest}
        />
      ) : null}
    </EditorChrome>
  );
}

export function GuidelineEditorPage({
  meta,
  initial,
  options,
}: {
  meta: Meta;
  initial: GuidelineFormValue;
  options: KnowledgeOptions;
}) {
  const s = useEntitySave({
    meta,
    initial,
    basePath: "/admin/tri-thuc/bo-cuc",
    action: saveGuidelineAction,
    toData: toGuidelineData,
    structureKey: (v) =>
      [v.sections.map((x) => x.uid).join(","), v.tips.length, v.pitfalls.length, v.sampleLines.length].join("|"),
  });
  return (
    <EditorChrome
      title={meta.id ? "Sửa bố cục CV" : "Thêm bố cục CV"}
      description="Thứ tự mục, số trang, mẹo trình bày và câu mẫu có chỗ trống cho một ngành hoặc vị trí."
      backHref="/admin/tri-thuc?tab=bo-cuc"
      meta={meta}
      dirty={s.dirty}
      pending={s.pending}
      onSave={s.save}
    >
      <GuidelineEditor value={s.value} onChange={s.setValue} options={options} errors={s.errors} />
    </EditorChrome>
  );
}
