import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { jobLogoUrl } from "@/lib/job-logo";
import { requireUser } from "@/server/auth/session";
import { loadIdentityGate } from "@/server/identity/gate";
import { getJobCatalog } from "@/server/jobboard";
import { postingToForm } from "@/server/jobposting/map";
import { getOwnPosting } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";
import { PostingForm } from "../posting-form";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { canDraftFromLink, canDraftJobContent } from "@/server/jobposting/draft-availability";
import { loadLevelThresholds } from "@/server/jobposting/level-checks";

export const metadata = { title: "Sửa tin tuyển dụng" };

export default async function EditPostingPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  const [posting, catalog, cfg, household] = await Promise.all([
    getOwnPosting(viewer.id, id),
    getJobCatalog(),
    getSetting("jobs"),
    loadIdentityGate("household"),
  ]);
  if (!posting) notFound();
  if (!cfg.postingEnabled) redirect("/app/tin-tuyen-dung");
  const [hiring, thresholds, aiDraft, aiDraftLink] = await Promise.all([
    loadHiringGate(),
    loadLevelThresholds(),
    canDraftJobContent(),
    canDraftFromLink(),
  ]);
  return (
    <>
      <PageHeader
        title="Sửa tin tuyển dụng"
        description={
          posting.status === "PUBLISHED"
            ? "Sau khi gửi, tin tạm ẩn cho tới khi được duyệt lại."
            : "Sửa xong, gửi lại để được duyệt."
        }
      />
      <PostingForm
        initial={postingToForm(posting)}
        postingId={posting.id}
        fields={catalog.fields}
        provinces={catalog.provinces}
        postingDays={cfg.postingDays}
        householdOpen={household.open}
        screeningMax={hiring.screeningMax}
        thresholds={thresholds}
        aiDraft={aiDraft}
        aiDraftLink={aiDraftLink}
        descriptionMin={cfg.descriptionMinChars}
        currentLogo={posting.logoAt ? jobLogoUrl(posting.slug, posting.logoAt) : null}
      />
    </>
  );
}
