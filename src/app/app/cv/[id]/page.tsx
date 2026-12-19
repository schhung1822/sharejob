import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { jdAnalysisSchema } from "@/server/ai/schemas";
import { readContent, renderCvDocument } from "@/server/cv/pipeline";
import { clampDesign, getTemplate } from "@/server/cv/templates-repo";
import { cvDesignStateSchema, type MatchReport } from "@/server/cv/types";
import { isSafeAccent } from "@/server/cv/validator";
import { loadApplyOffer } from "@/server/jobapply/offer";
import { ErrorState } from "@/components/page";
import { CvWorkspace } from "./workspace";

export const metadata = { title: "Xem trước CV" };
export const dynamic = "force-dynamic";

export default async function CvPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  const cv = await db.cvDocument.findUnique({ where: { id } });
  if (!cv || cv.userId !== viewer.id) notFound();
  if (cv.status !== "READY") redirect(`/app/tao-cv/${cv.id}`);
  const [tpl, html] = await Promise.all([getTemplate(cv.templateId), renderCvDocument(cv)]);
  const content = readContent(cv);
  if (!tpl || !html || !content) {
    return (
      <ErrorState title="Không hiển thị được CV" description="Mẫu CV có thể đã bị gỡ. Bạn tạo lại CV từ JD này nhé." />
    );
  }
  const design = clampDesign(tpl, cvDesignStateSchema.partial().parse(cv.design ?? {}));
  const analysis = jdAnalysisSchema.safeParse(cv.analysis);
  const aiAccent =
    analysis.success && isSafeAccent(analysis.data.designSuggestion.accentColor)
      ? analysis.data.designSuggestion.accentColor.toLowerCase()
      : null;
  const palette = Array.from(
    new Set([...(aiAccent ? [aiAccent] : []), ...tpl.tokens.palette.map((c) => c.toLowerCase()), design.accentColor]),
  );
  const [profile, offer] = await Promise.all([
    db.candidateProfile.findUnique({ where: { userId: viewer.id }, select: { avatarEnc: true } }),
    cv.jobSlug ? loadApplyOffer(viewer.id, cv.jobSlug) : null,
  ]);
  return (
    <CvWorkspace
      cvId={cv.id}
      title={cv.title}
      initialHtml={html}
      content={content}
      hasOverrides={Boolean(cv.overridesEnc)}
      summaryIndex={cv.summaryIndex}
      design={design}
      options={{
        palette,
        aiAccent,
        fonts: tpl.tokens.fonts,
        densities: tpl.tokens.densities,
        headerStyles: tpl.tokens.headerStyles,
        supportsPhoto: tpl.manifest.supportsPhoto && Boolean(profile?.avatarEnc),
      }}
      templateName={tpl.name}
      offer={offer}
      report={(cv.matchReport as MatchReport | null) ?? null}
    />
  );
}
