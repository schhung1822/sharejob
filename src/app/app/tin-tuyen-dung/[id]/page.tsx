import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { jobLogoUrl } from "@/lib/job-logo";
import { requireUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { postingToForm } from "@/server/jobposting/map";
import { getOwnPosting } from "@/server/jobposting/repo";
import { getSetting } from "@/server/settings";
import { PostingForm } from "../posting-form";

export const metadata = { title: "Sửa tin tuyển dụng" };

export default async function EditPostingPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  const [posting, catalog, cfg] = await Promise.all([
    getOwnPosting(viewer.id, id),
    getJobCatalog(),
    getSetting("jobs"),
  ]);
  if (!posting) notFound();
  if (!cfg.postingEnabled) redirect("/app/tin-tuyen-dung");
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
        applicationsEnabled={cfg.applicationsEnabled}
        currentLogo={posting.logoAt ? jobLogoUrl(posting.slug, posting.logoAt) : null}
      />
    </>
  );
}
