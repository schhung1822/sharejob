"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Delete02Icon, ArrowLeft01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { deleteMessageTemplate, previewEmailDraft, saveMessageTemplate } from "@/server/messaging/actions";
import { PageHeader, Panel } from "@/components/page";
import { ConfirmDialog, MoreMenu, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon } from "@/components/icon";
import { Field, ToneBadge } from "@/app/admin/chien-dich/_components/bits";

export type ZnsOption = {
  id: string;
  name: string;
  templateId: string;
  status: string;
  tag: string | null;
  oaName: string;
  params: Array<{ name: string; require: boolean; maxLength?: number }>;
};

type Initial = {
  id: string;
  key: string | null;
  isSystem: boolean;
  name: string;
  channel: "EMAIL" | "ZNS";
  purpose: "MARKETING" | "TRANSACTIONAL";
  subject: string;
  bodyHtml: string;
  znsTemplateRefId: string | null;
  paramMapping: Record<string, string>;
  enabled: boolean;
};

const ZNS_TAG: Record<string, string> = {
  TRANSACTION: "Giao dịch",
  CUSTOMER_CARE: "Chăm sóc khách hàng",
  PROMOTION: "Hậu mãi / khuyến mãi",
  "1": "Giao dịch",
  "2": "Chăm sóc khách hàng",
  "3": "Hậu mãi / khuyến mãi",
};

const FIXED = "__fixed__";

export function TemplateEditor({
  initial,
  znsTemplates,
  variables,
}: {
  initial: Initial | null;
  znsTemplates: ZnsOption[];
  variables: Array<{ key: string; label: string }>;
}) {
  const router = useRouter();
  const locked = Boolean(initial?.isSystem);
  const [name, setName] = React.useState(initial?.name ?? "");
  const [channel, setChannel] = React.useState<"EMAIL" | "ZNS">(initial?.channel ?? "EMAIL");
  const [purpose, setPurpose] = React.useState<"MARKETING" | "TRANSACTIONAL">(initial?.purpose ?? "MARKETING");
  const [subject, setSubject] = React.useState(initial?.subject ?? "");
  const [body, setBody] = React.useState(initial?.bodyHtml ?? "<p>Chào {{firstName}},</p>\n<p></p>");
  const [znsId, setZnsId] = React.useState<string | null>(initial?.znsTemplateRefId ?? null);
  const [mapping, setMapping] = React.useState<Record<string, string>>(initial?.paramMapping ?? {});
  const [enabled, setEnabled] = React.useState(initial?.enabled ?? true);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [preview, setPreview] = React.useState<{ subject: string; html: string } | null>(null);
  const [previewErr, setPreviewErr] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [del, setDel] = React.useState(false);
  const [confirmSave, setConfirmSave] = React.useState(false);
  const bodyRef = React.useRef<HTMLTextAreaElement>(null);
  const zns = znsTemplates.find((z) => z.id === znsId) ?? null;

  React.useEffect(() => {
    if (channel !== "EMAIL") return;
    const t = setTimeout(async () => {
      try {
        const r = await previewEmailDraft({ subject, bodyHtml: body, purpose });
        if (r.ok) {
          setPreview(r.data);
          setPreviewErr(null);
        } else setPreviewErr(r.error);
      } catch {
        setPreviewErr("Không kết nối được máy chủ để xem trước.");
      }
    }, 500);
    return () => clearTimeout(t);
  }, [subject, body, purpose, channel]);

  const insertVar = (key: string) => {
    const el = bodyRef.current;
    const token = `{{${key}}}`;
    if (!el) return setBody((b) => b + token);
    const { selectionStart: s, selectionEnd: e } = el;
    const next = body.slice(0, s) + token + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  };

  /** Lưu cần mã 2FA (mẫu giao dịch được gửi tự động tới mọi người dùng). Trả true để đóng hộp xác nhận. */
  const save = async (code: string): Promise<boolean> => {
    setPending(true);
    try {
      const r = await saveMessageTemplate({
        id: initial?.id,
        name,
        channel,
        purpose,
        subject,
        bodyHtml: body,
        znsTemplateRefId: znsId,
        paramMapping: mapping,
        enabled,
        code,
      });
      setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      if (toastResult(r)) {
        if (!initial) router.replace(`/admin/mau-tin/${r.data.id}`);
        else router.refresh();
        return true;
      }
      // Lỗi ở trường nhập: đóng hộp xác nhận để bạn thấy lỗi trên form
      return !r.ok && Object.keys(r.fieldErrors ?? {}).length > 0;
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <PageHeader
        title={initial ? initial.name : "Tạo mẫu tin"}
        description={
          locked
            ? `Mẫu hệ thống "${initial?.key}" - được gửi tự động. Bạn sửa được nội dung, không đổi được kênh và loại tin.`
            : "Soạn nội dung với biến dạng {{tên biến}}. Hệ thống tự thêm logo và chân thư."
        }
        more={
          <MoreMenu
            items={[
              { label: "Về danh sách", icon: ArrowLeft01Icon, href: "/admin/mau-tin" },
              ...(initial && !locked
                ? [{ label: "Xoá mẫu", icon: Delete02Icon, destructive: true, onSelect: () => setDel(true) }]
                : []),
            ]}
          />
        }
        action={
          <Button variant="brand" size="lg" onClick={() => setConfirmSave(true)} disabled={pending}>
            {pending ? "Đang lưu..." : "Lưu mẫu tin"}
          </Button>
        }
      />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-5">
          <Panel>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Tên mẫu" htmlFor="t-name" error={errors.name} className="md:col-span-2">
                <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Kênh" htmlFor="t-channel">
                <Select
                  value={channel}
                  onValueChange={(v) => setChannel(v as "EMAIL" | "ZNS")}
                  disabled={locked || Boolean(initial)}
                >
                  <SelectTrigger id="t-channel" className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EMAIL">Email</SelectItem>
                    <SelectItem value="ZNS">Zalo ZNS</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field
                label="Loại tin"
                htmlFor="t-purpose"
                hint={
                  purpose === "MARKETING"
                    ? "Tự thêm nhãn quảng cáo, link huỷ đăng ký"
                    : "Chỉ dùng cho thông báo cần thiết"
                }
              >
                <Select
                  value={purpose}
                  onValueChange={(v) => setPurpose(v as "MARKETING" | "TRANSACTIONAL")}
                  disabled={locked}
                >
                  <SelectTrigger id="t-purpose" className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MARKETING">Marketing</SelectItem>
                    <SelectItem value="TRANSACTIONAL">Giao dịch</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 md:col-span-2">
                <Label htmlFor="t-enabled" className="flex flex-col items-start gap-0.5">
                  Đang bật
                  <span className="text-xs font-normal text-muted-foreground">
                    Mẫu tắt sẽ không được gửi và không chọn được trong chiến dịch.
                  </span>
                </Label>
                <Switch id="t-enabled" checked={enabled} onCheckedChange={(v) => setEnabled(Boolean(v))} />
              </div>
            </div>
          </Panel>

          {channel === "EMAIL" ? (
            <Panel title="Nội dung email">
              <div className="flex flex-col gap-4">
                <Field label="Tiêu đề" htmlFor="t-subject" error={errors.subject}>
                  <Input id="t-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </Field>
                <Field
                  label="Nội dung (HTML)"
                  htmlFor="t-body"
                  error={errors.bodyHtml}
                  hint="Dùng thẻ đơn giản: p, strong, a, ul/li. Logo và chân thư được thêm tự động."
                >
                  <Textarea
                    id="t-body"
                    ref={bodyRef}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="min-h-72 resize-y font-mono text-[13px] leading-relaxed"
                    spellCheck={false}
                  />
                </Field>
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Chèn biến (bấm để chèn vào vị trí con trỏ)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {variables.map((v) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => insertVar(v.key)}
                        title={v.label}
                        className="rounded-4xl border bg-muted/50 px-2.5 py-1 font-mono text-xs hover:border-primary/40 hover:text-primary"
                      >
                        {`{{${v.key}}}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Panel>
          ) : (
            <Panel
              title="Template Zalo ZNS"
              description="Chỉ dùng template đã được Zalo duyệt. Đồng bộ template ở Admin › Kênh gửi."
            >
              {znsTemplates.length === 0 ? (
                <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                  Chưa có template ZNS nào.{" "}
                  <Link href="/admin/kenh-gui" className="font-semibold text-primary">
                    Kết nối Zalo OA và đồng bộ template
                  </Link>
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  <Field label="Template" htmlFor="t-zns" error={errors.znsTemplateRefId}>
                    <Select value={znsId ?? ""} onValueChange={(v) => setZnsId(v)}>
                      <SelectTrigger id="t-zns" className="h-10 w-full">
                        <SelectValue placeholder="Chọn template đã duyệt" />
                      </SelectTrigger>
                      <SelectContent>
                        {znsTemplates.map((z) => (
                          <SelectItem key={z.id} value={z.id}>
                            {z.name} · #{z.templateId} · {z.oaName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  {zns ? (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        <ToneBadge tone={/enable|approved|active/i.test(zns.status) ? "success" : "warning"}>
                          {zns.status}
                        </ToneBadge>
                        {zns.tag ? <ToneBadge tone="info">{ZNS_TAG[zns.tag] ?? zns.tag}</ToneBadge> : null}
                        {purpose === "MARKETING" && zns.tag && /TRANSACTION|^1$/.test(zns.tag) ? (
                          <ToneBadge tone="warning">Template giao dịch không nên dùng cho tin marketing</ToneBadge>
                        ) : null}
                      </div>
                      <div className="overflow-hidden rounded-xl border">
                        <div className="grid grid-cols-[1fr_1.4fr] bg-muted text-xs font-semibold text-muted-foreground">
                          <span className="px-3 py-2">Tham số Zalo</span>
                          <span className="px-3 py-2">Lấy giá trị từ</span>
                        </div>
                        {zns.params.length === 0 ? (
                          <p className="px-3 py-3 text-sm text-muted-foreground">Template không có tham số.</p>
                        ) : null}
                        {zns.params.map((p) => {
                          const src = mapping[p.name] ?? "";
                          const isFixed = src.startsWith("=");
                          return (
                            <div
                              key={p.name}
                              className="grid grid-cols-[1fr_1.4fr] items-center gap-2 border-t px-3 py-2"
                            >
                              <span className="font-mono text-xs">
                                {p.name}
                                {p.require ? <span className="text-destructive"> *</span> : null}
                                {p.maxLength ? (
                                  <span className="block text-muted-foreground">tối đa {p.maxLength} ký tự</span>
                                ) : null}
                              </span>
                              <div className="flex flex-col gap-1.5">
                                <Select
                                  value={isFixed ? FIXED : src || "none"}
                                  onValueChange={(v) =>
                                    setMapping((m) => ({ ...m, [p.name]: v === FIXED ? "=" : v === "none" ? "" : v }))
                                  }
                                >
                                  <SelectTrigger className="h-9 w-full" aria-label={`Nguồn cho ${p.name}`}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">(để trống)</SelectItem>
                                    {variables.map((v) => (
                                      <SelectItem key={v.key} value={v.key}>
                                        {v.label}
                                      </SelectItem>
                                    ))}
                                    <SelectItem value={FIXED}>Giá trị cố định...</SelectItem>
                                  </SelectContent>
                                </Select>
                                {isFixed ? (
                                  <Input
                                    aria-label={`Giá trị cố định cho ${p.name}`}
                                    value={src.slice(1)}
                                    onChange={(e) => setMapping((m) => ({ ...m, [p.name]: `=${e.target.value}` }))}
                                  />
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </Panel>
          )}
        </div>

        {channel === "EMAIL" ? (
          <aside className="flex min-w-0 flex-[1_1_380px] flex-col gap-3">
            <Panel title="Xem trước" description="Dùng dữ liệu mẫu, không phải dữ liệu ứng viên thật.">
              {previewErr ? (
                <p className="flex gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                  <Icon icon={InformationCircleIcon} className="mt-0.5" />
                  {previewErr}
                </p>
              ) : !preview ? (
                <Skeleton className="h-96 w-full rounded-xl" />
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm">
                    <span className="text-muted-foreground">Tiêu đề: </span>
                    <strong>{preview.subject}</strong>
                  </p>
                  <iframe
                    title="Xem trước email"
                    sandbox=""
                    srcDoc={preview.html}
                    className="h-[560px] w-full rounded-xl border bg-white"
                  />
                </div>
              )}
            </Panel>
          </aside>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirmSave}
        onOpenChange={setConfirmSave}
        destructive={false}
        reauth
        title="Lưu mẫu tin?"
        description={
          locked
            ? "Mẫu hệ thống được gửi tự động tới người dùng. Nhập mã xác thực 2 bước để lưu thay đổi."
            : "Nhập mã xác thực 2 bước để lưu mẫu tin."
        }
        confirmLabel="Lưu mẫu tin"
        onConfirm={(code) => save(code ?? "")}
      />
      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        reauth
        title="Xoá mẫu tin?"
        description="Mẫu đã dùng trong chiến dịch không xoá được - bạn có thể tắt mẫu thay vì xoá."
        confirmLabel="Xoá mẫu"
        onConfirm={async (code) => {
          if (!initial) return;
          const r = await deleteMessageTemplate({ id: initial.id, code: code ?? "" });
          if (toastResult(r)) router.push("/admin/mau-tin");
          else return false;
        }}
      />
    </>
  );
}
