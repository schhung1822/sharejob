import Link from "next/link";
import { PlusSignIcon, ShieldUserIcon } from "@hugeicons/core-free-icons";
import { ClearResume } from "@/components/clear-resume";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { loadEmployerDocs } from "@/server/employer/docs";
import { listOwnEmployerCards, MAX_EMPLOYERS_PER_OWNER } from "@/server/employer/repo";
import { getSetting } from "@/server/settings";
import { EmployerClosedNotice, EmployerStatusBanner } from "./status-banner";

export const metadata = { title: "Xác minh doanh nghiệp" };
export const dynamic = "force-dynamic";

export default async function EmployerVerifyListPage() {
  const viewer = await requireUser();
  const [cards, docs, cfg] = await Promise.all([
    listOwnEmployerCards(viewer.id),
    loadEmployerDocs(),
    getSetting("jobs"),
  ]);
  const atMax = cards.length >= MAX_EMPLOYERS_PER_OWNER;
  const canAdd = docs.ok && !atMax;
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Xác minh doanh nghiệp"
        description={
          cfg.requireVerifiedEmployer
            ? "Doanh nghiệp được xác minh thì tin của bạn mới được duyệt."
            : "Hồ sơ xác minh doanh nghiệp của bạn, không hiển thị công khai."
        }
        action={
          canAdd ? (
            <PrimaryLink href="/app/doanh-nghiep/xac-minh/moi" icon={PlusSignIcon}>
              Thêm doanh nghiệp
            </PrimaryLink>
          ) : null
        }
      />
      {docs.ok ? null : <EmployerClosedNotice />}
      {docs.ok && atMax ? (
        <p role="note" className="text-sm text-muted-foreground">
          Mỗi tài khoản có tối đa {MAX_EMPLOYERS_PER_OWNER} doanh nghiệp.
        </p>
      ) : null}
      {cards.length ? (
        <ul className="flex flex-col gap-3">
          {cards.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="text-base font-semibold break-words">{c.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {c.postings} tin
                    {c.businessType === "HOUSEHOLD" ? " · Hộ kinh doanh" : null}
                    {c.taxCode ? (
                      <>
                        {" · "}Mã số thuế <span className="font-mono">{c.taxCode}</span>
                      </>
                    ) : null}
                    {c.submittedAt ? ` · Gửi ${formatDate(c.submittedAt)}` : ""}
                  </p>
                </div>
                <Button asChild variant="outline" size="lg">
                  <Link href={`/app/doanh-nghiep/xac-minh/${c.id}`} aria-label={`Mở hồ sơ ${c.name}`}>
                    Mở hồ sơ
                  </Link>
                </Button>
              </div>
              <EmployerStatusBanner status={c.status} note={c.verifyNote} compact />
            </li>
          ))}
        </ul>
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={ShieldUserIcon}
            title="Bạn chưa có doanh nghiệp nào"
            description={
              docs.ok
                ? "Thêm doanh nghiệp và gửi xác minh để tin tuyển dụng của bạn được duyệt."
                : "Doanh nghiệp bạn thêm sau này sẽ hiện ở đây."
            }
            action={
              docs.ok ? (
                <Button asChild size="lg" variant="outline">
                  <Link href="/app/doanh-nghiep/xac-minh/moi">Thêm doanh nghiệp</Link>
                </Button>
              ) : undefined
            }
          />
        </section>
      )}
    </>
  );
}
