import Link from "next/link";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { ClearResume } from "@/components/clear-resume";
import { Icon } from "@/components/icon";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { MAX_EMPLOYERS_PER_OWNER } from "@/lib/employer-verify";
import { companyHref } from "@/lib/jobboard";
import { requireUser } from "@/server/auth/session";
import { loadCompanyPageGate } from "@/server/company/gate";
import { listOwnCompanyCards } from "@/server/company/repo";
import { StartCompanyForm } from "./start-form";
import { CompanyPageStatusLine } from "./status-note";

export const metadata = { title: "Trang công ty" };
export const dynamic = "force-dynamic";

export default async function CompanyPagesPage() {
  const viewer = await requireUser();
  const [cards, gate] = await Promise.all([listOwnCompanyCards(viewer.id), loadCompanyPageGate()]);
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Trang công ty"
        description="Giới thiệu công ty, văn hoá và phúc lợi để ứng viên hiểu nơi họ sắp ứng tuyển."
      />
      {gate.enabled ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Trang giới thiệu công ty đang tạm đóng. Bạn vẫn ngừng hiển thị hoặc xoá trang đã có được.
        </p>
      )}
      {cards.length ? (
        <ul className="flex flex-col gap-3">
          {cards.map((c) => (
            <li key={c.employerId} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="min-w-0 text-lg font-semibold break-words">{c.name}</h2>
                <div className="flex flex-wrap gap-2">
                  {c.live ? (
                    <Button asChild variant="ghost" size="lg">
                      <Link href={companyHref(c)} prefetch={false}>
                        Xem trang <Icon icon={ArrowUpRight01Icon} />
                      </Link>
                    </Button>
                  ) : null}
                  <Button asChild variant={c.status ? "outline" : "brand"} size="lg">
                    <Link
                      href={`/app/doanh-nghiep/trang-cong-ty/${c.employerId}`}
                      aria-label={`${c.status ? "Sửa" : "Soạn"} trang của ${c.name}`}
                    >
                      {c.status ? "Sửa trang" : "Soạn trang"}
                    </Link>
                  </Button>
                </div>
              </div>
              <CompanyPageStatusLine status={c.status} live={c.live} verified={c.verified} note={c.reviewNote} />
            </li>
          ))}
        </ul>
      ) : null}
      {gate.enabled && cards.length < MAX_EMPLOYERS_PER_OWNER ? (
        <Panel
          title={cards.length ? "Thêm công ty khác" : "Công ty của bạn tên gì?"}
          description={cards.length ? undefined : "Bạn soạn trang ngay được, chưa cần đăng tin hay xác minh."}
        >
          <StartCompanyForm first={!cards.length} />
        </Panel>
      ) : null}
    </>
  );
}
