"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  Edit02Icon,
  Layers01Icon,
  Mortarboard01Icon,
  Search01Icon,
  Upload01Icon,
  CheckmarkCircle02Icon,
  Location01Icon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { ConfirmDialog, ResponsiveDialog } from "@/components/dialogs";
import { formatDate, formatNumber } from "@/lib/format";
import { cn, foldVi } from "@/lib/utils";
import {
  deleteField,
  deleteProvince,
  deleteSchool,
  deleteSkill,
  importSchools,
  moveField,
  moveProvince,
  reviewPending,
  setProvinceActive,
  upsertField,
  upsertProvince,
  upsertSchool,
  upsertSkill,
} from "@/server/admin/catalog";
import { Combobox } from "../_components/combobox";
import { Field, TextAreaField, TextField, useAction } from "../_components/client";
import { Pagination, ToneBadge } from "../_components/ui";
import { TagsInput } from "../tri-thuc/_components/inputs";

/* ---------------- Lĩnh vực ---------------- */

type FieldRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  keywords: string[];
  candidates: number;
  skills: number;
};

/** Số người đã chọn mục này; bấm được khi vai trò được xem trang Người dùng. */
function UserCount({ href, canUsers, children }: { href: string; canUsers: boolean; children: React.ReactNode }) {
  if (!canUsers) return <span className="text-muted-foreground">{children}</span>;
  return (
    <Link prefetch={false} href={href} className="text-muted-foreground hover:text-primary">
      {children}
    </Link>
  );
}

export function FieldsTab({ fields, canUsers }: { fields: FieldRow[]; canUsers: boolean }) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<{
    id?: string;
    name: string;
    slug: string;
    description: string;
    keywords: string;
  } | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [del, setDel] = React.useState<FieldRow | null>(null);

  const openNew = () => setEdit({ name: "", slug: "", description: "", keywords: "" });
  return (
    <section className="flex flex-col rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="font-semibold">Lĩnh vực làm việc</h2>
          <p className="text-sm text-muted-foreground">
            Ứng viên chọn một hoặc nhiều lĩnh vực. Từ khoá giúp AI và bộ so khớp nhận diện lĩnh vực trong JD. Trang việc
            làm dùng 16 ngành cố định riêng nên sửa ở đây không đổi bộ lọc hay thẻ việc.
          </p>
        </div>
        <Button variant="brand" size="lg" onClick={openNew}>
          <Icon icon={Add01Icon} /> Thêm lĩnh vực
        </Button>
      </div>
      {fields.length ? (
        <ul className="mt-4 divide-y border-t">
          {fields.map((f, i) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="flex flex-col">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Đưa ${f.name} lên`}
                  disabled={i === 0 || pending}
                  onClick={() => run(() => moveField({ id: f.id, direction: "up" }), { success: "Đã đổi thứ tự." })}
                >
                  <Icon icon={ArrowUp01Icon} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Đưa ${f.name} xuống`}
                  disabled={i === fields.length - 1 || pending}
                  onClick={() => run(() => moveField({ id: f.id, direction: "down" }), { success: "Đã đổi thứ tự." })}
                >
                  <Icon icon={ArrowDown01Icon} />
                </Button>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{f.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{f.slug}</span>
                </span>
                {f.description ? <span className="text-sm text-muted-foreground">{f.description}</span> : null}
                {f.keywords.length ? (
                  <span className="flex flex-wrap gap-1">
                    {f.keywords.slice(0, 8).map((k) => (
                      <ToneBadge key={k}>{k}</ToneBadge>
                    ))}
                    {f.keywords.length > 8 ? <ToneBadge>+{f.keywords.length - 8}</ToneBadge> : null}
                  </span>
                ) : null}
              </div>
              <span className="text-sm">
                <UserCount href={`/admin/nguoi-dung?field=${f.id}`} canUsers={canUsers}>
                  {formatNumber(f.candidates)} ứng viên
                </UserCount>
              </span>
              <span className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Sửa ${f.name}`}
                  onClick={() =>
                    setEdit({
                      id: f.id,
                      name: f.name,
                      slug: f.slug,
                      description: f.description ?? "",
                      keywords: f.keywords.join(", "),
                    })
                  }
                >
                  <Icon icon={Edit02Icon} />
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Xoá ${f.name}`} onClick={() => setDel(f)}>
                  <Icon icon={Delete02Icon} />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Layers01Icon}
          title="Chưa có lĩnh vực"
          description="Thêm lĩnh vực như Marketing, Digital Marketing, Automation, AI Agent, IT..."
          action={
            <Button variant="brand" size="lg" onClick={openNew}>
              Thêm lĩnh vực
            </Button>
          }
        />
      )}

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
          }
        }}
        title={edit?.id ? "Sửa lĩnh vực" : "Thêm lĩnh vực"}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEdit(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !edit?.name.trim()}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() =>
                  upsertField({
                    id: edit.id,
                    name: edit.name,
                    slug: edit.slug || undefined,
                    description: edit.description,
                    keywords: edit.keywords,
                  }),
                );
                if (r.ok) setEdit(null);
                else setErrors(r.fieldErrors ?? {});
              }}
            >
              Lưu lĩnh vực
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <TextField
              id="fld-name"
              label="Tên lĩnh vực"
              value={edit.name}
              error={errors.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              maxLength={80}
            />
            <TextField
              id="fld-slug"
              label="Mã (slug)"
              value={edit.slug}
              hint="Để trống để tự tạo từ tên. Dùng trong phân tích JD."
              onChange={(e) => setEdit({ ...edit, slug: e.target.value })}
              maxLength={60}
            />
            <TextField
              id="fld-desc"
              label="Mô tả ngắn"
              value={edit.description}
              onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              maxLength={300}
            />
            <TextAreaField
              id="fld-kw"
              label="Từ khoá"
              hint="Phân cách bằng dấu phẩy. VD: ads, seo, performance"
              value={edit.keywords}
              onChange={(e) => setEdit({ ...edit, keywords: e.target.value })}
            />
          </div>
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Xoá lĩnh vực "${del?.name}"?`}
        description={
          del?.candidates
            ? `${formatNumber(del.candidates)} ứng viên đang chọn lĩnh vực này - lĩnh vực sẽ bị gỡ khỏi hồ sơ của họ. ${del.skills ? `${del.skills} kỹ năng liên kết sẽ không còn thuộc lĩnh vực nào.` : ""}`
            : "Chưa có ứng viên nào chọn lĩnh vực này."
        }
        confirmLabel="Xoá lĩnh vực"
        confirmText={del?.candidates ? "XOA" : undefined}
        onConfirm={async () => (del ? (await run(() => deleteField({ id: del.id }))).ok : true)}
      />
    </section>
  );
}

/* ---------------- Trường học ---------------- */

type SchoolRow = { id: string; name: string; shortName: string | null; city: string | null; candidates: number };

export function SchoolsTab({
  canUsers,
  schools,
  total,
  page,
  pageSize,
  params,
}: {
  canUsers: boolean;
  schools: SchoolRow[];
  total: number;
  page: number;
  pageSize: number;
  params: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { pending, run } = useAction();
  const [q, setQ] = React.useState(params.q ?? "");
  const [edit, setEdit] = React.useState<{ id?: string; name: string; shortName: string; city: string } | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [del, setDel] = React.useState<SchoolRow | null>(null);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importText, setImportText] = React.useState("");

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-0 flex-1 basis-60"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`${pathname}?tab=truong-hoc${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`);
          }}
        >
          <label htmlFor="sch-q" className="sr-only">
            Tìm trường
          </label>
          <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
          <Input
            id="sch-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên, viết tắt, tỉnh/thành"
            className="pl-9"
          />
        </form>
        <Button variant="outline" size="lg" onClick={() => setImportOpen(true)}>
          <Icon icon={Upload01Icon} /> Nhập nhiều
        </Button>
        <Button variant="brand" size="lg" onClick={() => setEdit({ name: "", shortName: "", city: "" })}>
          <Icon icon={Add01Icon} /> Thêm trường
        </Button>
      </div>
      {schools.length ? (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="px-5 py-2.5">Tên trường</th>
                <th className="px-3 py-2.5">Viết tắt</th>
                <th className="px-3 py-2.5">Tỉnh/thành</th>
                <th className="px-3 py-2.5 text-right">Ứng viên</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {schools.map((s) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="px-5 py-2.5 font-medium">{s.name}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{s.shortName ?? "-"}</td>
                  <td className="px-3 py-2.5">{s.city ?? "-"}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular">
                    <UserCount href={`/admin/nguoi-dung?school=${s.id}`} canUsers={canUsers}>
                      {formatNumber(s.candidates)}
                    </UserCount>
                  </td>
                  <td className="px-5 py-2.5 text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Sửa ${s.name}`}
                      onClick={() =>
                        setEdit({ id: s.id, name: s.name, shortName: s.shortName ?? "", city: s.city ?? "" })
                      }
                    >
                      <Icon icon={Edit02Icon} />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Xoá ${s.name}`} onClick={() => setDel(s)}>
                      <Icon icon={Delete02Icon} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Mortarboard01Icon}
          title={params.q ? "Không tìm thấy trường" : "Chưa có trường học"}
          description="Thêm từng trường hoặc nhập nhiều dòng cùng lúc."
        />
      )}
      <Pagination
        page={page}
        pageSize={pageSize}
        total={total}
        basePath={pathname}
        params={{ ...params, tab: "truong-hoc" }}
      />

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
          }
        }}
        title={edit?.id ? "Sửa trường học" : "Thêm trường học"}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEdit(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !edit?.name.trim()}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() => upsertSchool(edit));
                if (r.ok) setEdit(null);
                else setErrors(r.fieldErrors ?? {});
              }}
            >
              Lưu trường
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <TextField
              id="sch-name"
              label="Tên trường"
              value={edit.name}
              error={errors.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              maxLength={160}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                id="sch-short"
                label="Viết tắt"
                value={edit.shortName}
                onChange={(e) => setEdit({ ...edit, shortName: e.target.value })}
                maxLength={20}
              />
              <TextField
                id="sch-city"
                label="Tỉnh/thành"
                value={edit.city}
                onChange={(e) => setEdit({ ...edit, city: e.target.value })}
                maxLength={60}
              />
            </div>
          </div>
        ) : null}
      </ResponsiveDialog>

      <ResponsiveDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Nhập nhiều trường"
        description="Mỗi dòng một trường: Tên trường | Viết tắt | Tỉnh/thành. Trường đã có sẽ được bỏ qua."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setImportOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !importText.trim()}
              onClick={async () => {
                const r = await run(() => importSchools({ text: importText }), { success: "Đã nhập." });
                if (r.ok) {
                  setImportOpen(false);
                  setImportText("");
                }
              }}
            >
              Nhập danh sách
            </Button>
          </>
        }
      >
        <TextAreaField
          id="sch-import"
          label="Danh sách"
          className="pb-2"
          rows={10}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder={"Đại học Kinh tế Quốc dân | NEU | Hà Nội\nĐại học Cần Thơ | CTU | Cần Thơ"}
        />
      </ResponsiveDialog>

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Xoá "${del?.name}"?`}
        description={
          del?.candidates
            ? `${formatNumber(del.candidates)} ứng viên đang chọn trường này. Tên trường trong hồ sơ của họ vẫn được giữ, chỉ bỏ liên kết danh mục.`
            : "Chưa có ứng viên nào chọn trường này."
        }
        confirmLabel="Xoá trường"
        onConfirm={async () => (del ? (await run(() => deleteSchool({ id: del.id }))).ok : true)}
      />
    </section>
  );
}

/* ---------------- Kỹ năng ---------------- */

type SkillRow = { id: string; name: string; fieldId: string | null; fieldName: string | null };

export function SkillsTab({ skills, fields }: { skills: SkillRow[]; fields: Array<{ id: string; name: string }> }) {
  const { pending, run } = useAction();
  const [edit, setEdit] = React.useState<{ id?: string; name: string; fieldId: string } | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [del, setDel] = React.useState<SkillRow | null>(null);
  const [filter, setFilter] = React.useState("");
  const shown = filter ? skills.filter((s) => s.fieldId === filter) : skills;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full max-w-xs">
          <Combobox value={filter} onChange={setFilter} options={fields} allLabel="Mọi lĩnh vực" />
        </div>
        <span className="text-sm text-muted-foreground">{formatNumber(shown.length)} kỹ năng</span>
        <Button variant="brand" size="lg" className="ml-auto" onClick={() => setEdit({ name: "", fieldId: filter })}>
          <Icon icon={Add01Icon} /> Thêm kỹ năng
        </Button>
      </div>
      {shown.length ? (
        <ul className="flex flex-wrap gap-2">
          {shown.map((s) => (
            <li key={s.id} className="flex items-center gap-1 rounded-4xl border bg-background py-1 pr-1 pl-3 text-sm">
              <span className="font-medium">{s.name}</span>
              {s.fieldName ? <span className="text-xs text-muted-foreground">· {s.fieldName}</span> : null}
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Sửa ${s.name}`}
                onClick={() => setEdit({ id: s.id, name: s.name, fieldId: s.fieldId ?? "" })}
              >
                <Icon icon={Edit02Icon} />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`Xoá ${s.name}`} onClick={() => setDel(s)}>
                <Icon icon={Delete02Icon} />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Chưa có kỹ năng" description="Kỹ năng gợi ý giúp ứng viên nhập hồ sơ nhanh và thống nhất." />
      )}

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
          }
        }}
        title={edit?.id ? "Sửa kỹ năng" : "Thêm kỹ năng"}
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEdit(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !edit?.name.trim()}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() => upsertSkill({ id: edit.id, name: edit.name, fieldId: edit.fieldId || null }));
                if (r.ok) setEdit(null);
                else setErrors(r.fieldErrors ?? {});
              }}
            >
              Lưu kỹ năng
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <TextField
              id="sk-name"
              label="Tên kỹ năng"
              value={edit.name}
              error={errors.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              maxLength={60}
            />
            <Field id="sk-field" label="Thuộc lĩnh vực">
              <Combobox
                id="sk-field"
                value={edit.fieldId}
                onChange={(v) => setEdit({ ...edit, fieldId: v })}
                options={fields}
                allLabel="Không thuộc lĩnh vực nào"
              />
            </Field>
          </div>
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Xoá kỹ năng "${del?.name}"?`}
        description="Kỹ năng đã có trong hồ sơ ứng viên vẫn được giữ, chỉ không còn trong danh sách gợi ý."
        confirmLabel="Xoá kỹ năng"
        onConfirm={async () => (del ? (await run(() => deleteSkill({ id: del.id }))).ok : true)}
      />
    </section>
  );
}

/* ---------------- Chờ duyệt ---------------- */

type PendingItem = {
  kind: "field" | "school" | "skill";
  id: string;
  name: string;
  candidates: number;
  createdAt: string;
};
const KIND_LABEL = { field: "Lĩnh vực", school: "Trường học", skill: "Kỹ năng" };

export function PendingTab({
  items,
  fields,
  schools,
}: {
  items: PendingItem[];
  fields: Array<{ id: string; name: string }>;
  schools: Array<{ id: string; name: string }>;
}) {
  const { pending, run } = useAction();
  const [merge, setMerge] = React.useState<PendingItem | null>(null);
  const [target, setTarget] = React.useState("");

  if (!items.length) {
    return (
      <section className="rounded-2xl border bg-card">
        <EmptyState
          icon={CheckmarkCircle02Icon}
          title="Không có mục chờ duyệt"
          description='Khi ứng viên chọn "Khác" và nhập mục mới, mục đó sẽ chờ bạn duyệt ở đây.'
        />
      </section>
    );
  }
  return (
    <section className="rounded-2xl border bg-card">
      <ul className="divide-y">
        {items.map((it) => (
          <li key={`${it.kind}-${it.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <ToneBadge tone="info">{KIND_LABEL[it.kind]}</ToneBadge>
            <span className="min-w-0 flex-1 font-medium">{it.name}</span>
            <span className="text-xs text-muted-foreground">
              {it.candidates ? `${formatNumber(it.candidates)} ứng viên · ` : ""}đề xuất {formatDate(it.createdAt)}
            </span>
            <span className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => run(() => reviewPending({ kind: it.kind, id: it.id, decision: "approve" }))}
              >
                Duyệt
              </Button>
              {it.kind !== "skill" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    setTarget("");
                    setMerge(it);
                  }}
                >
                  Gộp vào mục có sẵn
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => run(() => reviewPending({ kind: it.kind, id: it.id, decision: "reject" }))}
              >
                Từ chối
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <ResponsiveDialog
        open={merge !== null}
        onOpenChange={(o) => !o && setMerge(null)}
        title={`Gộp "${merge?.name}"`}
        description="Ứng viên đang dùng mục này sẽ được chuyển sang mục bạn chọn, rồi mục đề xuất bị xoá."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setMerge(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !target}
              onClick={async () => {
                if (!merge) return;
                const r = await run(() =>
                  reviewPending({ kind: merge.kind, id: merge.id, decision: "merge", mergeIntoId: target }),
                );
                if (r.ok) setMerge(null);
              }}
            >
              Gộp
            </Button>
          </>
        }
      >
        <div className="pb-2">
          <Field id="merge-target" label="Gộp vào">
            <Combobox
              id="merge-target"
              value={target}
              onChange={setTarget}
              options={merge?.kind === "field" ? fields : schools}
              placeholder="Chọn mục có sẵn"
            />
          </Field>
        </div>
      </ResponsiveDialog>
    </section>
  );
}

/* ---------------- Tỉnh/thành ---------------- */

const REGION_OPTIONS = [
  { value: "NORTH", label: "Miền Bắc" },
  { value: "CENTRAL", label: "Miền Trung - Tây Nguyên" },
  { value: "SOUTH", label: "Miền Nam" },
] as const;
type RegionValue = (typeof REGION_OPTIONS)[number]["value"];
const regionLabel = (r: RegionValue | null) => REGION_OPTIONS.find((o) => o.value === r)?.label ?? "Không thuộc miền";

export type ProvinceRow = {
  id: string;
  slug: string;
  name: string;
  region: RegionValue | null;
  aliases: string[];
  isRemote: boolean;
  isActive: boolean;
  criteria: number;
  companies: number;
  interests: number;
};

type ProvinceEdit = {
  id?: string;
  slug: string;
  name: string;
  region: RegionValue | "";
  aliases: string[];
  isRemote: boolean;
};

/** Không dấu, gộp ký tự đặc biệt - tìm theo tên, mã, tên gọi khác. */
const searchKey = (s: string) =>
  foldVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function ProvincesTab({ provinces }: { provinces: ProvinceRow[] }) {
  const { pending, run } = useAction();
  const [q, setQ] = React.useState("");
  const [edit, setEdit] = React.useState<ProvinceEdit | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [del, setDel] = React.useState<ProvinceRow | null>(null);
  const key = searchKey(q);
  const shown = key
    ? provinces.filter((p) => [p.name, p.slug, ...p.aliases].some((x) => searchKey(x).includes(key)))
    : provinces;
  const active = provinces.filter((p) => p.isActive).length;
  const openNew = () => setEdit({ slug: "", name: "", region: "", aliases: [], isRemote: false });
  const used = (p: ProvinceRow) => p.criteria + p.companies + p.interests > 0;

  return (
    <section className="flex flex-col rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <h2 className="font-semibold">Tỉnh/thành - nơi làm việc</h2>
          <p className="text-sm text-muted-foreground">
            34 tỉnh/thành sau sáp nhập 2025 và &quot;Làm việc từ xa&quot;. Tên gọi khác (tên tỉnh cũ, viết tắt) giúp
            nhận ra khu vực người dùng nhắc tới, VD Bình Dương → TP. Hồ Chí Minh. Đang dùng {formatNumber(active)}/
            {formatNumber(provinces.length)}.
          </p>
        </div>
        <Button variant="brand" size="lg" onClick={openNew}>
          <Icon icon={Add01Icon} /> Thêm tỉnh/thành
        </Button>
      </div>
      <div className="px-5 pt-4">
        <label htmlFor="prv-q" className="sr-only">
          Tìm tỉnh/thành
        </label>
        <div className="relative max-w-md">
          <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
          <Input
            id="prv-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên, mã, tên cũ"
            className="pl-9"
          />
        </div>
        {key ? <p className="mt-2 text-xs text-muted-foreground">Đang lọc - bỏ tìm kiếm để đổi thứ tự.</p> : null}
      </div>
      {shown.length ? (
        <ul className="mt-4 divide-y border-t">
          {shown.map((p) => {
            const i = provinces.indexOf(p);
            return (
              <li
                key={p.id}
                className={cn("flex flex-wrap items-center gap-3 px-5 py-3", !p.isActive && "bg-muted/30")}
              >
                <div className="flex flex-col">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Đưa ${p.name} lên`}
                    disabled={Boolean(key) || i === 0 || pending}
                    onClick={() => run(() => moveProvince({ id: p.id, direction: "up" }))}
                  >
                    <Icon icon={ArrowUp01Icon} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Đưa ${p.name} xuống`}
                    disabled={Boolean(key) || i === provinces.length - 1 || pending}
                    onClick={() => run(() => moveProvince({ id: p.id, direction: "down" }))}
                  >
                    <Icon icon={ArrowDown01Icon} />
                  </Button>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={cn("font-semibold", !p.isActive && "text-muted-foreground")}>{p.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{p.slug}</span>
                    <ToneBadge tone={p.isRemote ? "info" : "neutral"}>
                      {p.isRemote ? "Từ xa" : regionLabel(p.region)}
                    </ToneBadge>
                    {!p.isActive ? <ToneBadge tone="warning">Đã ẩn</ToneBadge> : null}
                  </span>
                  {p.aliases.length ? (
                    <span className="flex flex-wrap gap-1">
                      {p.aliases.slice(0, 8).map((a) => (
                        <ToneBadge key={a}>{a}</ToneBadge>
                      ))}
                      {p.aliases.length > 8 ? <ToneBadge>+{formatNumber(p.aliases.length - 8)}</ToneBadge> : null}
                    </span>
                  ) : null}
                </div>
                <Link
                  prefetch={false}
                  href={`/admin/tri-thuc?tab=tieu-chi&province=${p.id}`}
                  className="text-sm text-muted-foreground hover:text-primary"
                >
                  {formatNumber(p.criteria)} bộ tiêu chí · {formatNumber(p.companies)} công ty
                </Link>
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Sửa ${p.name}`}
                    onClick={() =>
                      setEdit({
                        id: p.id,
                        slug: p.slug,
                        name: p.name,
                        region: p.region ?? "",
                        aliases: p.aliases,
                        isRemote: p.isRemote,
                      })
                    }
                  >
                    <Icon icon={Edit02Icon} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={p.isActive ? `Ẩn ${p.name}` : `Hiện lại ${p.name}`}
                    title={p.isActive ? "Ẩn khỏi ô chọn" : "Hiện lại"}
                    disabled={pending}
                    onClick={() => run(() => setProvinceActive({ id: p.id, isActive: !p.isActive }))}
                  >
                    <Icon icon={p.isActive ? ViewOffSlashIcon : ViewIcon} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={used(p) ? `Không xoá được ${p.name} vì đang được dùng` : `Xoá ${p.name}`}
                    title={used(p) ? "Đang được dùng - chỉ ẩn được" : undefined}
                    disabled={used(p)}
                    onClick={() => setDel(p)}
                  >
                    <Icon icon={Delete02Icon} />
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={Location01Icon}
          title={key ? "Không tìm thấy tỉnh/thành" : "Chưa có tỉnh/thành"}
          description={
            key ? "Bạn thử tên khác hoặc tên tỉnh cũ." : "Chạy seed dữ liệu hoặc thêm từng tỉnh/thành bằng nút ở trên."
          }
          action={
            key ? undefined : (
              <Button variant="outline" size="lg" onClick={openNew}>
                Thêm tỉnh/thành
              </Button>
            )
          }
        />
      )}

      <ResponsiveDialog
        open={edit !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEdit(null);
            setErrors({});
          }
        }}
        title={edit?.id ? "Sửa tỉnh/thành" : "Thêm tỉnh/thành"}
        description="Tên gọi khác dùng để nhận diện khu vực người dùng và AI nhắc tới (tên tỉnh cũ, viết tắt)."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEdit(null)}>
              Huỷ
            </Button>
            <Button
              variant="brand"
              size="lg"
              disabled={pending || !edit?.name.trim()}
              onClick={async () => {
                if (!edit) return;
                const r = await run(() =>
                  upsertProvince({
                    id: edit.id,
                    name: edit.name,
                    slug: edit.id ? undefined : edit.slug || undefined,
                    region: edit.isRemote ? null : edit.region || null,
                    aliases: edit.aliases,
                    isRemote: edit.isRemote,
                  }),
                );
                if (r.ok) {
                  setEdit(null);
                  setErrors({});
                } else setErrors(r.fieldErrors ?? {});
              }}
            >
              Lưu tỉnh/thành
            </Button>
          </>
        }
      >
        {edit ? (
          <div className="flex flex-col gap-4 pb-2">
            <TextField
              id="prv-name"
              label="Tên"
              value={edit.name}
              error={errors.name}
              maxLength={80}
              placeholder="VD: TP. Hồ Chí Minh"
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
            <TextField
              id="prv-slug"
              label="Mã (slug)"
              className="[&_input]:font-mono"
              value={edit.slug}
              error={errors.slug}
              maxLength={60}
              disabled={Boolean(edit.id)}
              hint={
                edit.id
                  ? "Mã không đổi sau khi tạo - AI nhập liệu và MCP tham chiếu theo mã."
                  : "Để trống để tự tạo từ tên."
              }
              onChange={(e) => setEdit({ ...edit, slug: e.target.value })}
            />
            <Field id="prv-region" label="Miền" error={errors.region}>
              <Select
                value={edit.isRemote ? "none" : edit.region || "none"}
                disabled={edit.isRemote}
                onValueChange={(v) => setEdit({ ...edit, region: v === "none" ? "" : (v as RegionValue) })}
              >
                <SelectTrigger id="prv-region" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Không thuộc miền</SelectItem>
                  {REGION_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              id="prv-aliases"
              label="Tên gọi khác"
              error={errors.aliases}
              hint="Tên tỉnh cũ đã sáp nhập, viết tắt, tên tiếng Anh. Enter hoặc dấu phẩy để thêm. Tối đa 40."
            >
              <TagsInput
                id="prv-aliases"
                value={edit.aliases}
                onChange={(v) => setEdit({ ...edit, aliases: v })}
                max={40}
                maxLength={60}
                invalid={Boolean(errors.aliases)}
              />
            </Field>
            <label htmlFor="prv-remote" className="flex items-start gap-3 rounded-2xl border p-3 text-sm">
              <Checkbox
                id="prv-remote"
                checked={edit.isRemote}
                onCheckedChange={(c) => setEdit({ ...edit, isRemote: c === true })}
                className="mt-0.5"
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">Làm việc từ xa</span>
                <span className="text-muted-foreground">Mục đặc biệt, không thuộc miền nào.</span>
              </span>
            </label>
          </div>
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Xoá "${del?.name}"?`}
        description="Tỉnh/thành chưa được dùng ở bộ tiêu chí, công ty hay nhu cầu tìm việc nào. Xoá vĩnh viễn, không khôi phục được."
        confirmLabel="Xoá tỉnh/thành"
        onConfirm={async () => (del ? (await run(() => deleteProvince({ id: del.id }))).ok : true)}
      />
    </section>
  );
}
