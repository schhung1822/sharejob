"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/page";
import { MoreMenu } from "@/components/dialogs";
import type { ActionResult } from "@/lib/action";
import { saveCriteriaAction, saveGuidelineAction, type KnowledgeSaveInput } from "@/server/knowledge/admin";
import { useAction } from "../_components/client";
import { ToneBadge } from "../_components/ui";
import { CriteriaEditor } from "./_components/criteria-editor";
import { GuidelineEditor } from "./_components/guideline-editor";
import { useUnsaved } from "./_components/use-unsaved";
import {
  toCriteriaData,
  toGuidelineData,
  type CriteriaFormValue,
  type FieldErrors,
  type GuidelineFormValue,
  type KnowledgeOptions,
} from "./_components/values";
import { SaveButtons, StatusBadge, type KStatus } from "./knowledge-client";

type Meta = { id: string | null; status: KStatus | null; version: number | null; updatedLabel: string | null };

function useEntitySave<T>({
  meta,
  initial,
  basePath,
  action,
  toData,
}: {
  meta: Meta;
  initial: T;
  basePath: string;
  action: (input: KnowledgeSaveInput) => Promise<ActionResult<{ id: string }>>;
  toData: (v: T) => Record<string, unknown>;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [value, setValue] = React.useState<T>(initial);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [status, setStatus] = React.useState<KStatus | null>(meta.status);
  const [id, setId] = React.useState<string | null>(meta.id);
  const { dirty, markSaved } = useUnsaved(value, initial);

  const save = async (publish: boolean) => {
    const r = await run(() => action({ ...toData(value), id: id ?? undefined, publish }), { refresh: false });
    if (!r.ok) {
      setErrors(r.fieldErrors ?? {});
      return;
    }
    setErrors({});
    markSaved(value);
    setStatus(publish ? "PUBLISHED" : "DRAFT");
    if (!id) {
      setId(r.data.id);
      router.replace(`${basePath}/${r.data.id}`);
    } else router.refresh();
  };
  return { value, setValue, errors, pending, save, dirty, status, id };
}

function Header({
  title,
  description,
  status,
  version,
  updatedLabel,
  dirty,
  pending,
  onSave,
}: {
  title: string;
  description: string;
  status: KStatus | null;
  version: number | null;
  updatedLabel: string | null;
  dirty: boolean;
  pending: boolean;
  onSave: (publish: boolean) => void;
}) {
  return (
    <PageHeader
      title={title}
      description={description}
      more={<MoreMenu items={[{ label: "Về danh sách", icon: ArrowLeft01Icon, href: "/admin/tri-thuc" }]} />}
      action={<SaveButtons pending={pending} status={status ?? undefined} onSave={onSave} />}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {status ? <StatusBadge status={status} /> : <ToneBadge>Chưa lưu</ToneBadge>}
        {version ? <span className="font-mono">phiên bản {version}</span> : null}
        {updatedLabel ? <span>· cập nhật {updatedLabel}</span> : null}
        {dirty ? <ToneBadge tone="warning">Có thay đổi chưa lưu</ToneBadge> : null}
      </div>
    </PageHeader>
  );
}

export function CriteriaEditorPage({
  meta,
  initial,
  options,
}: {
  meta: Meta;
  initial: CriteriaFormValue;
  options: KnowledgeOptions;
}) {
  const s = useEntitySave({
    meta,
    initial,
    basePath: "/admin/tri-thuc/tieu-chi",
    action: saveCriteriaAction,
    toData: toCriteriaData,
  });
  return (
    <>
      <Header
        title={s.id ? "Sửa bộ tiêu chí" : "Thêm bộ tiêu chí"}
        description="Mỗi tiêu chí có loại, số sao (mức quan trọng) và cách thể hiện trên CV."
        status={s.status}
        version={meta.version}
        updatedLabel={meta.updatedLabel}
        dirty={s.dirty}
        pending={s.pending}
        onSave={s.save}
      />
      <CriteriaEditor value={s.value} onChange={s.setValue} options={options} errors={s.errors} />
    </>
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
  });
  return (
    <>
      <Header
        title={s.id ? "Sửa bố cục CV" : "Thêm bố cục CV"}
        description="Thứ tự mục, số trang, mẹo trình bày và câu mẫu có chỗ trống cho một ngành hoặc vị trí."
        status={s.status}
        version={meta.version}
        updatedLabel={meta.updatedLabel}
        dirty={s.dirty}
        pending={s.pending}
        onSave={s.save}
      />
      <GuidelineEditor value={s.value} onChange={s.setValue} options={options} errors={s.errors} />
    </>
  );
}
