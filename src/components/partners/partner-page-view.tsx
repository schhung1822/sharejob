import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { jobsHref } from "@/lib/jobboard";
import type { PartnerTheme } from "@/lib/partner-pages";
import { cn } from "@/lib/utils";
import {
  CV_POINTS,
  External,
  FOCUS_ON_DARK,
  Footnote,
  Headline,
  Internal,
  JobGrid,
  Lockup,
  ORIGIN_STEPS,
  PAGE,
  TeamMembers,
  modelGroups,
  platformParts,
  talentSteps,
  teamRoles,
  windowSpec,
  type Part,
  type PartnerViewProps,
  type Step,
  type WindowSpec,
} from "./kit";

/**
 * Trang đối tác: một thiết kế chung cho cả năm đối tác (chủ dịch vụ chọn kiểu của trang noti.vn, 30/12/2026) - nền nhạt
 * có quầng sáng, thẻ kính bo lớn, nhãn viên thuốc, tiêu đề hai tông, nút tròn tô dải màu, cửa sổ minh hoạ, dòng thời
 * gian. Mỗi đối tác đổi bộ màu (`page.theme`) và các khối nội dung theo vai trò (`page.kind`).
 * Thẻ kính không lồng thẻ kính: thẻ nằm trong thẻ kính dùng nền đặc (--ns).
 */

/**
 * Viền focus theo màu chữ nhấn của đối tác, có khe hở: vòng mặc định của dự án (xanh nhạt) chìm vào nền nhạt cùng sắc
 * và vào chính các nút tô dải màu. Không kèm outline-none (Tailwind v4 đặt kiểu viền thành none, viền sẽ không hiện).
 */
const RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--lab)";
const GLASS =
  "rounded-3xl border border-(--nb) bg-(--ng) shadow-[0_18px_50px_-28px_rgb(var(--g1)/0.45)] backdrop-blur-xl [[data-reduce-transparency=true]_&]:bg-card [[data-reduce-transparency=true]_&]:backdrop-blur-none";
const SOLID = "rounded-2xl border border-(--nb) bg-(--ns)";
/** Dải màu của đối tác; chữ đặt trên đó luôn là chữ trắng (unit test canh tương phản của hai đầu dải). */
const FILL = "bg-[linear-gradient(135deg,var(--f1),var(--f2))]";
const FILL_CARD = cn("rounded-3xl text-white shadow-[0_18px_40px_-20px_rgb(var(--g1)/0.7)]", FILL);
const GRAD_TEXT = "bg-[linear-gradient(120deg,var(--t1),var(--t2))] bg-clip-text text-transparent";
const TINT = "bg-[rgb(var(--g1)/0.1)]";
const LABEL = cn(
  "inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-bold tracking-[0.08em] text-(--lab) uppercase",
  TINT,
);
const PRIMARY = cn(
  "inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white shadow-[0_14px_30px_-12px_rgb(var(--g1)/0.65)] transition hover:brightness-110",
  FILL,
  RING,
);
const SECONDARY = cn(
  "inline-flex h-12 items-center gap-2 rounded-full border border-(--nb) bg-(--ns) px-6 text-[15px] font-semibold shadow-sm transition-colors hover:bg-card",
  RING,
);
const H2 = "text-2xl font-bold tracking-tight text-balance md:text-[2.1rem] md:leading-tight";
const TEXT_LINK =
  "inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full text-sm font-semibold underline-offset-4";
/** Bộ màu sáng / tối của khung trang, lấy từ các biến gốc do themeVars đặt. */
const CANVAS_VARS =
  "[--lab:var(--ink-l)] [--nb:rgb(255_255_255/0.9)] [--nbg:var(--bg-l)] [--ng:rgb(255_255_255/0.66)] [--ns:color-mix(in_oklab,white_88%,var(--bg-l))] [--soft:var(--soft-l)] [--t1:var(--t1-l)] [--t2:var(--t2-l)] dark:[--lab:var(--ink-d)] dark:[--nb:rgb(255_255_255/0.12)] dark:[--nbg:var(--bg-d)] dark:[--ng:rgb(255_255_255/0.06)] dark:[--ns:color-mix(in_oklab,white_9%,var(--bg-d))] dark:[--soft:var(--soft-d)] dark:[--t1:var(--t1-d)] dark:[--t2:var(--t2-d)]";
const GLOWS =
  "bg-[radial-gradient(60%_32%_at_100%_0%,rgb(var(--g1)/0.24),transparent_62%),radial-gradient(45%_28%_at_0%_22%,rgb(var(--g2)/0.18),transparent_60%),radial-gradient(50%_26%_at_95%_62%,rgb(var(--g1)/0.14),transparent_60%),radial-gradient(45%_24%_at_0%_92%,rgb(var(--g2)/0.14),transparent_60%)]";

function themeVars(t: PartnerTheme): CSSProperties {
  return {
    "--f1": t.fill[0],
    "--f2": t.fill[1],
    "--g1": t.glow[0],
    "--g2": t.glow[1],
    "--ink-l": t.ink[0],
    "--ink-d": t.ink[1],
    "--t1-l": t.text[0][0],
    "--t2-l": t.text[0][1],
    "--t1-d": t.text[1][0],
    "--t2-d": t.text[1][1],
    "--bg-l": t.canvas[0],
    "--bg-d": t.canvas[1],
    "--soft-l": t.soft[0],
    "--soft-d": t.soft[1],
  } as CSSProperties;
}

/** Cửa sổ minh hoạ ở đầu trang. Hình vẽ (aria-hidden), có dòng chú thích bên dưới. */
function Window({ spec }: { spec: WindowSpec }) {
  const chip =
    "absolute z-10 inline-flex items-center gap-1.5 rounded-full border border-(--nb) bg-(--ns) px-3.5 py-2 text-sm font-semibold shadow-md";
  const dot = "size-2.5 rounded-full";
  const at = ["top-0 left-3", "top-2 right-1 max-[359px]:hidden", "bottom-0 left-10"];
  return (
    <figure className="flex flex-col gap-3">
      <div aria-hidden className="relative px-1 py-8 sm:px-5">
        {spec.chips.map((c, i) => (
          <span key={c.label} className={cn(chip, at[i])}>
            {c.icon ? <Icon icon={c.icon} size={14} /> : <span className={cn(dot, "bg-(--t1)")} />} {c.label}
          </span>
        ))}
        <div className={cn(GLASS, "flex flex-col gap-5 p-5 sm:p-6")}>
          <div className="flex items-center gap-1.5">
            <span className={cn(dot, "bg-[#ff5f57]")} />
            <span className={cn(dot, "bg-[#febc2e]")} />
            <span className={cn(dot, "bg-[#28c840]")} />
            <span className="ml-2 text-sm font-semibold text-muted-foreground">sharejob.vn</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1.25fr_1fr]">
            <div className={cn(SOLID, "flex flex-col gap-4 p-5")}>
              <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                {spec.title}
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-(--t1)" /> {spec.note}
                </span>
              </p>
              <ol className="flex flex-col gap-3">
                {spec.rows.map((r, i) => (
                  <li key={r.text} className="flex items-center gap-3 text-sm font-medium">
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
                        FILL,
                      )}
                    >
                      {r.icon ? <Icon icon={r.icon} size={14} /> : i + 1}
                    </span>
                    {r.text}
                  </li>
                ))}
              </ol>
            </div>
            <div className={cn(SOLID, "flex flex-col gap-4 p-5")}>
              <p className="font-semibold">{spec.sideTitle}</p>
              <div className="flex flex-wrap gap-2">
                {spec.tags.map((t) => (
                  <span key={t} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold text-(--lab)", TINT)}>
                    {t}
                  </span>
                ))}
              </div>
              <span className={cn("mt-auto w-fit rounded-full px-4 py-2 text-sm font-semibold text-white", FILL)}>
                {spec.pill}
              </span>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">{spec.caption}</figcaption>
    </figure>
  );
}

type Head = { id: string; label: string; title: string; text?: string };

function SectionHead({ id, label, title, text, center }: Head & { center?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-3", center && "items-center text-center")}>
      <span className={LABEL}>{label}</span>
      <h2 id={id} className={H2}>
        {title}
      </h2>
      {text ? (
        <p className={cn("leading-relaxed text-muted-foreground", center ? "max-w-xl" : "max-w-md")}>{text}</p>
      ) : null}
    </div>
  );
}

/** Dòng thời gian: tiêu đề bên trái, các mốc bên phải; mốc giữa (sharejob.vn) được tô dải màu. */
function Timeline({ steps, ...head }: Head & { steps: Step[] }) {
  return (
    <section aria-labelledby={head.id} className="reveal grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <SectionHead {...head} />
      <ol className="relative flex flex-col gap-4 before:absolute before:top-6 before:bottom-6 before:left-[3.75rem] before:w-px before:bg-[rgb(var(--g1)/0.3)] max-sm:before:hidden">
        {steps.map((s, i) => (
          <li key={s.title} className="grid items-start gap-3 sm:grid-cols-[7.5rem_1fr]">
            <span
              className={cn(
                "relative z-10 mt-4 inline-flex h-8 w-fit items-center rounded-full px-3 text-xs font-bold whitespace-nowrap shadow-sm sm:justify-self-center",
                i === 1 ? cn("text-white", FILL) : "border border-(--nb) bg-card text-(--lab)",
              )}
            >
              {s.label}
            </span>
            <div className={cn(GLASS, "flex flex-col gap-2 p-5")}>
              <h3 className="text-lg font-semibold">{s.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              <Internal href={s.href} className={cn(TEXT_LINK, "text-(--lab) hover:underline", RING)}>
                {s.cta} <Icon icon={ArrowRight01Icon} size={16} />
              </Internal>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

const TILE_COLS: Record<number, string> = {
  3: "md:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  6: "sm:grid-cols-2 lg:grid-cols-3",
};

/** Lưới thẻ: thẻ đầu tô dải màu, các thẻ còn lại là thẻ kính. Thẻ có liên kết thì bấm được cả thẻ. */
function Tiles({ items, more, ...head }: Head & { items: Part[]; more?: ReactNode }) {
  return (
    <section aria-labelledby={head.id} className="reveal flex flex-col gap-8">
      <SectionHead {...head} center />
      <ul className={cn("grid gap-4", TILE_COLS[items.length] ?? "sm:grid-cols-2")}>
        {items.map((c, i) => {
          const on = i === 0;
          return (
            <li key={c.title} className={cn("relative flex flex-col gap-3 p-5", on ? FILL_CARD : GLASS)}>
              <div className="flex items-center justify-between gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl",
                    on ? "bg-white/20" : cn("text-(--lab)", TINT),
                  )}
                >
                  <Icon icon={c.icon} size={20} />
                </span>
                {c.soon ? (
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
                      on ? "bg-black/20" : "border border-(--nb) bg-(--ns)",
                    )}
                  >
                    Sắp ra mắt
                  </span>
                ) : null}
              </div>
              <h3 className="text-base font-semibold">{c.title}</h3>
              <p className={cn("text-sm leading-relaxed", on ? "text-white" : "text-muted-foreground")}>{c.text}</p>
              {c.href && c.cta ? (
                <Internal
                  href={c.href}
                  className={cn(
                    TEXT_LINK,
                    "mt-auto after:absolute after:inset-0 after:rounded-3xl hover:underline",
                    on ? FOCUS_ON_DARK : cn("text-(--lab)", RING),
                  )}
                >
                  {c.cta} <Icon icon={ArrowRight01Icon} size={16} />
                </Internal>
              ) : null}
            </li>
          );
        })}
      </ul>
      {more ? <div className="flex justify-center">{more}</div> : null}
    </section>
  );
}

/** Số đếm từ các tin đang hiển thị (không viết cứng số nào). */
function Stats({ items }: { items: { value: number; label: string }[] }) {
  return (
    <section aria-label="sharejob.vn hôm nay" className="reveal flex flex-col gap-3">
      <dl
        className={cn(
          GLASS,
          "grid gap-x-6 gap-y-6 p-6 md:p-8",
          items.length === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3",
        )}
      >
        {items.map((s) => (
          <div key={s.label} className="flex flex-col-reverse gap-1">
            <dt className="text-sm font-medium text-muted-foreground">{s.label}</dt>
            <dd className={cn("w-fit text-4xl font-bold tracking-tight md:text-5xl", GRAD_TEXT)}>
              {formatNumber(s.value)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-center text-xs text-muted-foreground">Đếm từ các tin đang hiển thị trên sharejob.vn.</p>
    </section>
  );
}

const STUDENT_LEVELS = [
  { level: "intern", label: "Việc cho thực tập sinh" },
  { level: "fresher", label: "Việc cho người mới tốt nghiệp" },
] as const;

/** Ô cuối của danh sách việc: lối sang trang danh sách, lấp nốt hàng để danh sách ít tin không hở trống. */
function MoreJobs({ student }: { student: boolean }) {
  if (!student)
    return (
      <Link
        href="/viec-lam"
        prefetch={false}
        className={cn(
          GLASS,
          "flex min-h-24 w-full items-center justify-center gap-2 p-5 font-semibold text-(--lab) transition-colors hover:bg-(--ns)",
          RING,
        )}
      >
        Xem tất cả việc đang tuyển <Icon icon={ArrowRight01Icon} />
      </Link>
    );
  return (
    <div className={cn(GLASS, "flex w-full flex-col justify-center gap-3 p-5")}>
      <p className="font-semibold">Tìm theo cấp bậc</p>
      <ul className="flex flex-wrap gap-2.5">
        {STUDENT_LEVELS.map((l) => (
          <li key={l.level}>
            <Link href={jobsHref({ level: l.level })} prefetch={false} className={cn(SECONDARY, "h-11 px-4 text-sm")}>
              {l.label} <Icon icon={ArrowRight01Icon} size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PartnerPageView({ partner, page, host, jobs, totals, collaboratorOpen }: PartnerViewProps) {
  const roles = teamRoles(partner.slug);
  const about = page.about;
  // Số mục lẻ: thẻ đầu chiếm cả hàng ở lưới 2 cột; đúng 5 mục thì từ 1024px xếp 2 + 3
  const odd = about ? about.areas.length % 2 === 1 : false;
  const five = about?.areas.length === 5;
  const base = totals
    ? [
        { value: totals.jobs, label: "Việc đang tuyển" },
        { value: totals.companies, label: "Công ty đang tuyển" },
        { value: totals.provinces, label: "Tỉnh/thành có việc" },
      ]
    : null;
  const stats = !base
    ? null
    : page.kind === "model"
      ? [...base, { value: totals!.imported, label: "Tin nhập từ iconnex.vn" }]
      : page.kind === "platform"
        ? base
        : null;
  return (
    <div data-partner-page={partner.slug} style={themeVars(page.theme)} className="flex flex-col gap-10">
      <div className={cn(PAGE, "pt-3")}>
        <div
          className={cn(
            "relative isolate flex flex-col gap-16 overflow-hidden rounded-[2rem] border border-(--nb) bg-(--nbg) px-5 py-8 md:gap-24 md:px-10 md:py-12 lg:px-14",
            CANVAS_VARS,
          )}
        >
          <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-10", GLOWS)} />

          <header className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div className="flex min-w-0 flex-col items-start gap-6">
              <Lockup partner={partner} plate="rounded-2xl border border-white/60 shadow-md" joiner="text-(--soft)" />
              <p className="inline-flex items-center gap-2 rounded-full border border-(--nb) bg-(--ns) px-3.5 py-1.5 text-sm font-medium shadow-sm">
                <span className="size-2 rounded-full bg-(--t1) ring-4 ring-[rgb(var(--g1)/0.18)]" />
                {partner.tag}
              </p>
              <h1 className="text-[2.1rem] leading-[1.08] font-bold tracking-tight text-balance md:text-5xl xl:text-[3.4rem]">
                <Headline page={page} soft="block text-(--soft)" mark={GRAD_TEXT} />.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">{page.lead}</p>
              <div className="flex flex-wrap items-center gap-3">
                <Internal href={page.cta.href} className={PRIMARY}>
                  {page.cta.label} <Icon icon={ArrowRight01Icon} />
                </Internal>
                {partner.url && host ? (
                  <External href={partner.url} className={SECONDARY}>
                    {host}
                  </External>
                ) : null}
              </div>
            </div>
            <Window spec={windowSpec(page.kind, page.shortName, collaboratorOpen)} />
          </header>

          {page.kind === "origin" ? (
            <>
              <Timeline
                id="hanh-trinh"
                label="Hành trình"
                title="Từ công cụ tạo CV đến trang tuyển dụng"
                text={`${page.shortName} khởi tạo dự án và tiếp tục tư vấn hướng phát triển cho sharejob.vn.`}
                steps={ORIGIN_STEPS}
              />
              <Tiles
                id="tao-cv"
                label="Điều được giữ lại"
                title="Tạo CV trên sharejob.vn hôm nay"
                text="Công cụ tạo CV vẫn là phần lõi của sharejob.vn, và vẫn làm việc theo các nguyên tắc ban đầu."
                items={CV_POINTS}
                more={
                  <Internal href="/cv-ai" className={SECONDARY}>
                    Xem cách tạo CV <Icon icon={ArrowRight01Icon} />
                  </Internal>
                }
              />
            </>
          ) : null}
          {page.kind === "model" ? (
            <Tiles
              id="mo-hinh"
              label="Mô hình hoạt động"
              title="Ba nhóm người, một nơi gặp nhau"
              text={`Mô hình do ${page.shortName} thiết lập: ứng viên, nhà tuyển dụng và cộng tác viên gặp nhau trên sharejob.vn.`}
              items={modelGroups(collaboratorOpen)}
            />
          ) : null}
          {page.kind === "platform" ? (
            <Tiles
              id="nen-tang"
              label="Nền tảng sharejob.vn"
              title="Các phần của nền tảng"
              text="Bấm vào từng phần để xem."
              items={platformParts(collaboratorOpen)}
            />
          ) : null}
          {page.kind === "talent" ? (
            <Timeline
              id="duong-di"
              label="Đường đi"
              title={`Từ ${page.shortName} đến nơi làm việc`}
              text="Mỗi người tự tạo tài khoản và tự quyết định nộp hồ sơ ở đâu."
              steps={talentSteps(page.shortName)}
            />
          ) : null}

          {stats ? <Stats items={stats} /> : null}

          {page.jobs && jobs.length ? (
            <section id="viec-lam" aria-labelledby="viec-lam-h" className="reveal flex scroll-mt-28 flex-col gap-6">
              <SectionHead id="viec-lam-h" label="Việc làm" title={page.jobs.title} />
              <JobGrid jobs={jobs} more={<MoreJobs student={page.jobs.kind === "student"} />} />
            </section>
          ) : null}

          <nav aria-labelledby="ai-lam-gi" className="reveal flex flex-col gap-6">
            <SectionHead id="ai-lam-gi" label="Các đơn vị cùng làm" title="Ai làm gì ở sharejob.vn" />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {roles.map((r) => (
                <li key={r.tag} className={cn("flex flex-col gap-2 p-5", r.here ? FILL_CARD : GLASS)}>
                  <p className="text-base font-semibold">{r.tag}</p>
                  <p className={cn("text-sm", r.here ? "text-white" : "text-muted-foreground")}>{r.summary}</p>
                  <div className="mt-auto pt-2">
                    <TeamMembers
                      role={r}
                      chip="inline-flex min-h-10 items-center rounded-full px-3.5 text-sm font-semibold"
                      current="bg-white text-(--f1)"
                      link={cn(
                        "transition-colors",
                        r.here
                          ? cn("bg-black/20 hover:bg-black/30", FOCUS_ON_DARK)
                          : cn("border border-(--nb) bg-(--ns) shadow-sm hover:bg-card", RING),
                      )}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </nav>

          {about ? (
            <section aria-labelledby="ve-doi-tac" className="reveal flex flex-col gap-8">
              <SectionHead
                id="ve-doi-tac"
                label={`Về ${page.shortName}`}
                title={about.title}
                text={about.text}
                center
              />
              <ul className={cn("grid gap-4 sm:grid-cols-2", five && "lg:grid-cols-6")}>
                {about.areas.map((a, i) => (
                  <li
                    key={a.title}
                    className={cn(
                      "relative flex flex-col gap-2 p-5",
                      odd && i === 0 && "sm:col-span-2",
                      five && (i < 2 ? "lg:col-span-3" : "lg:col-span-2"),
                      i === 0 ? FILL_CARD : GLASS,
                    )}
                  >
                    <h3 className="text-lg font-semibold">{a.title}</h3>
                    <p className={cn("text-sm leading-relaxed", i === 0 ? "text-white" : "text-muted-foreground")}>
                      {a.body}
                    </p>
                    {a.url ? (
                      <External
                        href={a.url}
                        className={cn(
                          TEXT_LINK,
                          "mt-auto after:absolute after:inset-0 after:rounded-3xl hover:underline",
                          i === 0 ? FOCUS_ON_DARK : cn("text-(--lab)", RING),
                        )}
                      >
                        Xem chi tiết<span className="sr-only"> {a.title}</span>
                      </External>
                    ) : null}
                  </li>
                ))}
              </ul>
              <ul className="flex flex-wrap justify-center gap-2.5">
                {about.links.map((l) => (
                  <li key={l.url}>
                    <External href={l.url} className={cn(SECONDARY, "h-10 px-4 text-sm")}>
                      {l.label}
                    </External>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
      <Footnote shortName={page.shortName} />
    </div>
  );
}
