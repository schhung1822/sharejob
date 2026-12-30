import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { PARTNERS, partnerAlt, partnerHost, partnerLinkLabel, type Partner } from "@/lib/handbook";
import { partnerHref } from "@/lib/partners";
import { cn } from "@/lib/utils";

const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";
const CHIP = cn(
  "inline-flex min-h-9 w-fit items-center gap-1.5 rounded-4xl border px-3.5 py-1.5 text-sm font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/8",
  FOCUS,
);

function PartnerCard({ p, span }: { p: Partner; span: string }) {
  const host = partnerHost(p);
  const logo = (
    <Image src={p.logo} alt={partnerAlt(p)} width={240} height={104} className="max-h-full w-auto object-contain" />
  );
  const plate = cn(
    "flex h-24 w-full items-center justify-center rounded-2xl border border-black/5 p-4 shadow-sm",
    p.dark ? "bg-logo-surface-dark" : "bg-logo-surface",
  );
  return (
    <li className={cn("glow-card lift group flex flex-col overflow-hidden rounded-3xl border bg-card", span)}>
      <div className="bg-linear-to-br from-primary/8 to-brand-blue/10 p-4">
        {p.url ? (
          <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={partnerLinkLabel(p)}
            className={cn(
              plate,
              FOCUS,
              "transition-transform duration-300 motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none",
            )}
          >
            {logo}
          </a>
        ) : (
          <div className={plate}>{logo}</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-col items-start gap-2">
          {p.tag ? (
            <span className="rounded-4xl bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{p.tag}</span>
          ) : null}
          <h3 className="text-lg leading-snug font-semibold">{p.name}</h3>
        </div>
        {p.about ? <p className="text-sm text-muted-foreground">{p.about}</p> : null}
        {p.role ? (
          <div className="border-l-2 border-primary/60 pl-3">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Vai trò trong sharejob.vn
            </p>
            <p className="mt-1 text-[15px] leading-relaxed">{p.role}</p>
          </div>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2">
          <Link href={partnerHref(p.slug)} prefetch={false} className={CHIP}>
            Xem vai trò<span className="sr-only"> của {p.name}</span>
          </Link>
          {p.url && host ? (
            <a href={p.url} target="_blank" rel="noopener noreferrer" className={CHIP}>
              {host}
              <Icon icon={ArrowUpRight01Icon} size={16} />
              <span className="sr-only">(mở tab mới)</span>
            </a>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/**
 * Lưới đối tác: mọi thẻ cùng kích thước (các hàng cao bằng nhau nhờ auto-rows-fr). Từ 1024px chia 6 cột, mỗi thẻ chiếm 2 cột (3 thẻ một hàng). Số đối tác chia 3
 * dư 2 (vd 5) thì hai thẻ cuối được dịch vào giữa để hàng cuối cân, không đổi kích thước.
 */
export function PartnerGrid() {
  const centerLastTwo = PARTNERS.length % 3 === 2;
  return (
    <ul className="reveal-grid grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {PARTNERS.map((p, i) => (
        <PartnerCard
          key={p.slug}
          p={p}
          span={cn("lg:col-span-2", centerLastTwo && i === PARTNERS.length - 2 && "lg:col-start-2")}
        />
      ))}
    </ul>
  );
}
