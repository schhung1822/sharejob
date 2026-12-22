import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { ClearResume } from "@/components/clear-resume";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import { requireUser } from "@/server/auth/session";
import { loadIdentityGate } from "@/server/identity/gate";
import { jobLogoUrl } from "@/lib/job-logo";
import { getJobCatalog } from "@/server/jobboard";
import { postingToForm } from "@/server/jobposting/map";
import { getOwnPosting } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";
import { PostingForm } from "../posting-form";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { canDraftFromLink, canDraftJobContent } from "@/server/jobposting/draft-availability";
import { loadLevelThresholds } from "@/server/jobposting/level-checks";

export const metadata = { title: "Đăng tin tuyển dụng" };

export default async function NewPostingPage({ searchParams }: { searchParams: Promise<{ tu?: string }> }) {
  const viewer = await requireUser();
  const { tu } = await searchParams;
  // Nhân bản: điền sẵn nội dung từ tin của chính người này (ô cam kết để trống, mỗi lần gửi phải tích lại)
  const source = typeof tu === "string" && tu ? await getOwnPosting(viewer.id, tu) : null;
  const [catalog, cfg, household] = await Promise.all([
    getJobCatalog(),
    getSetting("jobs"),
    loadIdentityGate("household"),
  ]);
  if (!cfg.postingEnabled) redirect("/app/tin-tuyen-dung");
  const [hiring, thresholds, aiDraft, aiDraftLink] = await Promise.all([
    loadHiringGate(),
    loadLevelThresholds(),
    canDraftJobContent(),
    canDraftFromLink(),
  ]);
  return (
    <>
      <ClearResume />
      {tu && !source ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Không tìm thấy tin gốc để nhân bản. Bạn có thể đăng tin mới từ đầu.
        </p>
      ) : null}
      <PageHeader
        title={source ? "Nhân bản tin tuyển dụng" : "Đăng tin tuyển dụng"}
        description={
          source
            ? `Nội dung lấy từ tin "${source.title}". Bạn chỉnh lại rồi gửi duyệt như một tin mới; tin gốc không đổi.`
            : "Miễn phí. Cần mã số thuế và tên pháp lý của doanh nghiệp để xác minh."
        }
      />
      {cfg.requireVerifiedEmployer ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Tin được duyệt sau khi doanh nghiệp của bạn được xác minh. Bạn gửi hồ sơ xác minh trước hoặc sau khi đăng tin
          đều được.{" "}
          <Link href="/app/doanh-nghiep/xac-minh" className="font-medium text-primary underline underline-offset-4">
            Xác minh doanh nghiệp
          </Link>
        </p>
      ) : null}
      <PostingForm
        initial={source ? postingToForm(source) : EMPTY_POSTING_FORM}
        copyFrom={source?.id}
        currentLogo={source?.logoAt ? jobLogoUrl(source.slug, source.logoAt) : null}
        fields={catalog.fields}
        provinces={catalog.provinces}
        postingDays={cfg.postingDays}
        householdOpen={household.open}
        screeningMax={hiring.screeningMax}
        thresholds={thresholds}
        aiDraft={aiDraft}
        aiDraftLink={aiDraftLink}
        descriptionMin={cfg.descriptionMinChars}
      />
    </>
  );
}
