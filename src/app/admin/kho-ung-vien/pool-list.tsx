"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award01Icon,
  Briefcase01Icon,
  Call02Icon,
  Calendar03Icon,
  Folder01Icon,
  LanguageSkillIcon,
  Link01Icon,
  Location01Icon,
  Mail01Icon,
  Mortarboard01Icon,
  SquareLock02Icon,
  Target02Icon,
  UserIcon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { toast } from "sonner";
import { ResponsiveDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatNumber } from "@/lib/format";
import { SEEKING_LABELS, type SeekingKey } from "@/lib/talent-pool";
import {
  openTalentProfileAction,
  previewTalentProfileAction,
  type TalentContactView,
  type TalentPreviewView,
} from "@/server/talentpool/admin";
import {
  CANDIDATE_SEGMENT_LABELS,
  CAREER_LEVEL_LABELS,
  type CandidateSegment,
  type CareerLevel,
} from "@/lib/cv-classify";
import { ToneBadge } from "../_components/ui";

export type PoolListRow = {
  id: string;
  seeking: SeekingKey;
  fields: string[];
  provinces: string[];
  years: number;
  level: CareerLevel | null;
  levelSelf: boolean;
  segment: CandidateSegment | null;
  segmentSelf: boolean;
  joinedAt: string;
  confirmedAt: string;
  expiresAt: string;
  profileUpdatedAt: string | null;
  views: number;
  openedByMe: boolean;
};

const yearsText = (n: number) => (n > 0 ? `${formatNumber(n)} năm kinh nghiệm` : "Chưa đủ 1 năm kinh nghiệm");

/** Nhãn phân loại của một hồ sơ, ghi rõ là ước lượng hay do ứng viên chọn. */
const source = (self: boolean) => (self ? "ứng viên chọn" : "ước lượng");
const levelText = (r: Pick<PoolListRow, "level" | "levelSelf">) =>
  r.level ? `${CAREER_LEVEL_LABELS[r.level]} (${source(r.levelSelf)})` : "";
const segmentText = (r: Pick<PoolListRow, "segment" | "segmentSelf">) =>
  r.segment ? `Nhóm ${CANDIDATE_SEGMENT_LABELS[r.segment].toLowerCase()} (${source(r.segmentSelf)})` : "";

/** Tên gọi một dòng khi chưa xem liên hệ: chỉ từ lựa chọn không định danh. */
const rowTitle = (r: PoolListRow) => r.fields.join(", ") || "Chưa chọn ngành";

const CONTACT_NOTE_ID = "pool-contact-note";
const CARD = "rounded-2xl border bg-card";
const CHIP = "inline-flex items-center gap-1 rounded-4xl bg-muted px-2.5 py-1 text-xs font-medium";
const LINK = "font-medium break-all text-primary hover:underline";

function Icon({ icon, className = "size-4" }: { icon: IconSvgElement; className?: string }) {
  return <HugeiconsIcon icon={icon} strokeWidth={2} aria-hidden className={`shrink-0 ${className}`} />;
}

/** Một thẻ của hộp hồ sơ: tiêu đề có biểu tượng và phần thân. */
function Card({
  icon,
  title,
  children,
  className = "p-4",
}: {
  icon: IconSvgElement;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`${CARD} flex flex-col gap-3 ${className}`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon icon={icon} className="size-4 text-muted-foreground" />
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Dòng "nhãn: giá trị" xếp dọc, cho cột nhỏ. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children || "-"}</dd>
    </div>
  );
}

function Chips({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((s, i) => (
        <li key={i} className={`${CHIP} max-w-full break-words whitespace-normal`}>
          {s}
        </li>
      ))}
    </ul>
  );
}

function Bullets({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
      {items.map((b, i) => (
        <li key={i} className="break-words">
          {b}
        </li>
      ))}
    </ul>
  );
}

/** Họ tên và liên hệ: ẩn cho tới khi chuyên viên bấm xem (lượt xem được ghi nhật ký và tính hạn mức). */
function ContactCard({ contact, quotaLeft }: { contact: TalentContactView | null; quotaLeft: number }) {
  if (!contact)
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-dashed p-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Icon icon={SquareLock02Icon} className="size-5" />
          </span>
          <p className="font-semibold">Họ tên và liên hệ đang ẩn</p>
        </div>
        <p id={CONTACT_NOTE_ID} className="text-muted-foreground">
          {quotaLeft > 0
            ? `Mỗi lượt xem được ghi lại và ứng viên thấy số lần. Hôm nay bạn còn ${formatNumber(quotaLeft)} lượt.`
            : "Hôm nay bạn đã dùng hết lượt xem liên hệ. Bạn vẫn đọc được hồ sơ, quay lại vào ngày mai để xem liên hệ."}
        </p>
        <p className="text-muted-foreground">
          Bạn không tìm danh tính ứng viên bằng nguồn khác. Muốn liên hệ thì bấm nút để lượt xem được ghi lại.
        </p>
      </div>
    );
  return (
    <div className={`${CARD} flex flex-col gap-3 p-4`}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon icon={UserIcon} className="size-5" />
        </span>
        <p className="min-w-0 text-base font-semibold break-words">{contact.fullName || "Chưa có họ tên"}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {contact.email ? (
          <li className="flex items-start gap-2">
            <Icon icon={Mail01Icon} className="mt-0.5 size-4 text-muted-foreground" />
            <a href={`mailto:${contact.email}`} className={LINK}>
              {contact.email}
            </a>
          </li>
        ) : null}
        {contact.phone ? (
          <li className="flex items-start gap-2">
            <Icon icon={Call02Icon} className="mt-0.5 size-4 text-muted-foreground" />
            <a href={`tel:${contact.phone}`} className={LINK}>
              {contact.phone}
            </a>
          </li>
        ) : null}
        {contact.links.map((l) => (
          <li key={l} className="flex items-start gap-2">
            <Icon icon={Link01Icon} className="mt-0.5 size-4 text-muted-foreground" />
            <a href={l} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>
              {l}
            </a>
          </li>
        ))}
      </ul>
      <p className="border-t pt-3 text-muted-foreground">
        Chỉ dùng để giới thiệu việc làm cho chính ứng viên này. Liên hệ trong giờ hành chính, ứng viên từ chối thì
        ngừng. Không chép ra ngoài, không gửi cho nhà tuyển dụng hay cộng tác viên. Muốn nộp hồ sơ thì ứng viên tự ứng
        tuyển.
      </p>
    </div>
  );
}

/** Cột nhỏ, phần trên: liên hệ và nguyện vọng ứng viên tự chọn khi tham gia kho. */
function AsideTop({
  row,
  contact,
  quotaLeft,
  contactRef,
}: {
  row: PoolListRow;
  contact: TalentContactView | null;
  quotaLeft: number;
  contactRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
      <div
        ref={contactRef}
        role="group"
        tabIndex={-1}
        aria-label="Họ tên và liên hệ"
        className="rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ContactCard contact={contact} quotaLeft={quotaLeft} />
      </div>
      <Card icon={Target02Icon} title="Nguyện vọng">
        <dl className="flex flex-col gap-3">
          <Fact label="Tình trạng tìm việc">{SEEKING_LABELS[row.seeking]}</Fact>
          <Fact label="Ngành muốn làm">{row.fields.join(", ")}</Fact>
          <Fact label="Nơi muốn làm việc">{row.provinces.join(", ") || "Làm ở đâu cũng được"}</Fact>
        </dl>
      </Card>
    </div>
  );
}

/** Cột nhỏ, phần dưới: kỹ năng, ngoại ngữ, chứng chỉ và các mốc tham gia kho. Trên màn hẹp nằm sau cột lớn. */
function AsideBottom({ p, row }: { p: TalentPreviewView; row: PoolListRow }) {
  return (
    <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-2">
      {p.skills.length ? (
        <Card icon={Wrench01Icon} title="Kỹ năng">
          <ul className="flex flex-wrap gap-1.5">
            {p.skills.map((s, i) => (
              <li key={i} className={`${CHIP} max-w-full break-words whitespace-normal`}>
                {s.name}
                {s.level > 0 ? (
                  <span className="text-muted-foreground" aria-label={`mức ${s.level} trên 5`}>
                    {s.level}/5
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {p.languages.length ? (
        <Card icon={LanguageSkillIcon} title="Ngoại ngữ">
          <ul className="flex flex-col gap-1">
            {p.languages.map((l, i) => (
              <li key={i} className="break-words">
                {l}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {p.certificates.length ? (
        <Card icon={Award01Icon} title="Chứng chỉ">
          <ul className="flex flex-col gap-1">
            {p.certificates.map((c, i) => (
              <li key={i} className="break-words">
                {c}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Card icon={Calendar03Icon} title="Trong kho ứng viên">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Fact label="Đồng ý ngày">{formatDate(row.confirmedAt)}</Fact>
          <Fact label="Còn hiệu lực đến">{formatDate(row.expiresAt)}</Fact>
          <Fact label="Hồ sơ cập nhật">{formatDate(p.updatedAt)}</Fact>
          <Fact label="Liên hệ đã được xem">{`${formatNumber(row.views)} lần`}</Fact>
        </dl>
      </Card>
    </div>
  );
}

/** Cột lớn: tóm tắt, kinh nghiệm, dự án, học vấn. */
function Main({ p, row }: { p: TalentPreviewView; row: PoolListRow }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <section className={`${CARD} flex flex-col gap-3 p-5`}>
        <h3 className="text-lg leading-snug font-semibold break-words">{p.targetTitle || rowTitle(row)}</h3>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <Icon icon={Briefcase01Icon} />
            {yearsText(row.years)}
          </li>
          {p.city ? (
            <li className="flex items-center gap-1.5">
              <Icon icon={Location01Icon} />
              {p.city}
            </li>
          ) : null}
        </ul>
        {row.level || row.segment ? (
          <p className="text-muted-foreground">{[levelText(row), segmentText(row)].filter(Boolean).join(" · ")}</p>
        ) : null}
        <Chips items={p.fields} />
      </section>

      {p.experience.length ? (
        <Card icon={Briefcase01Icon} title="Kinh nghiệm" className="p-5">
          <ol className="ml-1.5 flex flex-col gap-5 border-l pl-5">
            {p.experience.map((e, i) => (
              <li key={i} className="relative flex flex-col gap-1.5">
                <span
                  aria-hidden
                  className="absolute top-1.5 -left-[calc(1.25rem+5.5px)] size-2.5 rounded-full bg-primary ring-4 ring-card"
                />
                <div className="flex flex-col gap-x-4 gap-y-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <p className="min-w-0 font-semibold break-words">{e.title}</p>
                  {e.period ? <p className="shrink-0 text-xs text-muted-foreground">{e.period}</p> : null}
                </div>
                <p className="break-words text-muted-foreground">
                  {[e.company, e.location].filter(Boolean).join(" · ")}
                </p>
                <Bullets items={e.bullets} />
                <Chips items={e.skills} />
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      {p.projects.length ? (
        <Card icon={Folder01Icon} title="Dự án" className="p-5">
          <ul className="flex flex-col gap-4">
            {p.projects.map((x, i) => (
              <li key={i} className="flex flex-col gap-1.5">
                <p className="font-semibold break-words">{[x.name, x.role].filter(Boolean).join(" · ")}</p>
                <Bullets items={x.bullets} />
                <Chips items={x.skills} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {p.education.length ? (
        <Card icon={Mortarboard01Icon} title="Học vấn" className="p-5">
          <ul className="flex flex-col gap-3">
            {p.education.map((e, i) => (
              <li key={i} className="flex flex-col gap-0.5">
                <div className="flex flex-col gap-x-4 gap-y-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <p className="min-w-0 font-semibold break-words">{e.school}</p>
                  {e.years ? <p className="shrink-0 text-xs text-muted-foreground">{e.years}</p> : null}
                </div>
                <p className="break-words text-muted-foreground">
                  {[e.major, e.degree, e.gpa ? `GPA ${e.gpa}` : "", e.honors].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

const GRID = "grid gap-4 pb-2 text-sm lg:grid-cols-[19rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-5";

function BodySkeleton() {
  return (
    <div aria-hidden className={GRID}>
      <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
      <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    </div>
  );
}

/**
 * Danh sách kho ứng viên. Bấm "Xem hồ sơ" là đọc ngay phần nghề nghiệp (không có họ tên, liên hệ; không tính lượt). Họ tên
 * và liên hệ chỉ về khi bấm "Xem họ tên và liên hệ": lúc đó máy chủ mới tính hạn mức ngày và ghi lượt ứng viên nhìn thấy.
 * Dữ liệu chỉ nằm trong bộ nhớ của hộp đang mở, đóng hộp là bỏ (giữ thêm một nhịp cho hiệu ứng đóng). Kết quả về muộn chỉ
 * được nhận khi vẫn đúng dòng đang mở - để hồ sơ của người này không bao giờ hiện dưới dòng của người khác; hộp không đóng
 * được trong lúc đang lấy liên hệ (lượt đó đã ghi).
 */
export function PoolList({ rows, canView, quota }: { rows: PoolListRow[]; canView: boolean; quota: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [current, setCurrent] = React.useState<PoolListRow | null>(null);
  const [preview, setPreview] = React.useState<TalentPreviewView | null>(null);
  const [contact, setContact] = React.useState<TalentContactView | null>(null);
  const [revealing, setRevealing] = React.useState(false);
  /** Số lượt còn lại máy chủ vừa trả, gắn với `quota` lúc đó: danh sách tải lại (quota mới) thì bỏ số này */
  const [left, setLeft] = React.useState<{ at: number; value: number } | null>(null);
  /** Hạn mức hoặc số lần xem đã đổi (kể cả khi không chắc): đóng hộp thì tải lại danh sách */
  const stale = React.useRef(false);
  /** Mã của dòng đang hiện trong hộp; null khi hộp đã đóng. Kết quả của dòng khác bị bỏ. */
  const asking = React.useRef<string | null>(null);
  /** Chặn bấm đúp nút xem liên hệ: mỗi lần gọi thừa là một lượt bị ghi */
  const running = React.useRef(false);
  const wipe = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const contactRef = React.useRef<HTMLDivElement>(null);
  const quotaLeft = Math.max(0, left && left.at === quota ? Math.min(quota, left.value) : quota);

  React.useEffect(() => () => void (wipe.current && clearTimeout(wipe.current)), []);

  /** Đóng hộp; nội dung không định danh được giữ tới khi hiệu ứng đóng xong để hộp không nhảy về khung chờ. */
  const shut = () => {
    asking.current = null;
    setOpen(false);
    if (wipe.current) clearTimeout(wipe.current);
    wipe.current = setTimeout(() => {
      if (asking.current !== null) return;
      setCurrent(null);
      setPreview(null);
      setContact(null);
    }, 400);
    if (stale.current) router.refresh();
    stale.current = false;
  };

  const pick = async (r: PoolListRow) => {
    if (wipe.current) clearTimeout(wipe.current);
    asking.current = r.id;
    setPreview(null);
    setContact(null);
    setCurrent(r);
    setOpen(true);
    try {
      const res = await previewTalentProfileAction({ entryId: r.id });
      if (asking.current !== r.id) return;
      if (res.ok) setPreview(res.data);
      else {
        // Ứng viên đã rời kho, kho vừa đóng...: tải lại để danh sách khớp máy chủ
        toast.error(res.error);
        stale.current = Boolean(res.fieldErrors?.reason);
        shut();
      }
    } catch {
      if (asking.current !== r.id) return;
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
      shut();
    }
  };

  const close = () => {
    if (revealing) return;
    shut();
  };

  const reveal = async () => {
    if (!current || !preview || contact || running.current || quotaLeft <= 0) return;
    const id = current.id;
    running.current = true;
    setRevealing(true);
    try {
      const res = await openTalentProfileAction({ entryId: id });
      if (res.ok) stale.current = true;
      if (asking.current !== id) return;
      if (res.ok) {
        setLeft({ at: quota, value: res.data.left });
        setContact(res.data.contact);
        return;
      }
      toast.error(res.error);
      const reason = res.fieldErrors?.reason;
      if (reason === "quota") {
        // Hạn mức ở trình duyệt đã cũ (tab khác vừa dùng): vẫn để đọc hồ sơ, chỉ khoá nút
        setLeft({ at: quota, value: 0 });
        stale.current = true;
      } else if (reason === "gone" || reason === "closed") {
        stale.current = true;
        setRevealing(false);
        shut();
      }
      // Lỗi khác (chưa ghi được nhật ký...): giữ hộp để thử lại
    } catch {
      // Máy chủ có thể đã ghi lượt này: lần đóng hộp sẽ tải lại danh sách
      stale.current = true;
      toast.error("Không kết nối được máy chủ. Bạn thử lại nhé.");
    } finally {
      running.current = false;
      setRevealing(false);
    }
  };

  // Liên hệ vừa hiện: cuộn lên và đưa con trỏ vào khối liên hệ để trình đọc màn hình đọc ngay (nút vừa bấm đã bị thay)
  React.useEffect(() => {
    if (!contact) return;
    contactRef.current?.scrollIntoView({ block: "nearest" });
    contactRef.current?.focus();
  }, [contact]);

  const canReveal = open && preview !== null && contact === null;
  const blocked = revealing || quotaLeft <= 0;

  return (
    <>
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li
            key={r.id}
            className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:flex-row md:items-center md:p-5"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 text-base font-semibold break-words">{rowTitle(r)}</h2>
                <ToneBadge tone={r.seeking === "ACTIVE" ? "success" : "neutral"}>{SEEKING_LABELS[r.seeking]}</ToneBadge>
                {r.openedByMe ? <ToneBadge tone="info">Bạn đã xem liên hệ</ToneBadge> : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {[
                  levelText(r),
                  segmentText(r),
                  yearsText(r.years),
                  r.provinces.length ? r.provinces.join(", ") : "Làm ở đâu cũng được",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="text-sm text-muted-foreground">
                Đồng ý ngày {formatDate(r.confirmedAt)} · còn hiệu lực đến {formatDate(r.expiresAt)}
                {r.profileUpdatedAt ? ` · hồ sơ cập nhật ${formatDate(r.profileUpdatedAt)}` : ""} · liên hệ đã được xem{" "}
                {formatNumber(r.views)} lần
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="self-start md:self-center"
              disabled={!canView}
              aria-label={`Xem hồ sơ thứ ${formatNumber(i + 1)}: ${rowTitle(r)}, ${yearsText(r.years)}, đồng ý ngày ${formatDate(r.confirmedAt)}`}
              onClick={() => void pick(r)}
            >
              Xem hồ sơ
            </Button>
          </li>
        ))}
      </ul>

      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => {
          if (!o) close();
        }}
        dismissible={!revealing}
        title={contact?.fullName || "Hồ sơ ứng viên"}
        description={
          contact
            ? "Chỉ dùng để giới thiệu việc làm cho chính ứng viên này."
            : "Bạn đọc hồ sơ trước. Thấy hợp thì bấm xem họ tên và liên hệ."
        }
        scrollBody
        bodyKey={current?.id ?? "none"}
        className="sm:max-w-[min(64rem,calc(100%-2rem))]"
        footer={
          <>
            <Button type="button" variant="outline" size="lg" disabled={revealing} onClick={close}>
              Đóng
            </Button>
            {canReveal ? (
              <Button
                type="button"
                variant="brand"
                size="lg"
                aria-disabled={blocked || undefined}
                aria-describedby={CONTACT_NOTE_ID}
                className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:brightness-100 aria-disabled:active:translate-y-0"
                onClick={() => void reveal()}
              >
                {revealing ? "Đang lấy liên hệ..." : "Xem họ tên và liên hệ"}
              </Button>
            ) : null}
          </>
        }
      >
        <p role="status" className="sr-only">
          {!preview
            ? "Đang tải hồ sơ"
            : contact
              ? "Đã hiện họ tên và liên hệ."
              : "Đã tải hồ sơ. Họ tên và liên hệ đang ẩn."}
        </p>
        {preview && current ? (
          <div className={GRID}>
            <AsideTop row={current} contact={contact} quotaLeft={quotaLeft} contactRef={contactRef} />
            <Main p={preview} row={current} />
            <AsideBottom p={preview} row={current} />
          </div>
        ) : (
          <BodySkeleton />
        )}
      </ResponsiveDialog>
    </>
  );
}
