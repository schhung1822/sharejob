import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  File01Icon,
  SecurityCheckIcon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { PageHeader, Panel, EmptyState, PrimaryLink } from "@/components/page";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { redirect } from "next/navigation";
import { preferredHome } from "@/lib/account-role";
import { requireUser } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { SurveyReminder } from "@/components/survey/survey-reminder";
import { JdForm } from "./_components/jd-form";
import { CvStatusBadge, cvHref } from "./_components/cv-status";

export const metadata = { title: "Trang chủ" };

export default async function CandidateHome() {
  const viewer = await requireUser();
  // /app là trang đầu khu ứng viên; người không có vai trò này tới khu của mình
  if (!viewer.admin && !viewer.roles.includes("CANDIDATE"))
    redirect(preferredHome(viewer.roles, viewer.activeRole) ?? "/chon-vai-tro");
  const [cvs, profile, ai] = await Promise.all([
    db.cvDocument.findMany({
      where: { userId: viewer.id },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        matchScore: true,
        template: { select: { name: true, previewAccent: true } },
      },
    }),
    db.candidateProfile.findUnique({ where: { userId: viewer.id }, select: { completeness: true, isComplete: true } }),
    getSetting("ai"),
  ]);
  const firstName = viewer.name?.trim().split(/\s+/).pop();
  const readyCv = cvs.find((c) => c.status === "READY");
  const steps = [
    {
      done: Boolean(profile?.isComplete),
      title: "Hoàn tất hồ sơ",
      text: "Nhập một lần, dùng cho mọi CV.",
      href: "/app/ho-so?lan-dau=1",
      cta: "Nhập hồ sơ",
    },
    {
      done: cvs.length > 0,
      title: "Tạo CV đầu tiên",
      text: "Dán JD vị trí bạn muốn ứng tuyển.",
      href: "/app/tao-cv",
      cta: "Tạo CV",
    },
    {
      done: Boolean(readyCv),
      title: "Xem trước & tải PDF",
      text: "Kiểm tra nội dung rồi tải CV chuẩn ATS.",
      href: readyCv ? `/app/cv/${readyCv.id}` : cvs[0] ? cvHref(cvs[0]) : "/app/tao-cv",
      cta: "Mở CV",
    },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  return (
    <>
      <PageHeader
        title={firstName ? `Chào ${firstName}` : "Chào bạn"}
        description="Dán JD để tạo CV mới cho vị trí bạn muốn ứng tuyển."
        action={
          <PrimaryLink href="/app/tao-cv" icon={ArrowRight01Icon}>
            Tạo CV mới
          </PrimaryLink>
        }
      />
      <Suspense fallback={null}>
        <SurveyReminder userId={viewer.id} role="CANDIDATE" hasRole={viewer.roles.includes("CANDIDATE")} />
      </Suspense>
      {doneCount < steps.length ? (
        <section
          aria-labelledby="getting-started"
          className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="getting-started" className="text-base font-semibold">
                Bắt đầu
              </h2>
              <p className="text-sm text-muted-foreground">Ba bước để có CV đầu tiên phù hợp JD.</p>
            </div>
            <span className="font-mono text-sm font-semibold tabular">
              {doneCount}/{steps.length}
            </span>
          </div>
          <Progress value={(doneCount / steps.length) * 100} className="h-1.5" aria-label="Tiến độ bắt đầu" />
          <ol className="grid gap-3 md:grid-cols-3">
            {steps.map((st, i) => {
              const current = !st.done && steps.slice(0, i).every((x) => x.done);
              return (
                <li
                  key={st.title}
                  className={`flex flex-col gap-3 rounded-2xl border p-4 ${current ? "border-primary/40 bg-primary/5" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    {st.done ? (
                      <Icon icon={CheckmarkCircle02Icon} size={22} className="text-success-foreground" />
                    ) : (
                      <span
                        className={`flex size-[22px] items-center justify-center rounded-full text-xs font-bold ${current ? "bg-brand-gradient text-white" : "bg-muted text-muted-foreground"}`}
                      >
                        {i + 1}
                      </span>
                    )}
                    <span className={`font-semibold ${st.done ? "text-muted-foreground line-through" : ""}`}>
                      {st.title}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{st.text}</p>
                  {current ? (
                    <Button asChild variant="brand" size="sm" className="self-start">
                      <Link href={st.href}>
                        {st.cta} <Icon icon={ArrowRight01Icon} />
                      </Link>
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Tạo CV từ JD" description="Bước đầu tiên: dán mô tả công việc.">
          <JdForm compact maxChars={ai.maxJdChars} />
        </Panel>
        <div className="flex flex-col gap-5">
          <Panel
            title="Hồ sơ của bạn"
            description={
              profile?.isComplete
                ? "Hệ thống dùng hồ sơ này để điền mọi CV."
                : "Bạn cần nhập hồ sơ một lần trước khi tạo CV."
            }
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Độ hoàn thiện</span>
                <span className="font-mono text-xl font-semibold tabular">{profile?.completeness ?? 0}%</span>
              </div>
              <Progress value={profile?.completeness ?? 0} className="h-2" aria-label="Độ hoàn thiện hồ sơ" />
              <Button asChild variant="outline" className="self-start">
                <Link href={profile?.isComplete ? "/app/ho-so" : "/app/ho-so?lan-dau=1"}>
                  <Icon icon={UserIcon} /> {profile?.isComplete ? "Cập nhật hồ sơ" : "Nhập hồ sơ"}
                </Link>
              </Button>
            </div>
          </Panel>
          <section className="flex gap-3 rounded-2xl border bg-card p-5 text-sm">
            <Icon icon={SecurityCheckIcon} size={20} className="mt-0.5 text-success-foreground" />
            <p className="text-muted-foreground">
              AI chỉ đọc JD. Họ tên, liên hệ, trường học, kinh nghiệm của bạn được mã hoá và chỉ ghép vào CV trên máy
              chủ của chúng tôi.{" "}
              <Link href="/chinh-sach-ai" className="font-medium text-primary">
                Tìm hiểu thêm
              </Link>
            </p>
          </section>
        </div>
      </div>
      <Panel
        title="CV gần đây"
        actions={
          cvs.length ? (
            <Button asChild variant="ghost">
              <Link href="/app/cv">Xem tất cả</Link>
            </Button>
          ) : null
        }
        bodyClassName="p-2 md:p-3"
      >
        {cvs.length === 0 ? (
          <EmptyState icon={File01Icon} title="Bạn chưa có CV nào" description="Dán JD ở trên để tạo CV đầu tiên." />
        ) : (
          <ul className="flex flex-col">
            {cvs.map((cv) => (
              <li key={cv.id}>
                <Link href={cvHref(cv)} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-muted">
                  <span aria-hidden className="flex h-12 w-9 shrink-0 flex-col gap-1 rounded-md border bg-white p-1.5">
                    <span
                      className="h-1.5 rounded-sm"
                      style={{ background: cv.template?.previewAccent ?? "#1e3a8a" }}
                    />
                    <span className="h-1 rounded-sm bg-neutral-200" />
                    <span className="h-1 rounded-sm bg-neutral-200" />
                    <span className="h-1 w-2/3 rounded-sm bg-neutral-200" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{cv.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {cv.template?.name ?? "Chưa chọn mẫu"} · {formatDate(cv.updatedAt)}
                    </span>
                  </span>
                  {cv.matchScore !== null ? (
                    <span className="hidden font-mono text-sm text-muted-foreground sm:inline">{cv.matchScore}%</span>
                  ) : null}
                  <CvStatusBadge status={cv.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
