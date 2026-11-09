"use client";

import * as React from "react";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail01Icon, Message01Icon, SentIcon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import type { CandidateFilter } from "@/server/candidates/filter";
import type { FilterOptions } from "@/server/messaging/options";
import { previewAudience, previewTemplate, saveCampaign, sendTestMessage } from "@/server/messaging/actions";
import { PageHeader, Panel } from "@/components/page";
import { ConfirmDialog, MoreMenu, toastResult } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon } from "@/components/icon";
import { formatNumber, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  FilterBuilder,
  filterUsesInterest,
  INTEREST_CONSENT_NOTE,
} from "@/app/admin/phan-khuc/_components/filter-builder";
import { Field } from "../_components/bits";

type Channel = "EMAIL" | "ZNS";
type Purpose = "MARKETING" | "TRANSACTIONAL";
type TemplateOpt = { id: string; name: string; channel: Channel; purpose: Purpose; ready: boolean };
type Audience = {
  matched: number;
  consented: number;
  noContact: number;
  suppressed: number;
  overLimit: number;
  final: number;
};
type Preview = Awaited<ReturnType<typeof previewTemplate>>;

function Step({
  n,
  title,
  children,
  aside,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <Panel
      title={
        <span className="flex items-center gap-3">
          <span className="flex size-7 items-center justify-center rounded-full bg-muted font-mono text-[13px] font-bold">
            {n}
          </span>
          {title}
        </span>
      }
      actions={aside}
    >
      {children}
    </Panel>
  );
}

function FunnelRow({
  label,
  value,
  minus,
  loading,
}: {
  label: string;
  value: number;
  minus?: boolean;
  loading: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-dashed py-2.5 text-sm last:border-0">
      <span>{label}</span>
      {loading ? (
        <Skeleton className="h-4 w-12" />
      ) : (
        <span className={cn("font-mono tabular", minus && value > 0 && "text-destructive")}>
          {minus ? (value > 0 ? `-${formatNumber(value)}` : "0") : formatNumber(value)}
        </span>
      )}
    </div>
  );
}

/** "YYYY-MM-DDTHH:mm" (giờ VN) → ISO có múi giờ +07:00 */
function vnLocalToIso(local: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? `${local}:00+07:00` : null;
}

export function CampaignForm({
  options,
  showInterest = false,
  segments,
  templates,
  initialSegmentId,
  window,
  channelNotes,
}: {
  options: FilterOptions;
  /** Quyền mcp.view: hiện điều kiện nhu cầu tìm việc. */
  showInterest?: boolean;
  segments: Array<{ id: string; name: string; filter: CandidateFilter }>;
  templates: TemplateOpt[];
  initialSegmentId?: string;
  window: { start: string; end: string; perDay: number; perWeek: number };
  channelNotes: Record<Channel, string>;
}) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [channel, setChannel] = React.useState<Channel>("EMAIL");
  const [purpose, setPurpose] = React.useState<Purpose>("MARKETING");
  const [segMode, setSegMode] = React.useState<"saved" | "custom">(
    initialSegmentId ? "saved" : segments.length ? "saved" : "custom",
  );
  const [segmentId, setSegmentId] = React.useState<string>(initialSegmentId ?? segments[0]?.id ?? "");
  const [custom, setCustom] = React.useState<CandidateFilter>({});
  const [templateId, setTemplateId] = React.useState("");
  const [when, setWhen] = React.useState<"now" | "later">("now");
  const [scheduled, setScheduled] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [audience, setAudience] = React.useState<Audience | null>(null);
  const [audLoading, setAudLoading] = React.useState(true);
  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [testPhone, setTestPhone] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);
  const [testOpen, setTestOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const filter: CandidateFilter =
    segMode === "saved" ? (segments.find((s) => s.id === segmentId)?.filter ?? {}) : custom;
  const available = templates.filter((t) => t.channel === channel && t.purpose === purpose);
  React.useEffect(() => {
    if (!available.some((t) => t.id === templateId)) setTemplateId(available[0]?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, purpose]);

  const filterKey = JSON.stringify(filter);
  React.useEffect(() => {
    setAudLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await previewAudience({ channel, purpose, filter: JSON.parse(filterKey) });
        if (r.ok) setAudience(r.data);
      } catch {
        /* lỗi mạng: giữ số liệu cũ */
      } finally {
        setAudLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [channel, purpose, filterKey]);

  React.useEffect(() => {
    if (!templateId) {
      setPreview(null);
      return;
    }
    let alive = true;
    previewTemplate({ templateId })
      .then((r) => alive && setPreview(r))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [templateId]);

  const scheduledIso = when === "later" ? vnLocalToIso(scheduled) : null;

  const submit = async (launch: boolean, code?: string) => {
    setBusy(true);
    let r: Awaited<ReturnType<typeof saveCampaign>>;
    try {
      r = await saveCampaign({
        name,
        channel,
        purpose,
        templateId,
        filter,
        scheduledAt: scheduledIso,
        launch,
        code,
      });
    } catch {
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
      return false;
    } finally {
      setBusy(false);
    }
    if (!r.ok) setErrors(r.fieldErrors ?? {});
    if (toastResult(r)) {
      router.push(`/admin/chien-dich/${r.data.id}`);
      return true;
    }
    return false;
  };

  const validateBeforeConfirm = () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Nhập tên chiến dịch";
    if (!templateId) e.templateId = "Chọn mẫu tin";
    if (when === "later" && !scheduledIso) e.scheduledAt = "Chọn ngày giờ gửi";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  return (
    <>
      <PageHeader
        title="Tạo chiến dịch"
        description="Chọn kênh, phân khúc ứng viên và mẫu tin. Hệ thống tự lọc người chưa đồng ý."
        more={
          <MoreMenu
            items={[
              { label: "Lưu nháp", onSelect: () => validateBeforeConfirm() && void submit(false) },
              { label: "Huỷ và quay lại", href: "/admin/chien-dich" },
            ]}
          />
        }
        action={
          <Button variant="brand" size="lg" disabled={busy} onClick={() => validateBeforeConfirm() && setConfirm(true)}>
            <Icon icon={SentIcon} /> Gửi chiến dịch
          </Button>
        }
      />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_540px] flex-col gap-5">
          <Panel>
            <Field label="Tên chiến dịch" htmlFor="c-name" error={errors.name} hint="Chỉ hiển thị trong trang quản trị">
              <Input
                id="c-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Bản tin việc làm Digital Marketing tháng 11"
              />
            </Field>
          </Panel>

          <Step n={1} title="Kênh gửi">
            <div className="flex flex-col gap-3">
              <div role="tablist" aria-label="Kênh gửi" className="inline-flex w-fit gap-1 rounded-4xl bg-muted p-1">
                {(["EMAIL", "ZNS"] as const).map((c) => (
                  <button
                    key={c}
                    role="tab"
                    type="button"
                    aria-selected={channel === c}
                    onClick={() => setChannel(c)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-4xl px-4 text-sm font-semibold transition",
                      channel === c
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon icon={c === "EMAIL" ? Mail01Icon : Message01Icon} /> {c === "EMAIL" ? "Email" : "Zalo ZNS"}
                  </button>
                ))}
              </div>
              <p className="text-[13px] text-muted-foreground">{channelNotes[channel]}</p>
            </div>
          </Step>

          <Step n={2} title="Loại tin">
            <RadioGroup
              value={purpose}
              onValueChange={(v) => setPurpose(v as Purpose)}
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
            >
              {(
                [
                  [
                    "MARKETING",
                    "Marketing",
                    `Cơ hội việc làm, sự kiện, tính năng mới. Chỉ gửi người đã đồng ý, có link huỷ, trong khung giờ ${window.start}-${window.end}.`,
                  ],
                  [
                    "TRANSACTIONAL",
                    "Giao dịch",
                    "Thông báo cần thiết cho dịch vụ: thay đổi điều khoản, bảo mật tài khoản. Không dùng cho quảng cáo.",
                  ],
                ] as const
              ).map(([v, title, desc]) => (
                <label
                  key={v}
                  htmlFor={`p-${v}`}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-sm leading-relaxed",
                    purpose === v && "border-primary/40 bg-primary/5",
                  )}
                >
                  <RadioGroupItem id={`p-${v}`} value={v} className="mt-0.5" />
                  <span>
                    <strong className="block">{title}</strong>
                    <span className="text-muted-foreground">{desc}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>
          </Step>

          <Step
            n={3}
            title="Phân khúc ứng viên"
            aside={
              <div
                role="tablist"
                aria-label="Cách chọn phân khúc"
                className="inline-flex gap-1 rounded-4xl bg-muted p-1"
              >
                {(
                  [
                    ["saved", "Phân khúc đã lưu"],
                    ["custom", "Tuỳ chỉnh"],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    role="tab"
                    type="button"
                    aria-selected={segMode === v}
                    onClick={() => setSegMode(v)}
                    className={cn(
                      "h-8 rounded-4xl px-3 text-[13px] font-semibold",
                      segMode === v ? "bg-card shadow-sm" : "text-muted-foreground",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            }
          >
            {segMode === "saved" ? (
              segments.length ? (
                <Field label="Chọn phân khúc" htmlFor="c-seg">
                  <Select value={segmentId} onValueChange={setSegmentId}>
                    <SelectTrigger id="c-seg" className="h-10 w-full">
                      <SelectValue placeholder="Chọn phân khúc" />
                    </SelectTrigger>
                    <SelectContent>
                      {segments.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Chưa có phân khúc đã lưu.{" "}
                  <Link href="/admin/phan-khuc" className="font-semibold text-primary">
                    Tạo phân khúc
                  </Link>{" "}
                  hoặc chọn &quot;Tuỳ chỉnh&quot;.
                </p>
              )
            ) : (
              <FilterBuilder
                value={custom}
                onChange={setCustom}
                options={options}
                hideConsent={purpose === "MARKETING"}
                showInterest={showInterest}
              />
            )}
            {filterUsesInterest(filter) ? (
              purpose === "TRANSACTIONAL" ? (
                <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">
                  Tin giao dịch không được lọc theo nhu cầu tìm việc - nội dung theo sở thích là tin quảng cáo. Bạn đổi
                  sang tin quảng cáo hoặc bỏ các điều kiện nhu cầu.
                </p>
              ) : segMode === "saved" ? (
                <p className="mt-3 rounded-xl bg-warning/15 px-3 py-2 text-xs text-warning-foreground" role="note">
                  Phân khúc có điều kiện nhu cầu tìm việc. {INTEREST_CONSENT_NOTE}
                </p>
              ) : null
            ) : null}
          </Step>

          <Step n={4} title="Mẫu tin & lịch gửi">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Mẫu tin" htmlFor="c-tpl" error={errors.templateId}>
                {available.length ? (
                  <Select value={templateId} onValueChange={setTemplateId}>
                    <SelectTrigger id="c-tpl" className="h-10 w-full">
                      <SelectValue placeholder="Chọn mẫu tin" />
                    </SelectTrigger>
                    <SelectContent>
                      {available.map((t) => (
                        <SelectItem key={t.id} value={t.id} disabled={!t.ready}>
                          {t.name}
                          {!t.ready ? " (chưa hoàn chỉnh)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                    Chưa có mẫu {channel === "EMAIL" ? "email" : "ZNS"} loại{" "}
                    {purpose === "MARKETING" ? "marketing" : "giao dịch"}.{" "}
                    <Link href="/admin/mau-tin/moi" className="font-semibold text-primary">
                      Tạo mẫu tin
                    </Link>
                  </p>
                )}
              </Field>
              <Field label="Thời điểm gửi" htmlFor="c-when" error={errors.scheduledAt}>
                <div className="flex flex-col gap-2">
                  <Select value={when} onValueChange={(v) => setWhen(v as "now" | "later")}>
                    <SelectTrigger id="c-when" className="h-10 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="now">Gửi ngay</SelectItem>
                      <SelectItem value="later">Hẹn giờ</SelectItem>
                    </SelectContent>
                  </Select>
                  {when === "later" ? (
                    <Input
                      type="datetime-local"
                      aria-label="Ngày giờ gửi (giờ Việt Nam)"
                      className="font-mono"
                      value={scheduled}
                      onChange={(e) => setScheduled(e.target.value)}
                    />
                  ) : null}
                </div>
              </Field>
            </div>
            {purpose === "MARKETING" ? (
              <p className="mt-4 flex gap-2 rounded-2xl bg-muted px-4 py-3 text-[13px] text-muted-foreground">
                <Icon icon={InformationCircleIcon} className="mt-0.5" />
                Tin marketing chỉ gửi từ {window.start} đến {window.end} (giờ Việt Nam). Nếu bấm gửi ngoài khung giờ, hệ
                thống tự chờ tới khung kế tiếp. Mỗi người nhận tối đa {window.perDay} tin/ngày, {window.perWeek}{" "}
                tin/tuần.
              </p>
            ) : null}
          </Step>
        </div>

        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <Panel title="Người nhận">
            <div aria-live="polite">
              <FunnelRow label="Khớp phân khúc" value={audience?.matched ?? 0} loading={audLoading} />
              {purpose === "MARKETING" ? (
                <FunnelRow
                  label={`Đã đồng ý nhận ${channel === "EMAIL" ? "email" : "ZNS"}`}
                  value={audience?.consented ?? 0}
                  loading={audLoading}
                />
              ) : null}
              <FunnelRow
                label={channel === "EMAIL" ? "Không có email hợp lệ" : "Không có SĐT hợp lệ"}
                value={audience?.noContact ?? 0}
                minus
                loading={audLoading}
              />
              {purpose === "MARKETING" ? (
                <>
                  <FunnelRow
                    label="Trừ danh sách đã huỷ"
                    value={audience?.suppressed ?? 0}
                    minus
                    loading={audLoading}
                  />
                  <FunnelRow
                    label="Vượt giới hạn tần suất"
                    value={audience?.overLimit ?? 0}
                    minus
                    loading={audLoading}
                  />
                </>
              ) : null}
              <div className="flex items-baseline justify-between pt-3">
                <strong>Sẽ gửi</strong>
                {audLoading ? (
                  <Skeleton className="h-7 w-16" />
                ) : (
                  <span className="font-mono text-[28px] font-semibold tabular">
                    {formatNumber(audience?.final ?? 0)}
                  </span>
                )}
              </div>
            </div>
          </Panel>

          <Panel title="Xem trước">
            {!templateId ? (
              <p className="text-sm text-muted-foreground">Chọn mẫu tin để xem trước.</p>
            ) : !preview ? (
              <Skeleton className="h-64 w-full rounded-xl" />
            ) : !preview.ok ? (
              <p className="text-sm text-destructive">{preview.error}</p>
            ) : preview.data.channel === "EMAIL" ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm">
                  <span className="text-muted-foreground">Tiêu đề: </span>
                  <strong>{preview.data.subject}</strong>
                </p>
                <iframe
                  title="Xem trước email"
                  sandbox=""
                  srcDoc={preview.data.html ?? ""}
                  className="h-[420px] w-full rounded-xl border bg-white"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl bg-muted p-4 text-sm">
                <p className="font-semibold">{preview.data.zns?.templateName}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  Template #{preview.data.zns?.templateId} · {preview.data.zns?.status}
                </p>
                <ul className="flex flex-col gap-1.5">
                  {preview.data.zns?.params.map((p) => (
                    <li key={p.param} className="flex justify-between gap-3 rounded-xl bg-card px-3 py-2">
                      <span className="font-mono text-xs">{p.param}</span>
                      <span className="truncate text-right text-xs">
                        {p.sample || <em className="text-muted-foreground">(trống)</em>}
                      </span>
                    </li>
                  ))}
                </ul>
                {preview.data.zns?.previewUrl ? (
                  <a
                    href={preview.data.zns.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-primary"
                  >
                    Xem mẫu trên Zalo
                  </a>
                ) : null}
              </div>
            )}
            {templateId ? (
              <div className="mt-4 flex flex-wrap items-end gap-2">
                {channel === "ZNS" ? (
                  <Input
                    aria-label="Số điện thoại nhận tin thử"
                    placeholder="SĐT nhận tin thử"
                    className="w-44 font-mono"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                  />
                ) : null}
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setTestOpen(true)}>
                  Gửi thử cho tôi
                </Button>
              </div>
            ) : null}
          </Panel>
        </aside>
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        destructive={false}
        reauth
        title={`Gửi chiến dịch tới ${formatNumber(audience?.final ?? 0)} người?`}
        description={
          when === "later" && scheduledIso
            ? `Chiến dịch sẽ bắt đầu lúc ${formatDateTime(scheduledIso)}.`
            : "Chiến dịch bắt đầu gửi ngay sau khi bạn xác nhận. Danh sách người nhận được chốt tại thời điểm gửi."
        }
        confirmLabel="Xác nhận gửi"
        onConfirm={(code) => submit(true, code)}
      />
      <ConfirmDialog
        open={testOpen}
        onOpenChange={setTestOpen}
        destructive={false}
        reauth
        title="Gửi tin thử?"
        description={
          channel === "ZNS"
            ? "Tin ZNS thử được gửi tới số bạn nhập và có tính phí theo bảng giá Zalo."
            : "Email thử được gửi tới hộp thư của bạn."
        }
        confirmLabel="Gửi thử"
        onConfirm={async (code) => {
          const r = await sendTestMessage({ templateId, phone: testPhone, code: code ?? "" });
          return toastResult(r);
        }}
      />
    </>
  );
}
