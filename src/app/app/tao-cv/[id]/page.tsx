import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft01Icon, SecurityCheckIcon, SparklesIcon, UserIcon } from "@hugeicons/core-free-icons";
import { PageHeader, Panel } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { db } from "@/lib/db";
import { formatNumber } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { jdAnalysisSchema, SENIORITY_LABELS } from "@/server/ai/schemas";
import { liveMatchReport } from "@/server/cv/pipeline";
import { listActiveTemplates } from "@/server/cv/templates-repo";
import { isSafeAccent } from "@/server/cv/validator";
import { cvDesignStateSchema, SENIORITY_TO_LEVELS } from "@/server/cv/types";
import { Stepper } from "../../_components/stepper";
import { FailedState, Processing } from "../../_components/processing";
import { MatchReportCard } from "../../_components/match-report";
import { TemplatePicker } from "./template-picker";
import { BuildButton } from "./build-button";

export const metadata = { title: "Tạo CV" };
export const dynamic = "force-dynamic";

export default async function CvWizardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ buoc?: string }>;
}) {
  const viewer = await requireUser();
  const { id } = await params;
  const { buoc } = await searchParams;
  const cv = await db.cvDocument.findUnique({ where: { id }, include: { jd: { select: { redactions: true } } } });
  if (!cv || cv.userId !== viewer.id) notFound();
  if (cv.status === "READY" && buoc !== "2" && buoc !== "3") redirect(`/app/cv/${cv.id}`);

  const header = (
    <PageHeader
      title={cv.status === "ANALYZING" || cv.status === "PENDING" ? "Tạo CV mới" : cv.title}
      description={
        cv.status === "BUILDING"
          ? "Đang ghép hồ sơ của bạn vào mẫu CV."
          : buoc === "3"
            ? "Kiểm tra hồ sơ trước khi tạo CV."
            : "Hệ thống đã đọc JD và đề xuất tiêu chí. Bạn chọn mẫu CV để tiếp tục."
      }
    />
  );

  if (cv.status === "PENDING" || cv.status === "ANALYZING") {
    return (
      <>
        {header}
        <Stepper current={2} />
        <Processing
          cvId={cv.id}
          status={cv.status}
          title="Đang phân tích JD"
          description="AI đang đọc JD (đã che thông tin liên hệ) để xác định tiêu chí tuyển dụng. Thường mất 10-30 giây."
        />
      </>
    );
  }
  if (cv.status === "BUILDING") {
    return (
      <>
        {header}
        <Stepper current={4} />
        <Processing
          cvId={cv.id}
          status={cv.status}
          title="Đang tạo CV"
          description="Hệ thống chọn kinh nghiệm phù hợp và ghép hồ sơ của bạn vào mẫu - phần này chạy trên máy chủ, không gửi tới AI."
        />
      </>
    );
  }
  const parsed = jdAnalysisSchema.safeParse(cv.analysis);
  if (cv.status === "FAILED" || !parsed.success) {
    return (
      <>
        {header}
        <Stepper current={parsed.success ? 3 : 2} />
        <FailedState cvId={cv.id} error={cv.error} />
      </>
    );
  }
  const analysis = parsed.data;

  // ---------- Bước 3: kiểm tra hồ sơ ----------
  if (buoc === "3") {
    const [report, profile] = await Promise.all([
      liveMatchReport(viewer.id, analysis, cv.templateId),
      db.candidateProfile.findUnique({
        where: { userId: viewer.id },
        select: { isComplete: true, completeness: true },
      }),
    ]);
    const back = `/app/tao-cv/${cv.id}?buoc=3`;
    return (
      <>
        {header}
        <Stepper current={3} />
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            {profile?.isComplete && report ? (
              <MatchReportCard report={report} />
            ) : (
              <Panel
                title="Bạn cần nhập hồ sơ"
                description="Đây là lần đầu bạn tạo CV. Nhập hồ sơ một lần - lần sau hệ thống tự lấy."
              >
                <Button asChild variant="brand" size="lg">
                  <Link prefetch={false} href={`/app/ho-so?lan-dau=1&tra-ve=${encodeURIComponent(back)}`}>
                    <Icon icon={UserIcon} /> Nhập hồ sơ
                  </Link>
                </Button>
              </Panel>
            )}
            {analysis.writingTips.length ? (
              <Panel
                title="Gợi ý cách viết hồ sơ cho vị trí này"
                description="Gợi ý chung từ JD - chỉ bổ sung điều bạn thực sự đã làm."
              >
                <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
                  {analysis.writingTips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>
          <div className="flex flex-col gap-5">
            <Panel title="Sẵn sàng tạo CV?">
              <div className="flex flex-col gap-4 text-sm">
                <p className="text-muted-foreground">
                  Hệ thống sẽ chọn kinh nghiệm, kỹ năng phù hợp nhất từ hồ sơ và ghép vào mẫu. Không có dữ liệu nào của
                  bạn được gửi tới AI.
                </p>
                <div className="flex flex-wrap gap-2">
                  {profile?.isComplete ? (
                    <Button asChild variant="outline">
                      <Link prefetch={false} href={`/app/ho-so?tra-ve=${encodeURIComponent(back)}`}>
                        <Icon icon={UserIcon} /> Sửa hồ sơ
                      </Link>
                    </Button>
                  ) : null}
                  <Button asChild variant="ghost">
                    <Link prefetch={false} href={`/app/tao-cv/${cv.id}?buoc=2`}>
                      <Icon icon={ArrowLeft01Icon} /> Đổi mẫu
                    </Link>
                  </Button>
                </div>
                <div className="flex justify-end">
                  <BuildButton cvId={cv.id} disabled={!profile?.isComplete} />
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </>
    );
  }

  // ---------- Bước 2: phân tích & chọn mẫu ----------
  const templates = await listActiveTemplates();
  const current = cvDesignStateSchema.partial().safeParse(cv.design);
  const aiAccent = isSafeAccent(analysis.designSuggestion.accentColor)
    ? analysis.designSuggestion.accentColor.toLowerCase()
    : null;
  const initialAccent =
    (current.success && current.data.accentColor) || aiAccent || templates[0]?.tokens.defaultAccent || "#1e3a8a";
  // Mẫu "Theo cấp bậc" hợp với cấp bậc JD được gợi ý cục bộ (không tốn token AI)
  const levelHint = SENIORITY_TO_LEVELS[analysis.seniority] ?? [];
  const pickerTemplates = templates.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    palette: t.tokens.palette,
    suggested:
      analysis.recommendedTemplates.includes(t.slug) ||
      (t.manifest.category === "level" && Boolean(t.manifest.level && levelHint.includes(t.manifest.level))),
    category: t.manifest.category,
    level: t.manifest.level ?? null,
    region: t.manifest.region,
    standardNote: t.manifest.standardNote,
    atsFriendly: t.manifest.atsFriendly,
    hasPhoto: t.manifest.supportsPhoto,
    // Ảnh xem trước tải riêng theo màu đang chọn (không nhúng HTML của 70 mẫu vào trang)
    preview: `/api/mau-cv/${t.id}/xem-truoc?v=${t.updatedAt}&lang=${analysis.language}`,
  }));

  return (
    <>
      {header}
      <Stepper current={2} />
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <section className="flex flex-col gap-5 rounded-2xl border bg-card p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Kết quả phân tích JD
              </span>
              <h2 className="text-xl font-semibold">{analysis.jobTitle}</h2>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary">{SENIORITY_LABELS[analysis.seniority]}</Badge>
                <Badge variant="secondary">CV {analysis.language === "vi" ? "tiếng Việt" : "tiếng Anh"}</Badge>
              </div>
            </div>
            <Badge className="bg-primary/10 text-primary">
              <Icon icon={SparklesIcon} size={12} /> Được hỗ trợ bởi AI
            </Badge>
          </div>
          <p className="flex gap-2.5 rounded-xl bg-success/12 p-3 text-[13px] leading-relaxed text-success-foreground">
            <Icon icon={SecurityCheckIcon} className="mt-0.5" />
            {cv.jd.redactions > 0
              ? `Đã che ${formatNumber(cv.jd.redactions)} thông tin liên hệ trong JD trước khi phân tích. AI không nhận dữ liệu hồ sơ của bạn.`
              : "AI chỉ nhận nội dung JD, không nhận dữ liệu hồ sơ của bạn."}
          </p>
          <div className="flex flex-col gap-3.5">
            <h3 className="font-semibold">Tiêu chí để CV phù hợp nhất</h3>
            {analysis.criteria.map((c) => (
              <div key={c.id} className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {c.mustHave ? <Badge className="bg-warning/15 text-warning-foreground">Bắt buộc</Badge> : null}
                    <span className="font-mono text-xs text-muted-foreground tabular">
                      {Math.round(c.weight * 100)}%
                    </span>
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-brand-gradient"
                    style={{ width: `${Math.round(c.weight * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          {analysis.atsKeywords.length ? (
            <div className="flex flex-col gap-2.5">
              <h3 className="font-semibold">Từ khoá ATS nên có</h3>
              <div className="flex flex-wrap gap-2">
                {analysis.atsKeywords.map((k) => (
                  <span key={k} className="rounded-full border bg-muted/60 px-3 py-1 text-[13px]">
                    {k}
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Từ khoá chỉ xuất hiện trong CV nếu chúng có trong hồ sơ của bạn.
              </p>
            </div>
          ) : null}
        </section>
        {templates.length ? (
          <TemplatePicker
            cvId={cv.id}
            templates={pickerTemplates}
            initialTemplateId={cv.templateId}
            initialAccent={initialAccent}
            aiAccent={aiAccent}
            aiRationale={analysis.designSuggestion.rationale}
            nextLabel="Tiếp tục kiểm tra hồ sơ"
          />
        ) : (
          <Panel title="Chưa có mẫu CV">
            <p className="text-sm text-muted-foreground">Quản trị viên chưa bật mẫu CV nào. Bạn quay lại sau nhé.</p>
          </Panel>
        )}
      </div>
    </>
  );
}
