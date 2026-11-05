import Link from "next/link";
import { File01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { CvStatusBadge, cvHref } from "../_components/cv-status";
import { DeleteCvButton } from "./delete-cv-button";

export const metadata = { title: "CV của tôi" };
export const dynamic = "force-dynamic";

export default async function MyCvsPage() {
  const viewer = await requireUser();
  const cvs = await db.cvDocument.findMany({
    where: { userId: viewer.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      matchScore: true,
      template: { select: { name: true, previewAccent: true } },
    },
  });
  return (
    <>
      <PageHeader
        title="CV của tôi"
        description="Mỗi CV được tạo riêng cho một JD."
        action={
          <PrimaryLink href="/app/tao-cv" icon={SparklesIcon}>
            Tạo CV mới
          </PrimaryLink>
        }
      />
      {cvs.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={File01Icon}
            title="Bạn chưa có CV nào"
            description="Dán JD của vị trí bạn muốn ứng tuyển để tạo CV đầu tiên."
            action={
              <Button asChild variant="brand" size="lg">
                <Link href="/app/tao-cv">Tạo CV</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cvs.map((cv) => (
            <li key={cv.id} className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
              <Link href={cvHref(cv)} className="flex items-start gap-4">
                <span aria-hidden className="flex h-16 w-12 shrink-0 flex-col gap-1 rounded-md border bg-white p-2">
                  <span className="h-2 rounded-sm" style={{ background: cv.template?.previewAccent ?? "#1e3a8a" }} />
                  <span className="h-1 rounded-sm bg-neutral-200" />
                  <span className="h-1 rounded-sm bg-neutral-200" />
                  <span className="h-1 w-2/3 rounded-sm bg-neutral-200" />
                  <span className="h-1 rounded-sm bg-neutral-200" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="line-clamp-2 font-semibold">{cv.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {cv.template?.name ?? "Chưa chọn mẫu"} · tạo {formatDate(cv.createdAt)}
                  </span>
                </span>
              </Link>
              <div className="mt-auto flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CvStatusBadge status={cv.status} />
                  {cv.matchScore !== null ? (
                    <span className="font-mono text-xs text-muted-foreground">Khớp {cv.matchScore}%</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <Button asChild variant="outline" size="sm">
                    <Link href={cvHref(cv)}>{cv.status === "READY" ? "Mở" : "Tiếp tục"}</Link>
                  </Button>
                  <DeleteCvButton cvId={cv.id} title={cv.title} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
